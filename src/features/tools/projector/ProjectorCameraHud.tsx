import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  ChevronDown,
  ChevronUp,
  Lock,
  RotateCcw,
  SlidersHorizontal,
  Unlock
} from 'lucide-react';
import {
  buildHandOverlayData,
  HandFrameState,
  HandOverlayRing
} from './handGestures';
import { HandCalibration, HandGestureId } from './projectorTypes';

interface ProjectorCameraHudProps {
  calibration: HandCalibration;
  activeGesture: HandGestureId;
  gesturesLocked: boolean;
  handFrame?: HandFrameState | null;
  onToggleLock: () => void;
  onChangeCalibration: (next: HandCalibration) => void;
  onTriggerGestureTest: (gesture: HandGestureId) => void;
}

function drawRing(
  ctx: CanvasRenderingContext2D,
  ring: HandOverlayRing,
  width: number,
  height: number,
  mirror: boolean
) {
  const rawX = mirror ? 1 - ring.x : ring.x;
  const cx = rawX * width;
  const cy = ring.y * height;
  const radius = Math.max(4, ring.radius * Math.min(width, height));

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);

  if (ring.part === 'wrist') {
    ctx.lineWidth = ring.highlighted ? 2.5 : 2;
    ctx.strokeStyle = ring.highlighted ? '#fbbf24' : '#67e8f9';
    ctx.stroke();
  } else if (ring.part === 'palm') {
    ctx.fillStyle = ring.highlighted
      ? 'rgba(34, 211, 238, 0.16)'
      : 'rgba(148, 163, 184, 0.08)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = ring.highlighted ? '#22d3ee' : 'rgba(148, 163, 184, 0.55)';
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    ctx.fillStyle = ring.highlighted
      ? 'rgba(251, 191, 36, 0.35)'
      : ring.part === 'finger_primary'
        ? 'rgba(34, 211, 238, 0.25)'
        : 'rgba(192, 132, 252, 0.22)';
    ctx.fill();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = ring.highlighted
      ? '#fde047'
      : ring.part === 'finger_primary'
        ? '#a5f3fc'
        : '#e9d5ff';
    ctx.stroke();
  }

  if (ring.part === 'wrist' || ring.part === 'finger_primary') {
    ctx.font = '600 8px monospace';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(ring.label, cx + radius + 3, cy - 2);
  }
  ctx.restore();
}

export function ProjectorCameraHud({
  calibration,
  activeGesture,
  gesturesLocked,
  handFrame = null,
  onToggleLock,
  onChangeCalibration,
  onTriggerGestureTest
}: ProjectorCameraHudProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showFingerRings, setShowFingerRings] = useState(true);
  const [calibrating, setCalibrating] = useState(false);
  const [collapsed, setCollapsed] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraEnabled(false);
  };

  const startCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Kamera není dostupná. Použij dotyk/myš nebo gesta.');
      return;
    }
    try {
      const isMobile = window.innerWidth < 768;
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: isMobile || calibration.adaptiveFps ? 360 : 640 },
          height: { ideal: isMobile || calibration.adaptiveFps ? 270 : 480 }
        },
        audio: false
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraEnabled(true);
    } catch {
      setCameraError('Přístup ke kameře zamítnut.');
    }
  };

  useEffect(() => () => stopCamera(), []);

  // Vykreslení overlay kroužků (zápěstí, ruka/dlaň, prsty) nad náhledem kamery
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));

    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    if (!cameraEnabled && !handFrame?.detected) return;

    const effectiveFrame: HandFrameState =
      handFrame && handFrame.detected
        ? handFrame
        : {
            detected: true,
            wristAngleDeg: calibration.neutralWristAngleDeg,
            pinchDistance: 0.12,
            palmCenter: { x: 0.5, y: 0.52 },
            spread: 0.24,
            fingersExtended: 4
          };

    const overlay = buildHandOverlayData(effectiveFrame, activeGesture, {
      showFingers: showFingerRings
    });

    if (overlay.palmRing) {
      drawRing(ctx, overlay.palmRing, width, height, calibration.mirrorVideo);
    }

    if (overlay.wristRing) {
      drawRing(ctx, overlay.wristRing, width, height, calibration.mirrorVideo);
    }

    if (overlay.wristVector) {
      const mirror = calibration.mirrorVideo;
      const fromX = (mirror ? 1 - overlay.wristVector.from.x : overlay.wristVector.from.x) * width;
      const fromY = overlay.wristVector.from.y * height;
      const toX = (mirror ? 1 - overlay.wristVector.to.x : overlay.wristVector.to.x) * width;
      const toY = overlay.wristVector.to.y * height;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(fromX, fromY);
      ctx.lineTo(toX, toY);
      ctx.lineWidth = 2;
      ctx.strokeStyle =
        activeGesture === 'wrist_rotate' ? '#fbbf24' : 'rgba(103, 232, 249, 0.85)';
      ctx.stroke();
      ctx.restore();
    }

    for (const ring of overlay.fingerRings) {
      drawRing(ctx, ring, width, height, calibration.mirrorVideo);
    }
  }, [
    cameraEnabled,
    handFrame,
    activeGesture,
    calibration.mirrorVideo,
    calibration.neutralWristAngleDeg,
    showFingerRings
  ]);

  const handleCalibrateNeutral = () => {
    setCalibrating(true);
    window.setTimeout(() => {
      onChangeCalibration({ ...calibration, neutralWristAngleDeg: 0 });
      setCalibrating(false);
    }, 900);
  };

  if (collapsed) {
    return (
      <div className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-cyan-400/35 bg-[#090d16]/95 px-2.5 py-1.5 text-[11px] text-cyan-200 shadow-xl backdrop-blur-md">
        <span
          className={`h-2 w-2 rounded-full ${
            gesturesLocked ? 'bg-rose-400' : cameraEnabled ? 'bg-emerald-400' : 'bg-slate-500'
          }`}
        />
        <button type="button" onClick={() => setCollapsed(false)} className="font-semibold">
          HUD
        </button>
        <button
          type="button"
          onClick={onToggleLock}
          className="rounded p-0.5 hover:bg-white/10"
          title={gesturesLocked ? 'Odemknout gesta' : 'Zamknout gesta'}
        >
          {gesturesLocked ? (
            <Lock className="h-3.5 w-3.5 text-rose-300" />
          ) : (
            <Unlock className="h-3.5 w-3.5 text-emerald-300" />
          )}
        </button>
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="rounded p-0.5 hover:bg-white/10"
          title="Rozbalit HUD"
        >
          <ChevronUp className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div className="pointer-events-auto w-44 rounded-2xl border border-cyan-400/30 bg-[#090d16]/92 p-2 shadow-2xl backdrop-blur-md sm:w-56 md:w-64 md:p-2.5">
      <div className="mb-1.5 flex items-center justify-between gap-1">
        <div className="flex items-center gap-1.5 text-[10px] font-semibold text-cyan-200 sm:text-[11px]">
          <span
            className={`h-2 w-2 rounded-full ${
              gesturesLocked ? 'bg-rose-400' : cameraEnabled ? 'bg-emerald-400' : 'bg-slate-500'
            }`}
          />
          <span className="truncate">Hand HUD</span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleLock}
            className="rounded-lg border border-white/10 bg-white/5 p-1 text-slate-200 hover:bg-white/10"
            title={gesturesLocked ? 'Odemknout gesta' : 'Zamknout gesta'}
          >
            {gesturesLocked ? (
              <Lock className="h-3 w-3 text-rose-300" />
            ) : (
              <Unlock className="h-3 w-3 text-emerald-300" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            className="hidden rounded-lg border border-white/10 bg-white/5 p-1 text-slate-200 hover:bg-white/10 sm:inline-flex"
            title="Kalibrace"
          >
            <SlidersHorizontal className="h-3 w-3" />
          </button>

          <button
            type="button"
            onClick={cameraEnabled ? stopCamera : startCamera}
            className={`flex items-center gap-0.5 rounded-lg px-1.5 py-1 text-[10px] font-medium ${
              cameraEnabled
                ? 'bg-rose-500/20 text-rose-200'
                : 'bg-cyan-500/20 text-cyan-200'
            }`}
          >
            {cameraEnabled ? <CameraOff className="h-3 w-3" /> : <Camera className="h-3 w-3" />}
            <span>{cameraEnabled ? 'Vyp' : 'Zap'}</span>
          </button>

          <button
            type="button"
            onClick={() => setCollapsed(true)}
            className="rounded-lg border border-white/10 bg-white/5 p-1 text-slate-200 hover:bg-white/10"
            title="Sbalit HUD"
          >
            <ChevronDown className="h-3 w-3" />
          </button>
        </div>
      </div>

      <div className="relative h-20 overflow-hidden rounded-xl border border-white/10 bg-[#05070c] sm:h-28 md:h-32">
        <video
          ref={videoRef}
          playsInline
          muted
          className={`h-full w-full object-cover ${cameraEnabled ? 'opacity-90' : 'hidden'} ${
            calibration.mirrorVideo ? '-scale-x-100' : ''
          }`}
        />

        <canvas
          ref={canvasRef}
          className={`pointer-events-none absolute inset-0 h-full w-full ${
            cameraEnabled || handFrame?.detected ? 'block' : 'hidden'
          }`}
        />

        {!cameraEnabled && (
          <div className="flex h-full flex-col items-center justify-center px-1.5 text-center text-[9px] text-slate-400 sm:text-[10px]">
            <span>Kamera vypnuta</span>
            {cameraError && <span className="mt-0.5 text-amber-300">{cameraError}</span>}
          </div>
        )}

        <div className="pointer-events-none absolute inset-x-1.5 bottom-1 flex items-center justify-between rounded bg-black/70 px-1.5 py-0.5 font-mono text-[9px] text-cyan-200">
          <span className="truncate">{calibrating ? 'CALIB...' : activeGesture}</span>
          <span className="hidden sm:inline">DZ {calibration.deadzoneDeg}°</span>
        </div>
      </div>

      {showSettings && (
        <div className="mt-1.5 space-y-1.5 rounded-xl border border-white/10 bg-black/45 p-2 text-[10px] text-slate-300">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <button
              type="button"
              onClick={handleCalibrateNeutral}
              className="flex items-center gap-1 rounded bg-cyan-500/20 px-2 py-0.5 text-cyan-200"
            >
              <RotateCcw className="h-3 w-3" />
              Kalibrovat
            </button>
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={calibration.mirrorVideo}
                onChange={(e) =>
                  onChangeCalibration({ ...calibration, mirrorVideo: e.target.checked })
                }
              />
              Zrcadlo
            </label>
            <label className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={showFingerRings}
                onChange={(e) => setShowFingerRings(e.target.checked)}
              />
              Prsty
            </label>
          </div>
          <label className="block">
            Citlivost ({calibration.sensitivity.toFixed(1)}×)
            <input
              type="range"
              min={0.4}
              max={2}
              step={0.1}
              value={calibration.sensitivity}
              onChange={(e) =>
                onChangeCalibration({ ...calibration, sensitivity: Number(e.target.value) })
              }
              className="w-full accent-cyan-400"
            />
          </label>
        </div>
      )}

      <div className="mt-1.5 hidden flex-wrap gap-1 sm:flex">
        {(
          [
            ['wrist_rotate', 'Otočit'],
            ['two_hand_zoom', 'Zoom'],
            ['split_slash', 'Split'],
            ['swipe_undo', 'Undo']
          ] as Array<[HandGestureId, string]>
        ).map(([gesture, label]) => (
          <button
            key={gesture}
            type="button"
            disabled={gesturesLocked}
            onClick={() => onTriggerGestureTest(gesture)}
            className="rounded border border-white/10 bg-white/5 px-1.5 py-0.5 text-[9px] text-slate-300 hover:bg-white/10 disabled:opacity-40"
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
