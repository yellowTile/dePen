import React, { useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Eye,
  Grid,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  DrawingStep,
  EnvelopeAnalysis,
  LoomisConstruction,
} from '../engine/types';
import {
  type CachedLayerCanvases,
  renderCompositeFrame,
} from '../utils/canvasHelper';

interface StudyCanvasProps {
  cache: CachedLayerCanvases;
  envelope: EnvelopeAnalysis;
  loomis: LoomisConstruction | null;
  useLoomis: boolean;
  activeStep: DrawingStep;
}

export const StudyCanvas: React.FC<StudyCanvasProps> = ({
  cache,
  envelope,
  loomis,
  useLoomis,
  activeStep,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0 });

  const [showGrid, setShowGrid] = useState(true);
  const [gridDivisions, setGridDivisions] = useState(3);
  const [showPlumbLines, setShowPlumbLines] = useState(true);
  const [refOpacityOverride, setRefOpacityOverride] = useState<number | null>(
    null
  );

  useEffect(() => {
    setRefOpacityOverride(null);
  }, [activeStep.stepNumber]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = cache.reference.width;
    canvas.height = cache.reference.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    renderCompositeFrame(
      ctx,
      cache,
      envelope,
      loomis,
      useLoomis,
      activeStep.layers,
      {
        showGrid,
        gridDivisions,
        showPlumbLines,
        refOpacityOverride,
      }
    );
  }, [
    cache,
    envelope,
    loomis,
    useLoomis,
    activeStep,
    showGrid,
    gridDivisions,
    showPlumbLines,
    refOpacityOverride,
  ]);

  const handlePointerDown = (e: React.PointerEvent) => {
    setDragging(true);
    dragStartRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging) return;
    setPan({
      x: e.clientX - dragStartRef.current.x,
      y: e.clientY - dragStartRef.current.y,
    });
  };

  const handlePointerUp = () => setDragging(false);

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const currentRefPercent = Math.round(
    (refOpacityOverride !== null
      ? refOpacityOverride
      : activeStep.layers.referenceOpacity) * 100
  );

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900">
      {/* Top Studio Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 bg-zinc-950/80 px-3 py-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowGrid((v) => !v)}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
              showGrid
                ? 'bg-blue-500/20 text-blue-300 ring-1 ring-blue-500/40'
                : 'bg-zinc-800 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Grid className="h-3.5 w-3.5" />
            Grid ({gridDivisions}x{gridDivisions})
          </button>

          {showGrid && (
            <button
              type="button"
              onClick={() => setGridDivisions((d) => (d === 3 ? 4 : 3))}
              className="rounded-lg bg-zinc-800 px-2 py-1.5 text-xs text-zinc-300 hover:bg-zinc-700"
              title="Switch 3x3 / 4x4 Grid"
            >
              {gridDivisions === 3 ? '4x4' : '3x3'}
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowPlumbLines((v) => !v)}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
              showPlumbLines
                ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-500/40'
                : 'bg-zinc-800 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Crosshair className="h-3.5 w-3.5" />
            Plumb Lines
          </button>
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() =>
              setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))
            }
            className="rounded-lg bg-zinc-800 p-1.5 text-zinc-300 hover:bg-zinc-700"
            aria-label="Zoom out"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[3rem] text-center text-xs font-medium text-zinc-300">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() =>
              setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))
            }
            className="rounded-lg bg-zinc-800 p-1.5 text-zinc-300 hover:bg-zinc-700"
            aria-label="Zoom in"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={resetView}
            className="rounded-lg bg-zinc-800 p-1.5 text-zinc-300 hover:bg-zinc-700"
            title="Reset Zoom & Pan"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive Viewport */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        className="relative flex min-h-[380px] flex-1 cursor-grab items-center justify-center overflow-hidden bg-zinc-950 p-4 active:cursor-grabbing sm:min-h-[480px]"
      >
        <canvas
          ref={canvasRef}
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
          }}
          className="max-h-[65vh] max-w-full rounded-lg shadow-2xl transition-transform duration-75"
        />
      </div>

      {/* Loomis Color Key (shown when Loomis Method is active) */}
      {loomis && useLoomis && activeStep.layers.loomisOpacity > 0.05 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-zinc-800/80 bg-zinc-900/90 px-4 py-1.5 text-[11px] text-zinc-400">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Cranium & Jaw
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            Side Plane & Cross
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-rose-500" />
            Brow & Center Axis
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-sky-400" />
            Hairline & Nose Thirds
          </span>
        </div>
      )}

      {/* Bottom Reference Opacity Slider */}
      <div className="flex items-center gap-3 border-t border-zinc-800 bg-zinc-950/80 px-4 py-2.5">
        <Eye className="h-4 w-4 shrink-0 text-zinc-400" />
        <span className="shrink-0 text-xs text-zinc-400">Photo Opacity</span>
        <input
          type="range"
          min={0}
          max={100}
          value={currentRefPercent}
          onChange={(e) => setRefOpacityOverride(Number(e.target.value) / 100)}
          className="w-full accent-amber-400"
        />
        <span className="w-10 text-right text-xs font-medium text-zinc-200">
          {currentRefPercent}%
        </span>
      </div>
    </div>
  );
};