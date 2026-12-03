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
  aspectRatio: number;
}

export interface LoomisConstruction {
  sphereCenter: Point2D;
  sphereRadius: number;
  nearSideOval: Point2D[];
  farSideOval: Point2D[];
  nearSideCenter: Point2D;
  nearSideVerticalAxis: [Point2D, Point2D];
  nearSideHorizontalAxis: [Point2D, Point2D];
  centerMeridian: Point2D[];
  browArc: Point2D[];
  hairlinePoint: Point2D;
  browPoint: Point2D;
  noseBasePoint: Point2D;
  chinPoint: Point2D;
  hairlineBar: [Point2D, Point2D];
  noseBar: [Point2D, Point2D];
  jawPolyline: Point2D[];
  /** Symmetrical 3D cheek plane borders separating front face plane from side planes */
  cheekLines: [Point2D, Point2D][];
  headTiltDeg: number;
  headTurnLabel: string;
}

export type SubjectCategory = 'portrait-loomis' | 'universal';

export interface ProcessedLayers {
  width: number;
  height: number;
  category: SubjectCategory;
  loomis: LoomisConstruction | null;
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
  loomisOpacity: number;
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