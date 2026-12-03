import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Eye,
  FlipHorizontal,
  ImagePlus,
  Layers,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  computeXdogLineart,
  extractLuminance,
} from '../engine/universal/imageOps';
import { loadScaledImageData } from '../utils/canvasHelper';

interface SelfCheckModalProps {
  referenceCanvas: HTMLCanvasElement;
  fineLineCanvas: HTMLCanvasElement;
  onClose: () => void;
}

type InspectMode = 'blend' | 'blink' | 'edge';

export const SelfCheckModal: React.FC<SelfCheckModalProps> = ({
  referenceCanvas,
  fineLineCanvas,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const compareCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [sketchImg, setSketchImg] = useState<HTMLImageElement | null>(null);
  const [edgeCompareCanvas, setEdgeCompareCanvas] =
    useState<HTMLCanvasElement | null>(null);

  // Alignment transforms for user's sketchbook photo
  const [scale, setScale] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [rotation, setRotation] = useState(0);

  // Inspection modes
  const [mode, setMode] = useState<InspectMode>('blend');
  const [blendOpacity, setBlendOpacity] = useState(55);
  const [autoBlink, setAutoBlink] = useState(true);
  const [showSketchFrame, setShowSketchFrame] = useState(true);

  useEffect(() => {
    return () => {
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [stream]);

  // Animator Blink timer
  useEffect(() => {
    if (mode !== 'blink' || !autoBlink || !sketchImg) return;
    const timer = window.setInterval(() => {
      setShowSketchFrame((prev) => !prev);
    }, 650);
    return () => clearInterval(timer);
  }, [mode, autoBlink, sketchImg]);

  const startCamera = async () => {
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      setStream(mediaStream);
      setCameraActive(true);
      requestAnimationFrame(() => {
        if (videoRef.current) videoRef.current.srcObject = mediaStream;
      });
    } catch {
      alert('Unable to access camera. You can upload a photo of your sketch instead.');
    }
  };

  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      setStream(null);
    }
    setCameraActive(false);
  };

  const loadSketchFromUrl = async (url: string) => {
    const img = new Image();
    img.onload = async () => {
      setSketchImg(img);
      setScale(1);
      setOffsetX(0);
      setOffsetY(0);
      setRotation(0);

      // Precompute Cyan (Reference) vs Magenta (Sketch) edge comparison canvas
      const w = referenceCanvas.width;
      const h = referenceCanvas.height;
      const refCtx = referenceCanvas.getContext('2d')!;
      const refLum = extractLuminance(refCtx.getImageData(0, 0, w, h));
      const refEdges = computeXdogLineart(refLum, w, h, 'coarse');

      const sketchData = await loadScaledImageData(url, Math.max(w, h));
      const sketchLum = extractLuminance(sketchData);
      const sketchEdges = computeXdogLineart(
        sketchLum,
        sketchData.width,
        sketchData.height,
        'coarse'
      );

      // Colorize reference edges Cyan (#06b6d4) and sketch edges Magenta (#ec4899)
      const cyanCanvas = document.createElement('canvas');
      cyanCanvas.width = w;
      cyanCanvas.height = h;
      const cCtx = cyanCanvas.getContext('2d')!;
      const cOut = cCtx.createImageData(w, h);
      for (let i = 0; i < refEdges.data.length; i += 4) {
        cOut.data[i] = 6;
        cOut.data[i + 1] = 182;
        cOut.data[i + 2] = 212;
        cOut.data[i + 3] = refEdges.data[i + 3];
      }
      cCtx.putImageData(cOut, 0, 0);

      const magCanvas = document.createElement('canvas');
      magCanvas.width = sketchData.width;
      magCanvas.height = sketchData.height;
      const mCtx = magCanvas.getContext('2d')!;
      const mOut = mCtx.createImageData(sketchData.width, sketchData.height);
      for (let i = 0; i < sketchEdges.data.length; i += 4) {
        mOut.data[i] = 236;
        mOut.data[i + 1] = 72;
        mOut.data[i + 2] = 153;
        mOut.data[i + 3] = sketchEdges.data[i + 3];
      }
      mCtx.putImageData(mOut, 0, 0);

      const combined = document.createElement('canvas');
      combined.width = w;
      combined.height = h;
      const combCtx = combined.getContext('2d')!;
      combCtx.fillStyle = '#ffffff';
      combCtx.fillRect(0, 0, w, h);
      combCtx.drawImage(cyanCanvas, 0, 0, w, h);
      combCtx.drawImage(magCanvas, 0, 0, w, h);
      setEdgeCompareCanvas(combined);
    };
    img.src = url;
  };

  const handleCaptureSketch = () => {
    const video = videoRef.current;
    if (!video) return;
    const c = document.createElement('canvas');
    c.width = video.videoWidth || 640;
    c.height = video.videoHeight || 480;
    c.getContext('2d')?.drawImage(video, 0, 0, c.width, c.height);
    stopCamera();
    loadSketchFromUrl(c.toDataURL('image/png'));
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        loadSketchFromUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  // Render live comparison canvas
  useEffect(() => {
    const canvas = compareCanvasRef.current;
    if (!canvas || !sketchImg) return;
    const w = referenceCanvas.width;
    const h = referenceCanvas.height;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);

    if (mode === 'edge' && edgeCompareCanvas) {
      ctx.drawImage(edgeCompareCanvas, 0, 0);
      return;
    }

    // Draw reference base
    ctx.drawImage(referenceCanvas, 0, 0, w, h);

    // Draw aligned user sketch
    const drawTransformedSketch = (alpha: number) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(w / 2 + offsetX, h / 2 + offsetY);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.scale(scale, scale);

      const fitScale = Math.min(w / sketchImg.width, h / sketchImg.height);
      const dw = sketchImg.width * fitScale;
      const dh = sketchImg.height * fitScale;
      ctx.drawImage(sketchImg, -dw / 2, -dh / 2, dw, dh);
      ctx.restore();
    };

    if (mode === 'blend') {
      drawTransformedSketch(blendOpacity / 100);
    } else if (mode === 'blink' && showSketchFrame) {
      drawTransformedSketch(1);
    }
  }, [
    sketchImg,
    referenceCanvas,
    edgeCompareCanvas,
    mode,
    blendOpacity,
    showSketchFrame,
    scale,
    offsetX,
    offsetY,
    rotation,
  ]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-5 py-3.5">
          <div>
            <h3 className="text-base font-semibold text-zinc-100">
              Proportion Self-Check Overlay
            </h3>
            <p className="text-xs text-zinc-400">
              Capture or upload your paper sketch to compare angles, alignments, and proportions directly against the reference.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-zinc-800 p-1.5 text-zinc-300 hover:bg-zinc-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="grid flex-1 gap-4 overflow-y-auto p-5 md:grid-cols-[1fr_280px]">
          {/* Left Viewport */}
          <div className="flex min-h-[340px] flex-col items-center justify-center rounded-xl border border-zinc-800 bg-zinc-950 p-3">
            {cameraActive ? (
              <div className="relative w-full max-w-md overflow-hidden rounded-lg">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  className="w-full object-contain"
                />
                {/* Ghost Alignment Guide over live camera */}
                <img
                  src={fineLineCanvas.toDataURL()}
                  alt="Alignment ghost guide"
                  className="pointer-events-none absolute inset-0 h-full w-full object-contain opacity-30"
                />
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={handleCaptureSketch}
                    className="flex-1 rounded-xl bg-amber-400 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-300"
                  >
                    Snap Sketch Photo
                  </button>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="rounded-xl bg-zinc-800 px-3 py-2 text-xs text-zinc-300"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : sketchImg ? (
              <canvas
                ref={compareCanvasRef}
                className="max-h-[60vh] max-w-full rounded-lg shadow-lg"
              />
            ) : (
              <div className="max-w-sm space-y-4 text-center">
                <p className="text-sm text-zinc-300">
                  Take a photo of your sketchbook page using the live ghost guide, or upload an image file.
                </p>
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    onClick={startCamera}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-sky-500 px-4 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-sky-400"
                  >
                    <Camera className="h-4 w-4" />
                    Camera + Ghost Guide
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-zinc-800 px-4 py-2.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-700"
                  >
                    <ImagePlus className="h-4 w-4" />
                    Upload Sketch
                  </button>
                </div>
              </div>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileUpload}
              className="hidden"
            />
          </div>

          {/* Right Inspection Controls */}
          <div className="space-y-4">
            <div className="space-y-2">
              <span className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">
                Inspection Mode
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => setMode('blend')}
                  className={`flex flex-col items-center gap-1 rounded-lg p-2 text-xs font-medium ${
                    mode === 'blend'
                      ? 'bg-amber-400 text-zinc-950'
                      : 'bg-zinc-800 text-zinc-300'
                  }`}
                >
                  <Layers className="h-4 w-4" />
                  Opacity
                </button>
                <button
                  type="button"
                  onClick={() => setMode('blink')}
                  className={`flex flex-col items-center gap-1 rounded-lg p-2 text-xs font-medium ${
                    mode === 'blink'
                      ? 'bg-amber-400 text-zinc-950'
                      : 'bg-zinc-800 text-zinc-300'
                  }`}
                >
                  <FlipHorizontal className="h-4 w-4" />
                  Blink Flip
                </button>
                <button
                  type="button"
                  onClick={() => setMode('edge')}
                  className={`flex flex-col items-center gap-1 rounded-lg p-2 text-xs font-medium ${
                    mode === 'edge'
                      ? 'bg-amber-400 text-zinc-950'
                      : 'bg-zinc-800 text-zinc-300'
                  }`}
                >
                  <Eye className="h-4 w-4" />
                  Edge Diff
                </button>
              </div>
            </div>

            {mode === 'blend' && (
              <div className="space-y-1.5 rounded-xl bg-zinc-950/70 p-3">
                <div className="flex justify-between text-xs text-zinc-300">
                  <span>Sketch Opacity</span>
                  <span>{blendOpacity}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={blendOpacity}
                  onChange={(e) => setBlendOpacity(Number(e.target.value))}
                  className="w-full accent-amber-400"
                />
              </div>
            )}

            {mode === 'blink' && (
              <div className="space-y-2 rounded-xl bg-zinc-950/70 p-3 text-xs text-zinc-300">
                <label className="flex items-center justify-between">
                  <span>Auto-Blink (0.65s)</span>
                  <input
                    type="checkbox"
                    checked={autoBlink}
                    onChange={(e) => setAutoBlink(e.target.checked)}
                    className="accent-amber-400"
                  />
                </label>
                {!autoBlink && (
                  <button
                    type="button"
                    onMouseDown={() => setShowSketchFrame(false)}
                    onMouseUp={() => setShowSketchFrame(true)}
                    onTouchStart={() => setShowSketchFrame(false)}
                    onTouchEnd={() => setShowSketchFrame(true)}
                    className="w-full rounded-lg bg-zinc-800 py-2 font-medium text-amber-300"
                  >
                    Hold to Peek Reference
                  </button>
                )}
              </div>
            )}

            {mode === 'edge' && (
              <div className="rounded-xl bg-zinc-950/70 p-3 text-xs text-zinc-300">
                <p>
                  <span className="font-semibold text-cyan-400">Cyan</span> = Reference contours
                </p>
                <p>
                  <span className="font-semibold text-pink-400">Magenta</span> = Your sketch lines
                </p>
              </div>
            )}

            {sketchImg && mode !== 'edge' && (
              <div className="space-y-2.5 rounded-xl bg-zinc-950/70 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-zinc-400 uppercase">
                    Quick Align
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setScale(1);
                      setOffsetX(0);
                      setOffsetY(0);
                      setRotation(0);
                    }}
                    className="flex items-center gap-1 text-zinc-400 hover:text-zinc-200"
                  >
                    <RotateCcw className="h-3 w-3" /> Reset
                  </button>
                </div>

                <div>
                  <div className="flex justify-between text-zinc-400">
                    <span>Scale</span>
                    <span>{Math.round(scale * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={1.6}
                    step={0.02}
                    value={scale}
                    onChange={(e) => setScale(Number(e.target.value))}
                    className="w-full accent-sky-400"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-zinc-400">
                    <span>Tilt Angle</span>
                    <span>{rotation}°</span>
                  </div>
                  <input
                    type="range"
                    min={-20}
                    max={20}
                    step={1}
                    value={rotation}
                    onChange={(e) => setRotation(Number(e.target.value))}
                    className="w-full accent-sky-400"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-zinc-400">
                    <span>Horizontal Shift</span>
                    <span>{offsetX}px</span>
                  </div>
                  <input
                    type="range"
                    min={-150}
                    max={150}
                    value={offsetX}
                    onChange={(e) => setOffsetX(Number(e.target.value))}
                    className="w-full accent-sky-400"
                  />
                </div>

                <div>
                  <div className="flex justify-between text-zinc-400">
                    <span>Vertical Shift</span>
                    <span>{offsetY}px</span>
                  </div>
                  <input
                    type="range"
                    min={-150}
                    max={150}
                    value={offsetY}
                    onChange={(e) => setOffsetY(Number(e.target.value))}
                    className="w-full accent-sky-400"
                  />
                </div>
              </div>
            )}

            {sketchImg && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={startCamera}
                  className="flex-1 rounded-xl bg-zinc-800 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
                >
                  Retake Photo
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 rounded-xl bg-zinc-800 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
                >
                  Replace File
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};