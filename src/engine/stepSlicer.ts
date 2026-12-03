import type {
  DrawingStep,
  EnvelopeAnalysis,
  LayerMix,
  LoomisConstruction,
  StudyPhase,
} from './types';

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, Number(v.toFixed(2))));
}

export function generateDrawingSteps(
  totalSteps: number,
  envelope: EnvelopeAnalysis,
  loomis: LoomisConstruction | null,
  useLoomis: boolean
): DrawingStep[] {
  const count = Math.max(3, Math.min(30, Math.round(totalSteps)));
  const steps: DrawingStep[] = [];
  const hasLoomis = Boolean(loomis && useLoomis);

  for (let i = 0; i < count; i++) {
    const stepNumber = i + 1;
    const progress = count === 1 ? 1 : i / (count - 1);

    let phase: StudyPhase;
    let title: string;
    let instruction: string;
    let checklist: string[];
    let layers: LayerMix;

    if (progress <= 0.28) {
      const t = progress / 0.28;
      phase = 'foundation';

      if (hasLoomis && loomis) {
        title =
          t < 0.5
            ? `Step ${stepNumber}: Loomis Cranial Sphere & Side Plane`
            : `Step ${stepNumber}: Facial Thirds & Jawline Construction`;
        instruction =
          t < 0.5
            ? `Start with a light circle for the cranium, then slice off the side plane (${loomis.headTurnLabel}, tilt ${loomis.headTiltDeg}°). Establish the cross axis on the side oval to lock the head's 3D angle.`
            : 'Project the center meridian down from the brow ridge and mark equal facial thirds (hairline, brow, nose base, chin). Attach the jaw wedge from the side-plane hinge down to the chin.';
        checklist = [
          `Angle check: ${loomis.headTurnLabel} (${loomis.headTiltDeg}° head tilt)`,
          'Keep the cranial circle and sliced side-plane oval light and loose',
          'Verify equal thirds: Hairline → Brow → Nose Base → Chin',
        ];
        layers = {
          referenceOpacity: clamp01(0.18 + t * 0.1),
          loomisOpacity: 1,
          envelopeOpacity: 0.25,
          gridOpacity: 0.65,
          notanOpacity: 0,
          value3Opacity: 0,
          value5Opacity: 0,
          coarseLineOpacity: clamp01(t * 0.3),
          fineLineOpacity: 0,
        };
      } else {
        title = `Step ${stepNumber}: Outer Envelope & Plumb Alignment`;
        instruction =
          'Block in the largest outer angles with straight, light strokes before drawing any features. Compare the subject width-to-height ratio and check vertical plumb alignments.';
        checklist = [
          `Check overall width-to-height proportion (~${envelope.aspectRatio}:1)`,
          'Use light straight lines to capture the outer silhouette tilt',
          'Verify vertical plumb alignments from top of head to shoulders',
        ];
        layers = {
          referenceOpacity: clamp01(0.15 + t * 0.1),
          loomisOpacity: 0,
          envelopeOpacity: 1,
          gridOpacity: 0.85,
          notanOpacity: 0,
          value3Opacity: 0,
          value5Opacity: 0,
          coarseLineOpacity: clamp01(t * 0.35),
          fineLineOpacity: 0,
        };
      }
    } else if (progress <= 0.52) {
      const t = (progress - 0.28) / 0.24;
      phase = 'notan';
      title = `Step ${stepNumber}: 2-Value Notan & Shadow Shapes`;
      instruction =
        'Squint at the reference to group all darks into a single connected shadow shape. Map the shadow under the brow, nose, and chin directly onto your construction framework.';
      checklist = [
        'Keep every shadow area unified as one flat dark tone',
        'Anchor eye-socket and nose shadows to the Loomis brow & nose lines',
        'Leave lit planes completely untouched paper white',
      ];
      layers = {
        referenceOpacity: clamp01(0.22 + t * 0.1),
        loomisOpacity: hasLoomis ? clamp01(0.75 - t * 0.45) : 0,
        envelopeOpacity: hasLoomis ? 0 : clamp01(0.75 - t * 0.45),
        gridOpacity: clamp01(0.55 - t * 0.3),
        notanOpacity: clamp01(0.85 - t * 0.35),
        value3Opacity: clamp01(t * 0.45),
        value5Opacity: 0,
        coarseLineOpacity: clamp01(0.45 + t * 0.3),
        fineLineOpacity: 0,
      };
    } else if (progress <= 0.78) {
      const t = (progress - 0.52) / 0.26;
      phase = 'structure';
      title = `Step ${stepNumber}: Structural Lineart & 3-Value Planes`;
      instruction =
        'Refine primary contours and place the eyes, nose, and mouth along the 3D cross-axes. Establish three clear value families: light, midtone, and shadow.';
      checklist = [
        'Keep eyes aligned parallel to the curved Loomis brow arc',
        'Separate true shadow shapes from lit midtone planes',
        'Vary line weight—keep edges softer on the lit side',
      ];
      layers = {
        referenceOpacity: clamp01(0.35 + t * 0.25),
        loomisOpacity: hasLoomis ? 0.2 : 0,
        envelopeOpacity: hasLoomis ? 0 : 0.2,
        gridOpacity: 0.25,
        notanOpacity: 0,
        value3Opacity: clamp01(0.75 - t * 0.35),
        value5Opacity: clamp01(t * 0.55),
        coarseLineOpacity: 0.85,
        fineLineOpacity: clamp01(0.25 + t * 0.45),
      };
    } else {
      const t = (progress - 0.78) / 0.22;
      phase = 'shading';
      title = `Step ${stepNumber}: 5-Value Shading, Core Shadows & Accents`;
      instruction =
        'Build smooth halftone transitions around form turns, deepen core shadows along the terminator line, and preserve crisp paper highlights.';
      checklist = [
        'Darken core shadows and deep occlusion accents last',
        'Keep reflected light inside shadows darker than lit midtones',
        'Check overall value balance by squinting at your paper',
      ];
      layers = {
        referenceOpacity: clamp01(0.65 + t * 0.35),
        loomisOpacity: 0,
        envelopeOpacity: 0,
        gridOpacity: clamp01(0.2 - t * 0.2),
        notanOpacity: 0,
        value3Opacity: 0,
        value5Opacity: clamp01(0.7 - t * 0.35),
        coarseLineOpacity: clamp01(0.75 - t * 0.35),
        fineLineOpacity: clamp01(0.7 + t * 0.2),
      };
    }

    steps.push({
      stepNumber,
      totalSteps: count,
      phase,
      title,
      instruction,
      checklist,
      layers,
    });
  }

  return steps;
}