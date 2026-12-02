export interface Point2D {
  x: number;
  y: number;
}

export interface EnvelopeAnalysis {
  hull: Point2D[];
  bounds: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
    width: number;
    height: number;
  };
  centerX: number;
  centerY: number;
  aspectRatio: number; // width / height
}

export interface ProcessedLayers {
  width: number;
  height: number;
  notan: ImageData;
  value3: ImageData;
  value5: ImageData;
  coarseLineart: ImageData;
  fineLineart: ImageData;
  envelope: EnvelopeAnalysis;
}

export type StudyPhase = 'foundation' | 'notan' | 'structure' | 'shading';

export interface LayerMix {
  referenceOpacity: number;
  envelopeOpacity: number;
  gridOpacity: number;
  notanOpacity: number;
  value3Opacity: number;
  value5Opacity: number;
  coarseLineOpacity: number;
  fineLineOpacity: number;
}

export interface DrawingStep {
  stepNumber: number;
  totalSteps: number;
  phase: StudyPhase;
  title: string;
  instruction: string;
  checklist: string[];
  layers: LayerMix;
}