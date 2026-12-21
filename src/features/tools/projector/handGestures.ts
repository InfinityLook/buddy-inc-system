import { HandCalibration, HandGestureId } from './projectorTypes';

export interface HandLandmark2D {
  x: number;
  y: number;
}

export interface HandFrameState {
  detected: boolean;
  wristAngleDeg: number;
  pinchDistance: number;
  palmCenter: HandLandmark2D;
  spread: number;
  fingersExtended: number;
  landmarks?: HandLandmark2D[]; // volitelně 21 bodů (0 = zápěstí, 4/8/12/16/20 = špičky prstů)
}

export interface GestureCommand {
  gesture: HandGestureId;
  deltaPanX: number;
  deltaPanY: number;
  deltaScale: number;
  deltaRotationDeg: number;
  confidence: number;
}

export type HandOverlayPart = 'wrist' | 'palm' | 'finger_primary' | 'finger_secondary';

export interface HandOverlayRing {
  id: string;
  part: HandOverlayPart;
  label: string;
  x: number; // 0..1
  y: number; // 0..1
  radius: number; // 0..1
  highlighted: boolean;
}

export interface HandOverlayData {
  wristRing: HandOverlayRing | null;
  palmRing: HandOverlayRing | null;
  fingerRings: HandOverlayRing[];
  wristVector: { from: HandLandmark2D; to: HandLandmark2D; angleDeg: number } | null;
}

function normalizeAngleDeg(angle: number): number {
  let wrapped = angle % 360;
  if (wrapped > 180) wrapped -= 360;
  if (wrapped < -180) wrapped += 360;
  return wrapped;
}

export function computeWristAngleDeg(wrist: HandLandmark2D, middleMcp: HandLandmark2D): number {
  const dx = middleMcp.x - wrist.x;
  const dy = middleMcp.y - wrist.y;
  return normalizeAngleDeg((Math.atan2(dy, dx) * 180) / Math.PI + 90);
}

export function emaSmooth(prev: number, next: number, alpha = 0.28): number {
  const a = Math.min(0.95, Math.max(0.05, alpha));
  return prev + (next - prev) * a;
}

export function emaAngleSmooth(prevDeg: number, nextDeg: number, alpha = 0.28): number {
  const a = Math.min(0.95, Math.max(0.05, alpha));
  const delta = normalizeAngleDeg(nextDeg - prevDeg);
  return normalizeAngleDeg(prevDeg + delta * a);
}

export function applyDeadzone(valueDeg: number, deadzoneDeg: number): number {
  if (Math.abs(valueDeg) < deadzoneDeg) return 0;
  return valueDeg > 0 ? valueDeg - deadzoneDeg : valueDeg + deadzoneDeg;
}

/**
 * Vyhladí surový snímek ruky proti třesu (vhodné před evaluateHandGesture).
 */
export function smoothHandFrameState(
  prev: HandFrameState | null,
  curr: HandFrameState,
  alpha = 0.28
): HandFrameState {
  if (!prev || !prev.detected || !curr.detected) return curr;

  return {
    detected: true,
    wristAngleDeg: emaAngleSmooth(prev.wristAngleDeg, curr.wristAngleDeg, alpha),
    pinchDistance: emaSmooth(prev.pinchDistance, curr.pinchDistance, Math.min(0.6, alpha + 0.1)),
    palmCenter: {
      x: emaSmooth(prev.palmCenter.x, curr.palmCenter.x, alpha),
      y: emaSmooth(prev.palmCenter.y, curr.palmCenter.y, alpha)
    },
    spread: emaSmooth(prev.spread, curr.spread, alpha),
    fingersExtended: curr.fingersExtended,
    landmarks: curr.landmarks
  };
}

/**
 * Připraví kroužky pro zápěstí, ruku/dlaň a prsty pro overlay nad kamerou.
 */
export function buildHandOverlayData(
  frame: HandFrameState,
  activeGesture: HandGestureId,
  options?: { showFingers?: boolean }
): HandOverlayData {
  if (!frame.detected) {
    return { wristRing: null, palmRing: null, fingerRings: [], wristVector: null };
  }

  const showFingers = options?.showFingers ?? true;
  const baseRadius = Math.min(0.18, Math.max(0.07, frame.spread * 0.45 || 0.11));

  const palmRing: HandOverlayRing = {
    id: 'hand-palm',
    part: 'palm',
    label: 'RUKA',
    x: frame.palmCenter.x,
    y: frame.palmCenter.y,
    radius: baseRadius,
    highlighted: activeGesture === 'open_palm_pan' || activeGesture === 'fist_lock'
  };

  const landmarks = frame.landmarks;
  if (!landmarks || landmarks.length < 21) {
    return {
      wristRing: null,
      palmRing,
      fingerRings: [],
      wristVector: null
    };
  }

  const wrist = landmarks[0];
  const middleMcp = landmarks[9];

  const wristRing: HandOverlayRing = {
    id: 'hand-wrist',
    part: 'wrist',
    label: 'ZÁPĚSTÍ',
    x: wrist.x,
    y: wrist.y,
    radius: 0.045,
    highlighted: activeGesture === 'wrist_rotate'
  };

  const tipSpecs: Array<{ index: number; label: string; primary: boolean }> = [
    { index: 4, label: 'T', primary: true },
    { index: 8, label: 'I', primary: true },
    { index: 12, label: 'M', primary: false },
    { index: 16, label: 'R', primary: false },
    { index: 20, label: 'P', primary: false }
  ];

  const fingerRings: HandOverlayRing[] = showFingers
    ? tipSpecs.map((spec) => ({
        id: `finger-${spec.index}`,
        part: spec.primary ? 'finger_primary' : 'finger_secondary',
        label: spec.label,
        x: landmarks[spec.index].x,
        y: landmarks[spec.index].y,
        radius: spec.primary ? 0.024 : 0.018,
        highlighted: spec.primary && activeGesture === 'pinch_drag'
      }))
    : [];

  return {
    wristRing,
    palmRing,
    fingerRings,
    wristVector: {
      from: wrist,
      to: middleMcp,
      angleDeg: frame.wristAngleDeg
    }
  };
}

export function evaluateHandGesture(
  prev: HandFrameState | null,
  curr: HandFrameState,
  calibration: HandCalibration,
  locked: boolean
): GestureCommand {
  if (locked || !curr.detected) {
    return {
      gesture: locked ? 'fist_lock' : 'idle',
      deltaPanX: 0,
      deltaPanY: 0,
      deltaScale: 1,
      deltaRotationDeg: 0,
      confidence: 0
    };
  }

  const relAngle = normalizeAngleDeg(curr.wristAngleDeg - calibration.neutralWristAngleDeg);
  const filteredAngle = applyDeadzone(relAngle, calibration.deadzoneDeg) * calibration.sensitivity;

  // Pinch zoom (když se mění vzdálenost palce a ukazováčku při 2 prstech)
  if (prev && prev.detected && curr.fingersExtended <= 2) {
    const pinchDelta = curr.pinchDistance - prev.pinchDistance;
    if (Math.abs(pinchDelta) > 0.012 && curr.pinchDistance >= 0.055) {
      const scaleFactor = Math.min(1.15, Math.max(0.88, 1 + pinchDelta * 2.4 * calibration.sensitivity));
      return {
        gesture: 'pinch_drag',
        deltaPanX: 0,
        deltaPanY: 0,
        deltaScale: Number(scaleFactor.toFixed(3)),
        deltaRotationDeg: 0,
        confidence: 0.87
      };
    }
  }

  if (curr.fingersExtended <= 1 && curr.pinchDistance < 0.055) {
    return {
      gesture: 'pinch_drag',
      deltaPanX: prev ? (curr.palmCenter.x - prev.palmCenter.x) * 900 : 0,
      deltaPanY: prev ? (curr.palmCenter.y - prev.palmCenter.y) * 900 : 0,
      deltaScale: 1,
      deltaRotationDeg: 0,
      confidence: 0.85
    };
  }

  if (Math.abs(filteredAngle) > 4 && curr.fingersExtended >= 3) {
    return {
      gesture: 'wrist_rotate',
      deltaPanX: 0,
      deltaPanY: 0,
      deltaScale: 1,
      deltaRotationDeg: Number((filteredAngle * 0.12).toFixed(2)),
      confidence: 0.82
    };
  }

  if (curr.fingersExtended >= 4) {
    return {
      gesture: 'open_palm_pan',
      deltaPanX: prev ? (curr.palmCenter.x - prev.palmCenter.x) * 1100 : 0,
      deltaPanY: prev ? (curr.palmCenter.y - prev.palmCenter.y) * 1100 : 0,
      deltaScale: 1,
      deltaRotationDeg: 0,
      confidence: 0.9
    };
  }

  return {
    gesture: 'idle',
    deltaPanX: 0,
    deltaPanY: 0,
    deltaScale: 1,
    deltaRotationDeg: 0,
    confidence: 0.5
  };
}
