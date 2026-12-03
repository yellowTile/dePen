import React, { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Layers, Sparkles, X } from 'lucide-react';
import { createSamplePortraitDataUrl } from '../utils/canvasHelper';

interface UploadPanelProps {
  stepCount: number;
  onStepCountChange: (count: number) => void;
  onImageSelected: (dataUrl: string, label: string) => void;
  isProcessing: boolean;
}

const STEP_PRESETS = [4, 6, 8, 12, 16];

export const UploadPanel: React.FC<UploadPanelProps> = ({
  stepCount,
  onStepCountChange,
  onImageSelected,
  isProcessing,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);

  useEffect(() => {
    return () => {
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [stream]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImageSelected(reader.result, file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const openCamera = async () => {
    setCameraError(null);
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      setStream(mediaStream);
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream;
        }
      });
    } catch {
      setCameraError(
        'Camera access unavailable or denied. Please upload an image from your gallery instead.'
      );
    }
  };

  const closeCamera = () => {
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      setStream(null);
    }
    setCameraOpen(false);
  };

  const capturePhoto = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/png');
    closeCamera();
    onImageSelected(dataUrl, 'Camera Capture');
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-6 shadow-xl">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold text-zinc-100">
          Start a Traditional Drawing Study
        </h2>
        <p className="text-sm text-zinc-400">
          Upload a portrait headshot, bust-up, or any reference photo. dePen breaks it down
          into envelope proportions, Notan shadow patterns, value planes, and progressive lineart.
        </p>
      </div>

      {/* Step Count Selector */}
      <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
        <div className="flex items-center justify-between">
          <label className="flex items-center gap-2 text-sm font-medium text-zinc-200">
            <Layers className="h-4 w-4 text-amber-400" />
            Number of Study Steps
          </label>
          <span className="rounded-md bg-amber-500/15 px-2.5 py-0.5 text-sm font-semibold text-amber-300">
            {stepCount} Steps
          </span>
        </div>

        <input
          type="range"
          min={3}
          max={24}
          value={stepCount}
          onChange={(e) => onStepCountChange(Number(e.target.value))}
          className="w-full accent-amber-400"
        />

        <div className="flex flex-wrap gap-2">
          {STEP_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => onStepCountChange(preset)}
              className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
                stepCount === preset
                  ? 'bg-amber-400 text-zinc-950'
                  : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
              }`}
            >
              {preset} Steps
            </button>
          ))}
        </div>
      </div>

      {/* Live Camera Viewfinder */}
      {cameraOpen ? (
        <div className="space-y-3 rounded-xl border border-zinc-700 bg-black p-3">
          <div className="relative overflow-hidden rounded-lg">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              className="max-h-80 w-full object-contain"
            />
            <button
              type="button"
              onClick={closeCamera}
              className="absolute top-2 right-2 rounded-full bg-zinc-900/80 p-1.5 text-zinc-200 hover:bg-zinc-800"
              aria-label="Close camera"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={capturePhoto}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-300"
          >
            <Camera className="h-4 w-4" />
            Capture Reference Photo
          </button>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => fileInputRef.current?.click()}
            className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-zinc-700 bg-zinc-950/60 p-6 text-center transition hover:border-amber-400/70 hover:bg-zinc-900 disabled:opacity-50"
          >
            <ImagePlus className="h-7 w-7 text-amber-400" />
            <span className="text-sm font-semibold text-zinc-100">
              Upload from Gallery / Files
            </span>
            <span className="text-xs text-zinc-400">JPG, PNG, or WebP</span>
          </button>

          <button
            type="button"
            disabled={isProcessing}
            onClick={openCamera}
            className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-zinc-700 bg-zinc-950/60 p-6 text-center transition hover:border-sky-400/70 hover:bg-zinc-900 disabled:opacity-50"
          >
            <Camera className="h-7 w-7 text-sky-400" />
            <span className="text-sm font-semibold text-zinc-100">
              Take Photo with Camera
            </span>
            <span className="text-xs text-zinc-400">Use phone or webcam</span>
          </button>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />

      {cameraError && (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          {cameraError}
        </p>
      )}

      {/* One-Click Built-in Sample Portrait */}
      <div className="border-t border-zinc-800 pt-4">
        <button
          type="button"
          disabled={isProcessing}
          onClick={() =>
            onImageSelected(
              createSamplePortraitDataUrl(),
              'Built-in Bust-Up Portrait Study'
            )
          }
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800/70 py-2.5 text-xs font-medium text-zinc-200 transition hover:bg-zinc-800 disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4 text-amber-400" />
          Try Built-in Bust-Up Portrait Study (Instant Offline Test)
        </button>
      </div>
    </div>
  );
};