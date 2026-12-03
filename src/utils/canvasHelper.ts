import type {
  EnvelopeAnalysis,
  LayerMix,
  LoomisConstruction,
  Point2D,
  ProcessedLayers,
} from '../engine/types';

export interface CachedLayerCanvases {
  reference: HTMLCanvasElement;
  notan: HTMLCanvasElement;
  value3: HTMLCanvasElement;
  value5: HTMLCanvasElement;
  coarseLineart: HTMLCanvasElement;
  fineLineart: HTMLCanvasElement;
}

export function imageDataToCanvas(imageData: ImageData): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = imageData.width;
  canvas.height = imageData.height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.putImageData(imageData, 0, 0);
  }
  return canvas;
}

export function buildLayerCache(
  refImageData: ImageData,
  layers: ProcessedLayers
): CachedLayerCanvases {
  return {
    reference: imageDataToCanvas(refImageData),
    notan: imageDataToCanvas(layers.notan),
    value3: imageDataToCanvas(layers.value3),
    value5: imageDataToCanvas(layers.value5),
    coarseLineart: imageDataToCanvas(layers.coarseLineart),
    fineLineart: imageDataToCanvas(layers.fineLineart),
  };
}

export async function loadScaledImageData(
  src: string,
  maxDim = 640
): Promise<ImageData> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const width = Math.max(32, Math.round(img.width * scale));
      const height = Math.max(32, Math.round(img.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas 2D context unavailable'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(ctx.getImageData(0, 0, width, height));
    };
    img.onerror = () => reject(new Error('Failed to load reference image'));
    img.src = src;
  });
}

function strokePolyline(
  ctx: CanvasRenderingContext2D,
  pts: Point2D[],
  close = false
) {
  if (pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  if (close) ctx.closePath();
  ctx.stroke();
}

function drawLoomisOverlay(
  ctx: CanvasRenderingContext2D,
  loomis: LoomisConstruction,
  alpha: number
) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Far side plane (subtle dashed temple slice)
  ctx.save();
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
  ctx.lineWidth = 1.4;
  strokePolyline(ctx, loomis.farSideOval, true);
  ctx.restore();

  // 2. Main Cranial Sphere (Teal/Emerald construction circle)
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(
    loomis.sphereCenter.x,
    loomis.sphereCenter.y,
    loomis.sphereRadius,
    0,
    Math.PI * 2
  );
  ctx.stroke();

  // 3. Near Side Plane Oval + Crosshairs (Amber/Orange)
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 2.2;
  strokePolyline(ctx, loomis.nearSideOval, true);

  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(
    loomis.nearSideVerticalAxis[0].x,
    loomis.nearSideVerticalAxis[0].y
  );
  ctx.lineTo(
    loomis.nearSideVerticalAxis[1].x,
    loomis.nearSideVerticalAxis[1].y
  );
  ctx.moveTo(
    loomis.nearSideHorizontalAxis[0].x,
    loomis.nearSideHorizontalAxis[0].y
  );
  ctx.lineTo(
    loomis.nearSideHorizontalAxis[1].x,
    loomis.nearSideHorizontalAxis[1].y
  );
  ctx.stroke();

  // Ear/jaw hinge anchor dot
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(loomis.nearSideCenter.x, loomis.nearSideCenter.y, 3.5, 0, Math.PI * 2);
  ctx.fill();

  // 4. Curved Brow Line & Vertical Center Meridian (Crimson/Rose)
  ctx.strokeStyle = '#f43f5e';
  ctx.lineWidth = 2.2;
  strokePolyline(ctx, loomis.browArc, false);
  strokePolyline(ctx, loomis.centerMeridian, false);

  // 5. Hairline & Nose Base Thirds Bars (Sky Blue)
  ctx.strokeStyle = '#0ea5e9';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(loomis.hairlineBar[0].x, loomis.hairlineBar[0].y);
  ctx.lineTo(loomis.hairlineBar[1].x, loomis.hairlineBar[1].y);
  ctx.moveTo(loomis.noseBar[0].x, loomis.noseBar[0].y);
  ctx.lineTo(loomis.noseBar[1].x, loomis.noseBar[1].y);
  ctx.stroke();

  // Facial Thirds landmark dots (Hairline, Brow, Nose, Chin)
  ctx.fillStyle = '#f43f5e';
  for (const pt of [
    loomis.hairlinePoint,
    loomis.browPoint,
    loomis.noseBasePoint,
    loomis.chinPoint,
  ]) {
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 6. Jawline & Chin Wedge (Emerald)
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 2.2;
  strokePolyline(ctx, loomis.jawPolyline, false);

  ctx.save();
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.75)';
  ctx.lineWidth = 1.5;
  for (const [start, end] of loomis.cheekLines) {
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
  }
  ctx.restore();
}

export function renderCompositeFrame(
  ctx: CanvasRenderingContext2D,
  cache: CachedLayerCanvases,
  envelope: EnvelopeAnalysis,
  loomis: LoomisConstruction | null,
  useLoomis: boolean,
  mix: LayerMix,
  options: {
    showGrid: boolean;
    gridDivisions: number;
    showPlumbLines: boolean;
    refOpacityOverride: number | null;
  }
): void {
  const { width, height } = cache.reference;
  ctx.clearRect(0, 0, width, height);

  ctx.fillStyle = '#faf8f5';
  ctx.fillRect(0, 0, width, height);

  const effectiveRefOpacity =
    options.refOpacityOverride !== null
      ? options.refOpacityOverride
      : mix.referenceOpacity;

  const drawLayer = (source: HTMLCanvasElement, alpha: number) => {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, Math.max(0, alpha));
    ctx.drawImage(source, 0, 0);
    ctx.restore();
  };

  drawLayer(cache.reference, effectiveRefOpacity);
  drawLayer(cache.notan, mix.notanOpacity);
  drawLayer(cache.value3, mix.value3Opacity);
  drawLayer(cache.value5, mix.value5Opacity);
  drawLayer(cache.coarseLineart, mix.coarseLineOpacity);
  drawLayer(cache.fineLineart, mix.fineLineOpacity);

  // Proportion Grid
  if (options.showGrid && mix.gridOpacity > 0.01) {
    ctx.save();
    ctx.globalAlpha = mix.gridOpacity * 0.5;
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 1;
    const divs = options.gridDivisions;

    for (let i = 1; i < divs; i++) {
      const gx = (width / divs) * i;
      const gy = (height / divs) * i;
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, height);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(width, gy);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3D Loomis Method Overlay (when active)
  if (loomis && useLoomis) {
    drawLoomisOverlay(ctx, loomis, mix.loomisOpacity);
  }

  // Outer Envelope Polygon & Plumb Lines
  if (mix.envelopeOpacity > 0.01) {
    ctx.save();
    ctx.globalAlpha = mix.envelopeOpacity;

    if (envelope.hull.length >= 3) {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      strokePolyline(ctx, envelope.hull, true);

      ctx.fillStyle = '#ef4444';
      for (const pt of envelope.hull) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (options.showPlumbLines) {
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = '#0ea5e9';
      ctx.lineWidth = 1.25;

      ctx.beginPath();
      ctx.moveTo(envelope.centerX, 0);
      ctx.lineTo(envelope.centerX, height);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, envelope.centerY);
      ctx.lineTo(width, envelope.centerY);
      ctx.stroke();
    }

    ctx.restore();
  }
}

export function createSamplePortraitDataUrl(): string {
  const w = 480;
  const h = 600;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#d8d3cb');
  bg.addColorStop(1, '#9e978e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#383a42';
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.92, 185, 130, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  const neckGrad = ctx.createLinearGradient(w * 0.4, 0, w * 0.6, 0);
  neckGrad.addColorStop(0, '#e2b99b');
  neckGrad.addColorStop(0.65, '#b98667');
  neckGrad.addColorStop(1, '#6f4834');
  ctx.fillStyle = neckGrad;
  ctx.fillRect(w * 0.42, h * 0.56, w * 0.16, h * 0.22);

  ctx.fillStyle = 'rgba(55, 32, 22, 0.65)';
  ctx.beginPath();
  ctx.ellipse(w * 0.51, h * 0.61, 52, 26, 0.15, 0, Math.PI * 2);
  ctx.fill();

  const faceGrad = ctx.createRadialGradient(w * 0.42, h * 0.36, 20, w * 0.5, h * 0.42, 145);
  faceGrad.addColorStop(0, '#f7d7be');
  faceGrad.addColorStop(0.6, '#d6a483');
  faceGrad.addColorStop(1, '#754b36');
  ctx.fillStyle = faceGrad;
  ctx.beginPath();
  ctx.ellipse(w * 0.49, h * 0.41, 96, 128, -0.06, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#241d1b';
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.34, 108, 118, -0.05, Math.PI * 0.92, Math.PI * 2.15);
  ctx.fill();

  ctx.fillStyle = 'rgba(72, 43, 30, 0.55)';
  ctx.beginPath();
  ctx.ellipse(w * 0.42, h * 0.39, 26, 12, -0.08, 0, Math.PI * 2);
  ctx.ellipse(w * 0.55, h * 0.38, 24, 12, 0.08, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(80, 48, 34, 0.5)';
  ctx.beginPath();
  ctx.moveTo(w * 0.48, h * 0.38);
  ctx.lineTo(w * 0.52, h * 0.48);
  ctx.lineTo(w * 0.47, h * 0.49);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#6d3b32';
  ctx.beginPath();
  ctx.ellipse(w * 0.48, h * 0.53, 24, 6, -0.04, 0, Math.PI * 2);
  ctx.fill();

  return canvas.toDataURL('image/png');
}