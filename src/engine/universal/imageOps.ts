import type { EnvelopeAnalysis, Point2D, ProcessedLayers } from '../types';

/**
 * Converts RGBA pixels into perceptual luminance (0..255) matching human eye sensitivity.
 */
export function extractLuminance(imageData: ImageData): Float32Array {
  const { data, width, height } = imageData;
  const lum = new Float32Array(width * height);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    lum[p] = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
  }
  return lum;
}

/**
 * Fast separable 1D Gaussian blur for simplifying fine surface textures.
 */
export function gaussianBlur(
  src: Float32Array,
  width: number,
  height: number,
  sigma: number
): Float32Array {
  const radius = Math.max(1, Math.ceil(sigma * 2.5));
  const size = radius * 2 + 1;
  const kernel = new Float32Array(size);
  let sum = 0;

  for (let i = -radius; i <= radius; i++) {
    const val = Math.exp(-(i * i) / (2 * sigma * sigma));
    kernel[i + radius] = val;
    sum += val;
  }
  for (let i = 0; i < size; i++) kernel[i] /= sum;

  const temp = new Float32Array(width * height);
  const dst = new Float32Array(width * height);

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      let acc = 0;
      for (let k = -radius; k <= radius; k++) {
        const sx = Math.min(width - 1, Math.max(0, x + k));
        acc += src[rowOffset + sx] * kernel[k + radius];
      }
      temp[rowOffset + x] = acc;
    }
  }

  // Vertical pass
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) {
      let acc = 0;
      for (let k = -radius; k <= radius; k++) {
        const sy = Math.min(height - 1, Math.max(0, y + k));
        acc += temp[sy * width + x] * kernel[k + radius];
      }
      dst[y * width + x] = acc;
    }
  }

  return dst;
}

/**
 * Computes a 2-value Notan shadow pattern using Otsu's automatic thresholding.
 */
export function computeNotan(
  lum: Float32Array,
  width: number,
  height: number
): ImageData {
  const blurred = gaussianBlur(lum, width, height, 3.2);
  const hist = new Uint32Array(256);
  const total = width * height;

  for (let i = 0; i < total; i++) {
    const bin = Math.min(255, Math.max(0, Math.round(blurred[i])));
    hist[bin]++;
  }

  let sumAll = 0;
  for (let t = 0; t < 256; t++) sumAll += t * hist[t];

  let sumB = 0;
  let wB = 0;
  let maxVariance = -1;
  let threshold = 128;

  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;

    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const variance = wB * wF * (mB - mF) * (mB - mF);

    if (variance > maxVariance) {
      maxVariance = variance;
      threshold = t;
    }
  }

  const out = new ImageData(width, height);
  for (let i = 0, p = 0; i < total; i++, p += 4) {
    const isLight = blurred[i] >= threshold;
    const v = isLight ? 248 : 26;
    out.data[p] = v;
    out.data[p + 1] = isLight ? 246 : 26;
    out.data[p + 2] = isLight ? 242 : 30;
    out.data[p + 3] = 255;
  }

  return out;
}

/**
 * Groups luminance into K distinct value planes via fast 1D histogram K-Means.
 */
export function computeValueGroups(
  lum: Float32Array,
  width: number,
  height: number,
  k: number
): ImageData {
  const smoothed = gaussianBlur(lum, width, height, 1.8);
  const total = width * height;
  const hist = new Uint32Array(256);

  for (let i = 0; i < total; i++) {
    hist[Math.min(255, Math.max(0, Math.round(smoothed[i])))]++;
  }

  const centroids = new Float32Array(k);
  for (let c = 0; c < k; c++) {
    centroids[c] = ((c + 0.5) * 255) / k;
  }

  const lookup = new Uint8Array(256);

  for (let iter = 0; iter < 15; iter++) {
    const sums = new Float64Array(k);
    const counts = new Float64Array(k);

    for (let bin = 0; bin < 256; bin++) {
      let bestC = 0;
      let bestDist = Math.abs(bin - centroids[0]);
      for (let c = 1; c < k; c++) {
        const d = Math.abs(bin - centroids[c]);
        if (d < bestDist) {
          bestDist = d;
          bestC = c;
        }
      }
      lookup[bin] = bestC;
      sums[bestC] += bin * hist[bin];
      counts[bestC] += hist[bin];
    }

    for (let c = 0; c < k; c++) {
      if (counts[c] > 0) {
        centroids[c] = sums[c] / counts[c];
      }
    }
  }

  // Sort centroids dark-to-light and map to balanced graphite value ramp
  const sorted = Array.from(centroids).sort((a, b) => a - b);
  const out = new ImageData(width, height);

  for (let i = 0, p = 0; i < total; i++, p += 4) {
    const bin = Math.min(255, Math.max(0, Math.round(smoothed[i])));
    const clusterTone = centroids[lookup[bin]];
    const rank = sorted.indexOf(clusterTone);
    const ramp = Math.round(32 + (rank / Math.max(1, k - 1)) * 214);

    out.data[p] = ramp;
    out.data[p + 1] = ramp;
    out.data[p + 2] = Math.min(255, ramp + 2);
    out.data[p + 3] = 255;
  }

  return out;
}

/**
 * Extended Difference of Gaussians (XDoG) for graphite-style lineart with transparent background.
 */
export function computeXdogLineart(
  lum: Float32Array,
  width: number,
  height: number,
  mode: 'coarse' | 'fine'
): ImageData {
  const sigma = mode === 'coarse' ? 1.35 : 0.75;
  const g1 = gaussianBlur(lum, width, height, sigma);
  const g2 = gaussianBlur(lum, width, height, sigma * 1.6);

  const pWeight = mode === 'coarse' ? 18 : 24;
  const epsilon = mode === 'coarse' ? -3.2 : -1.4;
  const phi = 0.45;

  const out = new ImageData(width, height);
  const total = width * height;

  for (let i = 0, p = 0; i < total; i++, p += 4) {
    const diff = (1 + pWeight) * g1[i] - pWeight * g2[i];
    const tone =
      diff >= epsilon ? 1 : 1 + Math.tanh(phi * (diff - epsilon));
    const inkAlpha = Math.min(255, Math.max(0, Math.round((1 - tone) * 255)));

    out.data[p] = 28;
    out.data[p + 1] = 27;
    out.data[p + 2] = 32;
    out.data[p + 3] = inkAlpha;
  }

  return out;
}

/**
 * Estimates subject silhouette and computes an outer Convex Hull Envelope + plumb center.
 */
export function computeEnvelope(
  imageData: ImageData,
  lum: Float32Array
): EnvelopeAnalysis {
  const { data, width, height } = imageData;

  // Sample average border RGB to estimate background tone
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  let borderCount = 0;

  for (let x = 0; x < width; x += 2) {
    for (const y of [0, height - 1]) {
      const idx = (y * width + x) * 4;
      bgR += data[idx];
      bgG += data[idx + 1];
      bgB += data[idx + 2];
      borderCount++;
    }
  }
  bgR /= borderCount;
  bgG /= borderCount;
  bgB /= borderCount;

  const points: Point2D[] = [];
  let sumX = 0;
  let sumY = 0;
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;

  const step = Math.max(2, Math.floor(Math.min(width, height) / 140));

  for (let y = step; y < height - step; y += step) {
    for (let x = step; x < width - step; x += step) {
      const idx = (y * width + x) * 4;
      const colorDiff =
        Math.abs(data[idx] - bgR) +
        Math.abs(data[idx + 1] - bgG) +
        Math.abs(data[idx + 2] - bgB);

      const gx = Math.abs(lum[y * width + x + 1] - lum[y * width + x - 1]);
      const gy = Math.abs(lum[(y + 1) * width + x] - lum[(y - 1) * width + x]);
      const gradient = gx + gy;

      if (colorDiff > 65 || gradient > 42) {
        points.push({ x, y });
        sumX += x;
        sumY += y;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  // Fallback if image contrast is very uniform
  if (points.length < 12) {
    const padX = Math.round(width * 0.15);
    const padY = Math.round(height * 0.1);
    return {
      hull: [
        { x: padX, y: padY },
        { x: width - padX, y: padY },
        { x: width - padX, y: height - padY },
        { x: padX, y: height - padY },
      ],
      bounds: {
        minX: padX,
        minY: padY,
        maxX: width - padX,
        maxY: height - padY,
        width: width - padX * 2,
        height: height - padY * 2,
      },
      centerX: Math.round(width / 2),
      centerY: Math.round(height / 2),
      aspectRatio: (width - padX * 2) / Math.max(1, height - padY * 2),
    };
  }

  const hull = buildConvexHull(points);
  const boxW = Math.max(1, maxX - minX);
  const boxH = Math.max(1, maxY - minY);

  return {
    hull,
    bounds: { minX, minY, maxX, maxY, width: boxW, height: boxH },
    centerX: Math.round(sumX / points.length),
    centerY: Math.round(sumY / points.length),
    aspectRatio: Number((boxW / boxH).toFixed(2)),
  };
}

function buildConvexHull(pts: Point2D[]): Point2D[] {
  const sorted = [...pts].sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  const cross = (o: Point2D, a: Point2D, b: Point2D) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

  const lower: Point2D[] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }

  const upper: Point2D[] = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }

  upper.pop();
  lower.pop();
  return lower.concat(upper);
}

/**
 * Runs the full v0.1 Universal Analysis pipeline on a resized reference ImageData.
 */
export function processReferenceImage(imageData: ImageData): ProcessedLayers {
  const { width, height } = imageData;
  const lum = extractLuminance(imageData);

  return {
    width,
    height,
    category: 'universal',
    loomis: null,
    notan: computeNotan(lum, width, height),
    value3: computeValueGroups(lum, width, height, 3),
    value5: computeValueGroups(lum, width, height, 5),
    coarseLineart: computeXdogLineart(lum, width, height, 'coarse'),
    fineLineart: computeXdogLineart(lum, width, height, 'fine'),
    envelope: computeEnvelope(imageData, lum),
  };
}