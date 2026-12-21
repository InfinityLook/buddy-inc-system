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
}

export interface GestureCommand {
  gesture: HandGestureId;
  deltaPanX: number;
  deltaPanY: number;
  deltaScale: number;
  deltaRotationDeg: number;
  confidence: number;
}

export function computeWristAngleDeg(wrist: HandLandmark2D, middleMcp: HandLandmark2D): number {
  const dx = middleMcp.x - wrist.x;
  const dy = middleMcp.y - wrist.y;
  return (Math.atan2(dy, dx) * 180) / Math.PI + 90;
}

export function emaSmooth(prev: number, next: number, alpha = 0.28): number {
  return prev + (next - prev) * alpha;
}

export function applyDeadzone(valueDeg: number, deadzoneDeg: number): number {
  if (Math.abs(valueDeg) < deadzoneDeg) return 0;
  return valueDeg > 0 ? valueDeg - deadzoneDeg : valueDeg + deadzoneDeg;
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

  const relAngle = curr.wristAngleDeg - calibration.neutralWristAngleDeg;
  const filteredAngle = applyDeadzone(relAngle, calibration.deadzoneDeg) * calibration.sensitivity;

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
      deltaRotationDeg: filteredAngle * 0.12,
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
