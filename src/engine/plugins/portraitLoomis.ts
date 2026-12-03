import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import type { LoomisConstruction, Point2D } from '../types';

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

let cachedLandmarker: FaceLandmarker | null = null;
let loadFailed = false;

const WASM_CDN =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

async function getFaceLandmarker(): Promise<FaceLandmarker | null> {
  if (cachedLandmarker) return cachedLandmarker;
  if (loadFailed) return null;

  try {
    const vision = await FilesetResolver.forVisionTasks(WASM_CDN);
    cachedLandmarker = await FaceLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: MODEL_URL,
        delegate: 'CPU',
      },
      runningMode: 'IMAGE',
      numFaces: 1,
      minFaceDetectionConfidence: 0.45,
      minFacePresenceConfidence: 0.45,
    });
    return cachedLandmarker;
  } catch (err) {
    console.warn('MediaPipe FaceLandmarker unavailable, using universal mode:', err);
    loadFailed = true;
    return null;
  }
}

const add3 = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.x + b.x,
  y: a.y + b.y,
  z: a.z + b.z,
});

const sub3 = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.x - b.x,
  y: a.y - b.y,
  z: a.z - b.z,
});

const scale3 = (v: Vec3, s: number): Vec3 => ({
  x: v.x * s,
  y: v.y * s,
  z: v.z * s,
});

const dot3 = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;

const cross3 = (a: Vec3, b: Vec3): Vec3 => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});

const norm3 = (v: Vec3): Vec3 => {
  const len = Math.hypot(v.x, v.y, v.z) || 1;
  return { x: v.x / len, y: v.y / len, z: v.z / len };
};

const to2D = (v: Vec3): Point2D => ({ x: v.x, y: v.y });

/**
 * Projects an anatomically calibrated, 3D-symmetrical Loomis Method construction
 * in isotropic pixel space (+X right, +Y down, -Z toward viewer).
 */
export async function detectLoomisConstruction(
  sourceCanvas: HTMLCanvasElement
): Promise<LoomisConstruction | null> {
  const landmarker = await getFaceLandmarker();
  if (!landmarker) return null;

  const result = landmarker.detect(sourceCanvas);
  const landmarks = result.faceLandmarks?.[0];
  if (!landmarks || landmarks.length < 468) return null;

  const w = sourceCanvas.width;
  const h = sourceCanvas.height;

  // MediaPipe x and z share width scale; y uses height scale -> isotropic 3D pixel space
  const lm = (idx: number): Vec3 => ({
    x: landmarks[idx].x * w,
    y: landmarks[idx].y * h,
    z: landmarks[idx].z * w,
  });

  const foreheadTop = lm(10); // Upper forehead near hairline
  const glabella = lm(9); // Brow ridge center
  const noseBase = lm(2); // Bottom of nose (subnasale)
  const chin = lm(152); // Bottom of chin (menton)

  // Average multiple symmetrical left-to-right facial pairs for rock-solid 3D right vector
  const pairOuterEyes = sub3(lm(263), lm(33));
  const pairInnerEyes = sub3(lm(362), lm(133));
  const pairTragus = sub3(lm(454), lm(234));
  const pairMouth = sub3(lm(291), lm(61));

  const avgRight = add3(
    add3(pairOuterEyes, pairInnerEyes),
    add3(pairTragus, pairMouth)
  );
  const rHat = norm3(avgRight);

  // Orthonormal down & forward vectors (+Z is away from viewer, so dHat x rHat points toward viewer)
  const rawDown = sub3(chin, foreheadTop);
  const dHat = norm3(sub3(rawDown, scale3(rHat, dot3(rawDown, rHat))));
  const fHat = norm3(cross3(dHat, rHat));

  // Measure true facial thirds along dHat
  const browToNose = Math.max(8, dot3(sub3(noseBase, glabella), dHat));
  const noseToChin = Math.max(8, dot3(sub3(chin, noseBase), dHat));
  const third = (browToNose + noseToChin) / 2;

  // True cranial sphere radius (~1.40x facial third so top reaches skull crown & back covers ear)
  const sphereRadius = third * 1.4;

  // Sphere center sits behind glabella and slightly above the brow line so crown & ear align naturally
  const sphereCenter3 = sub3(
    sub3(glabella, scale3(fHat, sphereRadius * 0.96)),
    scale3(dHat, third * 0.16)
  );

  // Side plane slice (~0.66 of sphere radius; ear sits in the lower-back quadrant behind the vertical axis)
  const sideOffset = sphereRadius * 0.66;
  const sideRadius = Math.sqrt(
    Math.max(1, sphereRadius * sphereRadius - sideOffset * sideOffset)
  );

  // Since -Z is toward viewer, the side plane with negative rHat.z faces the camera
  const nearSign = rHat.z <= 0 ? 1 : -1;
  const nearSideCenter3 = add3(sphereCenter3, scale3(rHat, nearSign * sideOffset));
  const farSideCenter3 = add3(sphereCenter3, scale3(rHat, -nearSign * sideOffset));

  const sampleCircleOnPlane = (
    center: Vec3,
    axisA: Vec3,
    axisB: Vec3,
    radius: number,
    segments = 48
  ): Point2D[] => {
    const pts: Point2D[] = [];
    for (let i = 0; i <= segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      const p = add3(
        center,
        add3(
          scale3(axisA, Math.cos(theta) * radius),
          scale3(axisB, Math.sin(theta) * radius)
        )
      );
      pts.push(to2D(p));
    }
    return pts;
  };

  const nearSideOval = sampleCircleOnPlane(
    nearSideCenter3,
    dHat,
    fHat,
    sideRadius
  );
  const farSideOval = sampleCircleOnPlane(
    farSideCenter3,
    dHat,
    fHat,
    sideRadius
  );

  // Crosshairs on the visible side plane (vertical axis runs right in front of the ear; horizontal aligns with brow)
  const nearSideVerticalAxis: [Point2D, Point2D] = [
    to2D(sub3(nearSideCenter3, scale3(dHat, sideRadius))),
    to2D(add3(nearSideCenter3, scale3(dHat, sideRadius))),
  ];
  const nearSideHorizontalAxis: [Point2D, Point2D] = [
    to2D(sub3(nearSideCenter3, scale3(fHat, sideRadius))),
    to2D(add3(nearSideCenter3, scale3(fHat, sideRadius))),
  ];

  // Brow arc across the front of the cranium passing cleanly through glabella
  const maxTheta = Math.acos(sideOffset / sphereRadius);
  const browArc: Point2D[] = [];
  for (let i = 0; i <= 28; i++) {
    const t = -maxTheta + (i / 28) * (maxTheta * 2);
    const p = add3(
      sphereCenter3,
      add3(
        scale3(rHat, Math.sin(t) * sphereRadius),
        scale3(fHat, Math.cos(t) * sphereRadius)
      )
    );
    browArc.push(to2D(p));
  }

  // Symmetrical 3D midline points (zero lateral rHat offset from glabella)
  const browToChinDrop = dot3(sub3(chin, glabella), dHat);
  const browToChinDepth = dot3(sub3(chin, glabella), fHat);
  const chinCenter3 = add3(
    glabella,
    add3(scale3(dHat, browToChinDrop), scale3(fHat, browToChinDepth))
  );

  const browToNoseDepth = dot3(sub3(noseBase, glabella), fHat);
  const noseCenter3 = add3(
    glabella,
    add3(scale3(dHat, browToNose), scale3(fHat, browToNoseDepth))
  );

  // Smooth Center Meridian: crown -> glabella -> nose base -> symmetrical chin center
  const centerMeridian: Point2D[] = [];
  for (let i = 0; i <= 16; i++) {
    const phi = -Math.PI * 0.5 + (i / 16) * (Math.PI * 0.5);
    const p = add3(
      sphereCenter3,
      add3(
        scale3(dHat, Math.sin(phi) * sphereRadius),
        scale3(fHat, Math.cos(phi) * sphereRadius)
      )
    );
    centerMeridian.push(to2D(p));
  }
  centerMeridian.push(to2D(glabella), to2D(noseCenter3), to2D(chinCenter3));

  // Facial thirds bars (Hairline & Nose Base)
  const hairline3 = sub3(glabella, scale3(dHat, third));
  const halfBarWidth = sideOffset * 0.88;
  const hairlineBar: [Point2D, Point2D] = [
    to2D(sub3(hairline3, scale3(rHat, halfBarWidth))),
    to2D(add3(hairline3, scale3(rHat, halfBarWidth))),
  ];
  const noseBar: [Point2D, Point2D] = [
    to2D(sub3(noseCenter3, scale3(rHat, halfBarWidth * 0.78))),
    to2D(add3(noseCenter3, scale3(rHat, halfBarWidth * 0.78))),
  ];

  // 100% 3D-Symmetrical Jawline & Cheek Planes
  const leftSideCenter3 = sub3(sphereCenter3, scale3(rHat, sideOffset));
  const rightSideCenter3 = add3(sphereCenter3, scale3(rHat, sideOffset));

  // Jaw hinges directly at the bottom of both side ovals (under each ear)
  const leftHinge3 = add3(leftSideCenter3, scale3(dHat, sideRadius * 0.82));
  const rightHinge3 = add3(rightSideCenter3, scale3(dHat, sideRadius * 0.82));

  // Symmetrical back jaw corners (gonions)
  const gonionDrop = browToChinDrop * 0.66;
  const gonionForward = sphereRadius * 0.22;
  const gonionHalfWidth = sideOffset * 0.9;
  const leftGonion3 = add3(
    sub3(sphereCenter3, scale3(rHat, gonionHalfWidth)),
    add3(scale3(dHat, gonionDrop), scale3(fHat, gonionForward))
  );
  const rightGonion3 = add3(
    add3(sphereCenter3, scale3(rHat, gonionHalfWidth)),
    add3(scale3(dHat, gonionDrop), scale3(fHat, gonionForward))
  );

  // Symmetrical chin width corners
  const chinHalfWidth = third * 0.3;
  const leftChinCorner3 = sub3(chinCenter3, scale3(rHat, chinHalfWidth));
  const rightChinCorner3 = add3(chinCenter3, scale3(rHat, chinHalfWidth));

  const jawPolyline: Point2D[] = [
    to2D(leftHinge3),
    to2D(leftGonion3),
    to2D(leftChinCorner3),
    to2D(chinCenter3),
    to2D(rightChinCorner3),
    to2D(rightGonion3),
    to2D(rightHinge3),
  ];

  // Symmetrical cheek plane lines (connecting front brow/zygoma corners of side ovals to chin corners)
  const leftBrowCorner3 = add3(leftSideCenter3, scale3(fHat, sideRadius));
  const rightBrowCorner3 = add3(rightSideCenter3, scale3(fHat, sideRadius));
  const cheekLines: [Point2D, Point2D][] = [
    [to2D(leftBrowCorner3), to2D(leftChinCorner3)],
    [to2D(rightBrowCorner3), to2D(rightChinCorner3)],
  ];

  const headTiltDeg = Math.round((Math.atan2(rHat.y, rHat.x) * 180) / Math.PI);
  const absYaw = Math.abs(fHat.x);
  const headTurnLabel =
    absYaw < 0.16
      ? 'Front View'
      : absYaw < 0.55
        ? fHat.x > 0
          ? '3/4 View (Right)'
          : '3/4 View (Left)'
        : fHat.x > 0
          ? 'Profile (Right)'
          : 'Profile (Left)';

  return {
    sphereCenter: to2D(sphereCenter3),
    sphereRadius,
    nearSideOval,
    farSideOval,
    nearSideCenter: to2D(nearSideCenter3),
    nearSideVerticalAxis,
    nearSideHorizontalAxis,
    centerMeridian,
    browArc,
    hairlinePoint: to2D(hairline3),
    browPoint: to2D(glabella),
    noseBasePoint: to2D(noseCenter3),
    chinPoint: to2D(chinCenter3),
    hairlineBar,
    noseBar,
    jawPolyline,
    cheekLines,
    headTiltDeg,
    headTurnLabel,
  };
}