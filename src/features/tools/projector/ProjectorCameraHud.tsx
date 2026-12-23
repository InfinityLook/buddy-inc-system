import { useEffect, useRef, useState } from 'react';
import type { HandLandmarker } from '@mediapipe/tasks-vision';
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
import type { HandFrameState, HandLandmark2D } from './handGestures';
import { createProjectorHandLandmarker, landmarksToHandFrame } from './handTracker';
import { HandCalibration, HandGestureId } from './projectorTypes';

interface ProjectorCameraHudProps {
  calibration: HandCalibration;
  activeGesture: HandGestureId;
  gesturesLocked: boolean;
  onHandFrame?: (frame: HandFrameState | null) => void;
  onToggleLock: () => void;
  onChangeCalibration: (next: HandCalibration) => void;
  onTriggerGestureTest: (gesture: HandGestureId) => void;
}

// MediaPipe spoje pro vykreslení kostry ruky (indexy 0-20)
const HAND_CONNECTIONS: Array<[number, number]> = [
  // Palec
  [0, 1], [1, 2], [2, 3], [3, 4],
  // Ukazováček
  [0, 5], [5, 6], [6, 7], [7, 8],
  // Prostředníček
  [9, 10], [10, 11], [11, 12],
  // Prsteníček
  [13, 14], [14, 15], [15, 16],
  // Malíček
  [0, 17], [17, 18], [18, 19], [19, 20],
  // Základní klouby dlaně
  [5, 9], [9, 13], [13, 17]
];

const FINGER_LABELS: Array<{ index: number; label: string }> = [
  { index: 4, label: 'T' },
  { index: 8, label: 'I' },
  { index: 12, label: 'M' },
  { index: 16, label: 'R' },
  { index: 20, label: 'P' }

];

export function ProjectorCameraHud({
  calibration,
  activeGesture,
  gesturesLocked,
  onHandFrame,
  onToggleLock,
  onChangeCalibration,
  onTriggerGestureTest
}: ProjectorCameraHudProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<HandLandmarker | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastVideoTimeRef = useRef<number>(-1);

  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showFingersOverlay, setShowFingersOverlay] = useState(true);
  const [calibrating, setCalibrating] = useState(false);
  const [collapsed, setCollapsed] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const [currentFrame, setCurrentFrame] = useState<HandFrameState | null>(null);

  const onHandFrameRef = useRef(onHandFrame);
  onHandFrameRef.current = onHandFrame;

  const stopCamera = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    lastVideoTimeRef.current = -1;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraEnabled(false);
    setCurrentFrame(null);
    onHandFrameRef.current?.(null);

    // Vyčistit plátno
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx && canvas) ctx.clearRect(0, 0, canvas.width, canvas.height);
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

  useEffect(() => {
    if (!cameraEnabled) return;

    let cancelled = false;

    const runLoop = async () => {
      try {
        if (!landmarkerRef.current) {
          landmarkerRef.current = await createProjectorHandLandmarker();
        }
      } catch {
        if (!cancelled) setCameraError('Model detekce ruky selhal.');
        return;
      }

      const tick = () => {
        if (cancelled) return;
        const video = videoRef.current;
        const landmarker = landmarkerRef.current;

        if (video && landmarker && video.readyState >= 2) {
          const nowMs = performance.now();
          if (video.currentTime !== lastVideoTimeRef.current) {
            lastVideoTimeRef.current = video.currentTime;
            const result = landmarker.detectForVideo(video, nowMs);
            const firstHand = result.landmarks?.[0];

            if (firstHand && firstHand.length >= 21) {
              const frame = landmarksToHandFrame(firstHand);
              setCurrentFrame(frame);
              onHandFrameRef.current?.(frame);
            } else {
              setCurrentFrame(null);
              onHandFrameRef.current?.(null);
            }
          }
        }

        rafRef.current = requestAnimationFrame(tick);
      };

      rafRef.current = requestAnimationFrame(tick);
    };

    void runLoop();

    return () => {
      cancelled = true;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [cameraEnabled]);

  // Vykreslování Sci-Fi HUD overlay na <canvas>
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));

    if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
      canvas.width = w * dpr;
      canvas.height = h * dpr;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    if (!cameraEnabled || !currentFrame?.detected || !currentFrame.landmarks) return;

    const landmarks = currentFrame.landmarks;
    const mirror = calibration.mirrorVideo;

    const mapX = (pt: HandLandmark2D) => (mirror ? 1 - pt.x : pt.x) * w;
    const mapY = (pt: HandLandmark2D) => pt.y * h;

    // 1. Vykreslení spojnic (kostra ruky)
    ctx.save();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = gesturesLocked
      ? 'rgba(244, 63, 94, 0.35)' // tluměná růžovočervená při zámku
      : activeGesture !== 'idle'
        ? 'rgba(34, 211, 238, 0.75)' // jasná cyan při gestu
        : 'rgba(56, 189, 248, 0.45)'; // klidná nebeská modř

    for (const [fromIdx, toIdx] of HAND_CONNECTIONS) {
      const p1 = landmarks[fromIdx];
      const p2 = landmarks[toIdx];
      ctx.beginPath();
      ctx.moveTo(mapX(p1), mapY(p1));
      ctx.lineTo(mapX(p2), mapY(p2));
      ctx.stroke();
    }
    ctx.restore();

    // 2. Aura dlaně (kurzor)
    const palm = currentFrame.palmCenter;
    const px = mapX(palm);
    const py = mapY(palm);
    const auraRadius = Math.max(14, currentFrame.spread * 55);

    ctx.save();
    const gradient = ctx.createRadialGradient(px, py, 2, px, py, auraRadius);
    if (gesturesLocked) {
      gradient.addColorStop(0, 'rgba(244, 63, 94, 0.5)');
      gradient.addColorStop(1, 'rgba(244, 63, 94, 0)');
    } else if (activeGesture === 'open_palm_pan') {
      gradient.addColorStop(0, 'rgba(34, 211, 238, 0.6)');
      gradient.addColorStop(0.5, 'rgba(34, 211, 238, 0.25)');
      gradient.addColorStop(1, 'rgba(34, 211, 238, 0)');
    } else {
      gradient.addColorStop(0, 'rgba(56, 189, 248, 0.25)');
      gradient.addColorStop(1, 'rgba(56, 189, 248, 0)');
    }
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(px, py, auraRadius, 0, Math.PI * 2);
    ctx.fill();

    // Zaměřovací kroužek dlaně
    ctx.beginPath();
    ctx.arc(px, py, 5, 0, Math.PI * 2);
    ctx.fillStyle = gesturesLocked ? '#fb7185' : '#22d3ee';
    ctx.fill();
    ctx.restore();

    // 3. Kroužek zápěstí + vektor rotace
    const wrist = landmarks[0];
    const wx = mapX(wrist);
    const wy = mapY(wrist);

    ctx.save();
    ctx.beginPath();
    ctx.arc(wx, wy, 12, 0, Math.PI * 2);
    ctx.lineWidth = activeGesture === 'wrist_rotate' ? 2 : 1;
    ctx.strokeStyle = activeGesture === 'wrist_rotate' ? '#fbbf24' : 'rgba(34, 211, 238, 0.6)';
    ctx.stroke();

    // Vektor orientace zápěstí
    const angleRad = ((currentFrame.wristAngleDeg - 90) * Math.PI) / 180;
    const vx = wx + Math.cos(angleRad) * 16 * (mirror ? -1 : 1);
    const vy = wy + Math.sin(angleRad) * 16;
    ctx.beginPath();
    ctx.moveTo(wx, wy);
    ctx.lineTo(vx, vy);
    ctx.strokeStyle = activeGesture === 'wrist_rotate' ? '#fde047' : '#67e8f9';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // 4. Špičky prstů (T, I, M, R, P)
    if (showFingersOverlay) {
      ctx.save();
      for (const { index, label } of FINGER_LABELS) {
        const pt = landmarks[index];
        const fx = mapX(pt);
        const fy = mapY(pt);
        const isPrimary = label === 'T' || label === 'I';
        const isPinching = isPrimary && activeGesture === 'pinch_drag';

        ctx.beginPath();
        ctx.arc(fx, fy, isPinching ? 4.5 : 3, 0, Math.PI * 2);
        ctx.fillStyle = isPinching ? '#fbbf24' : isPrimary ? '#22d3ee' : '#94a3b8';
        ctx.fill();

        ctx.font = 'bold 7.5px monospace';
        ctx.fillStyle = isPinching ? '#fde047' : '#f8fafc';
        ctx.fillText(label, fx + 5, fy - 1);
      }

      // Spojnice při gestu pinch (palec + ukazováček)
      if (activeGesture === 'pinch_drag') {
        const t = landmarks[4];
        const i = landmarks[8];
        ctx.beginPath();
        ctx.moveTo(mapX(t), mapY(t));
        ctx.lineTo(mapX(i), mapY(i));
        ctx.strokeStyle = '#fde047';
        ctx.lineWidth = 1.75;
        ctx.stroke();
      }
      ctx.restore();
    }
  }, [cameraEnabled, currentFrame, activeGesture, gesturesLocked, calibration.mirrorVideo, showFingersOverlay]);

  useEffect(
    () => () => {
      stopCamera();
      landmarkerRef.current?.close();
      landmarkerRef.current = null;
    },
    []
  );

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
          className="pointer-events-none absolute inset-0 h-full w-full"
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
          <div className="flex items-center justify-between gap-1">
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
                checked={showFingersOverlay}
                onChange={(e) => setShowFingersOverlay(e.target.checked)}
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
