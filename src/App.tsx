import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FolderPlus,
  PencilRuler,
  ScanFace,
  ScanSearch,
  Shapes,
} from 'lucide-react';
import { detectLoomisConstruction } from './engine/plugins/portraitLoomis';
import { generateDrawingSteps } from './engine/stepSlicer';
import type { DrawingStep, ProcessedLayers } from './engine/types';
import { processReferenceImage } from './engine/universal/imageOps';
import { SelfCheckModal } from './components/SelfCheckModal';
import { StudyCanvas } from './components/StudyCanvas';
import { UploadPanel } from './components/UploadPanel';
import {
  buildLayerCache,
  type CachedLayerCanvases,
  loadScaledImageData,
} from './utils/canvasHelper';

const PHASE_BADGE: Record<DrawingStep['phase'], { label: string; style: string }> = {
  foundation: {
    label: 'Phase 1 · Construction & Proportions',
    style: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  notan: {
    label: 'Phase 2 · 2-Value Notan',
    style: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  structure: {
    label: 'Phase 3 · Structure & 3-Value',
    style: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  },
  shading: {
    label: 'Phase 4 · 5-Value & Core Shadows',
    style: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  },
};

export function App() {
  const [stepCount, setStepCount] = useState(8);
  const [studyTitle, setStudyTitle] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  const [processed, setProcessed] = useState<ProcessedLayers | null>(null);
  const [layerCache, setLayerCache] = useState<CachedLayerCanvases | null>(null);
  const [useLoomis, setUseLoomis] = useState(true);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [selfCheckOpen, setSelfCheckOpen] = useState(false);

  const steps = useMemo(() => {
    if (!processed) return [];
    return generateDrawingSteps(
      stepCount,
      processed.envelope,
      processed.loomis,
      useLoomis
    );
  }, [processed, stepCount, useLoomis]);

  const activeStep =
    steps[Math.min(activeStepIdx, Math.max(0, steps.length - 1))];

  const handleImageSelected = async (dataUrl: string, label: string) => {
    setIsProcessing(true);
    try {
      const scaledData = await loadScaledImageData(dataUrl, 640);
      await new Promise((r) => setTimeout(r, 20));

      const universalResult = processReferenceImage(scaledData);
      const cache = buildLayerCache(scaledData, universalResult);
      const loomis = await detectLoomisConstruction(cache.reference);

      const fullResult: ProcessedLayers = {
        ...universalResult,
        category: loomis ? 'portrait-loomis' : 'universal',
        loomis,
      };

      setProcessed(fullResult);
      setLayerCache(cache);
      setUseLoomis(Boolean(loomis));
      setStudyTitle(label);
      setActiveStepIdx(0);
    } catch (err) {
      console.error(err);
      alert('Could not process this image. Please try another photo.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleStepCountChange = (newCount: number) => {
    setStepCount(newCount);
    setActiveStepIdx((prev) => Math.min(prev, newCount - 1));
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      {/* App Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/90 bg-zinc-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400 text-zinc-950 shadow">
              <PencilRuler className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-zinc-100">
                  dePen
                </h1>
                <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] font-medium text-zinc-400">
                  v0.2 Loomis + Universal
                </span>
              </div>
              <p className="text-[11px] text-zinc-400">
                Traditional Drawing Fundamentals Studio
              </p>
            </div>
          </div>

          {processed && layerCache && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelfCheckOpen(true)}
                className="flex items-center gap-1.5 rounded-xl bg-sky-500/20 px-3 py-2 text-xs font-semibold text-sky-300 ring-1 ring-sky-500/40 transition hover:bg-sky-500/30"
              >
                <ScanSearch className="h-4 w-4" />
                Check My Sketch
              </button>

              <button
                type="button"
                onClick={() => {
                  setProcessed(null);
                  setLayerCache(null);
                }}
                className="flex items-center gap-1.5 rounded-xl bg-zinc-800 px-3 py-2 text-xs font-medium text-zinc-200 transition hover:bg-zinc-700"
              >
                <FolderPlus className="h-4 w-4" />
                New Reference
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 py-6">
        {isProcessing ? (
          <div className="flex min-h-[360px] flex-col items-center justify-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-8 text-center">
            <div className="h-9 w-9 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
            <p className="text-sm font-medium text-zinc-200">
              Detecting Subject, 3D Loomis Head Planes, Notan & Value Groups...
            </p>
            <p className="text-xs text-zinc-400">
              100% local on your device — zero server uploads
            </p>
          </div>
        ) : !processed || !layerCache || !activeStep ? (
          <UploadPanel
            stepCount={stepCount}
            onStepCountChange={handleStepCountChange}
            onImageSelected={handleImageSelected}
            isProcessing={isProcessing}
          />
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
            {/* Interactive Studio Canvas */}
            <StudyCanvas
              cache={layerCache}
              envelope={processed.envelope}
              loomis={processed.loomis}
              useLoomis={useLoomis}
              activeStep={activeStep}
            />

            {/* Step Navigator & Fundamental Coach */}
            <aside className="flex flex-col justify-between gap-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
              <div className="space-y-4">
                {/* Smart Subject Mode Switcher */}
                <div className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950/80 p-2">
                  {processed.loomis ? (
                    <>
                      <button
                        type="button"
                        onClick={() => setUseLoomis(true)}
                        className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
                          useLoomis
                            ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        <ScanFace className="h-3.5 w-3.5" />
                        Loomis Method
                      </button>
                      <button
                        type="button"
                        onClick={() => setUseLoomis(false)}
                        className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition ${
                          !useLoomis
                            ? 'bg-red-500/20 text-red-300 ring-1 ring-red-500/40'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        <Shapes className="h-3.5 w-3.5" />
                        Envelope
                      </button>
                    </>
                  ) : (
                    <div className="flex w-full items-center justify-center gap-1.5 py-1 text-xs font-medium text-zinc-300">
                      <Shapes className="h-3.5 w-3.5 text-red-400" />
                      Universal Envelope Mode (No human face detected)
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                      PHASE_BADGE[activeStep.phase].style
                    }`}
                  >
                    {PHASE_BADGE[activeStep.phase].label}
                  </span>
                  <span className="truncate text-xs text-zinc-500" title={studyTitle}>
                    {studyTitle}
                  </span>
                </div>

                {/* Step Progress Pills */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-zinc-400">
                    <span>
                      Step <strong className="text-zinc-100">{activeStep.stepNumber}</strong> of{' '}
                      {steps.length}
                    </span>
                    <label className="flex items-center gap-1.5">
                      <span>Total Steps:</span>
                      <select
                        value={stepCount}
                        onChange={(e) => handleStepCountChange(Number(e.target.value))}
                        className="rounded bg-zinc-800 px-1.5 py-0.5 text-xs text-zinc-200"
                      >
                        {[3, 4, 5, 6, 8, 10, 12, 16, 20, 24].map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="flex gap-1">
                    {steps.map((s, idx) => (
                      <button
                        key={s.stepNumber}
                        type="button"
                        onClick={() => setActiveStepIdx(idx)}
                        className={`h-2 flex-1 rounded-full transition ${
                          idx === activeStepIdx
                            ? 'bg-amber-400'
                            : idx < activeStepIdx
                              ? 'bg-amber-400/40'
                              : 'bg-zinc-800 hover:bg-zinc-700'
                        }`}
                        title={s.title}
                      />
                    ))}
                  </div>
                </div>

                {/* Step Title & Fundamental Guidance */}
                <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
                  <h2 className="text-base font-semibold text-zinc-100">
                    {activeStep.title}
                  </h2>
                  <p className="text-sm leading-relaxed text-zinc-300">
                    {activeStep.instruction}
                  </p>
                </div>

                {/* Actionable Artist Checklist */}
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">
                    Fundamental Checklist
                  </h3>
                  <ul className="space-y-2">
                    {activeStep.checklist.map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-2 rounded-lg bg-zinc-950/40 p-2.5 text-xs text-zinc-300"
                      >
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Prev / Next Controls */}
              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  disabled={activeStepIdx === 0}
                  onClick={() => setActiveStepIdx((i) => Math.max(0, i - 1))}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-zinc-800 py-3 text-sm font-semibold text-zinc-200 transition hover:bg-zinc-700 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Previous
                </button>
                <button
                  type="button"
                  disabled={activeStepIdx === steps.length - 1}
                  onClick={() =>
                    setActiveStepIdx((i) => Math.min(steps.length - 1, i + 1))
                  }
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-400 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-amber-300 disabled:opacity-40"
                >
                  Next Step
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </aside>
          </div>
        )}
      </main>

      {/* Self-Check Overlay Modal */}
      {selfCheckOpen && layerCache && (
        <SelfCheckModal
          referenceCanvas={layerCache.reference}
          fineLineCanvas={layerCache.fineLineart}
          onClose={() => setSelfCheckOpen(false)}
        />
      )}
    </div>
  );
}

export default App;