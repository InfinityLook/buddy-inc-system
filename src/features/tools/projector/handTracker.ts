import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import {
  computeWristAngleDeg,
  HandFrameState,
  HandLandmark2D
} from './handGestures';

const WASM_CDN =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export async function createProjectorHandLandmarker(): Promise<HandLandmarker> {
  const vision = await FilesetResolver.forVisionTasks(WASM_CDN);

  try {
    return await HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: MODEL_URL,
        delegate: 'GPU'
      },
      runningMode: 'VIDEO',
      numHands: 1
    });
  } catch {
    return HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: MODEL_URL,
        delegate: 'CPU'
      },
      runningMode: 'VIDEO',
      numHands: 1
    });
  }
}

function dist2D(a: HandLandmark2D, b: HandLandmark2D): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function countExtendedFingers(lm: HandLandmark2D[]): number {
  if (lm.length < 21) return 0;
  let count = 0;

  // Palec: porovnání vzdálenosti špičky (4) od malíkového kloubu (17) vs IP (3)
  if (dist2D(lm[4], lm[17]) > dist2D(lm[3], lm[17]) * 1.08) count += 1;

  // Ukazováček, prostředníček, prsteníček, malíček: špička dál od zápěstí než PIP kloub
  const fingers: Array<[number, number]> = [
    [8, 6],
    [12, 10],
    [16, 14],
    [20, 18]
  ];
  for (const [tip, pip] of fingers) {
    if (dist2D(lm[tip], lm[0]) > dist2D(lm[pip], lm[0]) * 1.05) {
      count += 1;
    }
  }
  return count;
}

export function landmarksToHandFrame(rawLandmarks: HandLandmark2D[]): HandFrameState {
  if (rawLandmarks.length < 21) {
    return {
      detected: false,
      wristAngleDeg: 0,
      pinchDistance: 1,
      palmCenter: { x: 0.5, y: 0.5 },
      spread: 0,
      fingersExtended: 0
    };
  }

  const wrist = rawLandmarks[0];
  const middleMcp = rawLandmarks[9];
  const palmIndices = [0, 5, 9, 13, 17];

  const palmCenter: HandLandmark2D = {
    x: palmIndices.reduce((s, i) => s + rawLandmarks[i].x, 0) / palmIndices.length,
    y: palmIndices.reduce((s, i) => s + rawLandmarks[i].y, 0) / palmIndices.length
  };

  const palmScale = Math.max(0.05, dist2D(wrist, middleMcp));
  const pinchDistance = dist2D(rawLandmarks[4], rawLandmarks[8]) / palmScale;
  const spread = dist2D(rawLandmarks[4], rawLandmarks[20]) / palmScale;

  return {
    detected: true,
    wristAngleDeg: computeWristAngleDeg(wrist, middleMcp),
    pinchDistance,
    palmCenter,
    spread,
    fingersExtended: countExtendedFingers(rawLandmarks),
    landmarks: rawLandmarks
  };
}
