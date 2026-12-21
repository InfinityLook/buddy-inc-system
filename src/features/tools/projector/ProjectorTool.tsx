import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Columns2,
  Download,
  GitFork,
  Grid2x2,
  ImagePlus,
  Layers,
  Pencil,
  Presentation,
  Redo2,
  RotateCw,
  Scissors,
  Shapes,
  Square,
  StickyNote,
  Trash2,
  Undo2,
  Upload,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { SpotlightCard } from '../../../design-system/surfaces/SpotlightCard';
import { ProjectorCameraHud } from './ProjectorCameraHud';
import { evaluateHandGesture, HandFrameState } from './handGestures';
import { loadProjectorScene, saveProjectorScene } from './projectorStorage';
import {
  HandGestureId,
  ProjectorItem,
  ProjectorPage,
  ProjectorSceneV1,
  SplitMode,
  ViewportSplit
} from './projectorTypes';

const PAGE_TABS: Array<{ id: ProjectorPage; label: string; shortLabel: string; hint: string }> = [
  { id: 'canvas', label: '1. Plátno & návrh', shortLabel: '1. Plátno', hint: 'Kresba od 0, obrázky, vrstvy' },
  { id: 'diagrams', label: '2. Schémata & split', shortLabel: '2. Schémata', hint: 'Uzly, vazby, varianty A/B' },
  { id: 'stage', label: '3. Projekce', shortLabel: '3. Projekce', hint: 'Čistá scéna pro prezentaci' }
];

function touchDistance(t1: React.Touch, t2: React.Touch): number {
  return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
}

function touchAngleDeg(t1: React.Touch, t2: React.Touch): number {
  return (Math.atan2(t2.clientY - t1.clientY, t2.clientX - t1.clientX) * 180) / Math.PI;
}

export function ProjectorTool() {
  const [scene, setScene] = useState<ProjectorSceneV1>(() => loadProjectorScene());
  const [history, setHistory] = useState<ProjectorSceneV1[]>([]);
  const [future, setFuture] = useState<ProjectorSceneV1[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>('hero-note');
  const [drawMode, setDrawMode] = useState(false);
  const [gesturesLocked, setGesturesLocked] = useState(false);
  const [activeGesture, setActiveGesture] = useState<HandGestureId>('idle');
  const [brushColor, setBrushColor] = useState('#22d3ee');

  const sceneRef = useRef<ProjectorSceneV1>(scene);
  sceneRef.current = scene;

  const prevHandFrameRef = useRef<HandFrameState | null>(null);
  const gestureSnapshotRef = useRef<ProjectorSceneV1 | null>(null);

  const dragRef = useRef<{
    itemId: string | null;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    panning: boolean;
  }>({ itemId: null, startX: 0, startY: 0, origX: 0, origY: 0, panning: false });

  const pinchRef = useRef<{
    active: boolean;
    startDist: number;
    startAngle: number;
    origScale: number;
    origRot: number;
  }>({ active: false, startDist: 0, startAngle: 0, origScale: 1, origRot: 0 });

  useEffect(() => {
    saveProjectorScene(scene);
  }, [scene]);

  const commitScene = useCallback((updater: (prev: ProjectorSceneV1) => ProjectorSceneV1) => {
    setScene((prev) => {
      const next = updater(prev);
      setHistory((h) => [...h.slice(-29), prev]);
      setFuture([]);
      return next;
    });
  }, []);

  const handleUndo = () => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const previous = h[h.length - 1];
      setFuture((f) => [scene, ...f.slice(0, 29)]);
      setScene(previous);
      return h.slice(0, -1);
    });
  };

  const handleRedo = () => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0];
      setHistory((h) => [...h.slice(-29), scene]);
      setScene(next);
      return f.slice(1);
    });
  };

  const pageItems = useMemo(
    () => scene.items.filter((i) => i.page === scene.activePage),
    [scene.items, scene.activePage]
  );

  const selectedItem = useMemo(
    () => scene.items.find((i) => i.id === selectedId) ?? null,
    [scene.items, selectedId]
  );

  const view = scene.cameraView[scene.activePage];

  const updateView = (patch: Partial<typeof view>) => {
    setScene((prev) => ({
      ...prev,
      cameraView: {
        ...prev.cameraView,
        [prev.activePage]: {
          ...prev.cameraView[prev.activePage],
          ...patch
        }
      }
    }));
  };

  const addItem = (partial: Omit<ProjectorItem, 'id' | 'page' | 'zIndex' | 'splitMode'>) => {
    const id = `prj-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const maxZ = scene.items.reduce((acc, item) => Math.max(acc, item.zIndex), 0);
    const created: ProjectorItem = {
      ...partial,
      id,
      page: scene.activePage,
      zIndex: maxZ + 1,
      splitMode: 'none'
    };
    commitScene((prev) => ({ ...prev, items: [...prev.items, created] }));
    setSelectedId(id);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      addItem({
        kind: 'image',
        title: file.name,
        x: -120,
        y: -90,
        width: 240,
        height: 170,
        rotationDeg: 0,
        scale: 1,
        opacity: 1,
        color: '#0f172a',
        strokeColor: '#38bdf8',
        imageDataUrl: reader.result
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSplitSelected = (mode: SplitMode) => {
    if (!selectedItem) return;
    commitScene((prev) => ({
      ...prev,
      items: prev.items.map((it) => (it.id === selectedItem.id ? { ...it, splitMode: mode } : it))
    }));
  };

  const handleGestureCommand = (gesture: HandGestureId) => {
    if (gesturesLocked) return;
    setActiveGesture(gesture);
    if (gesture === 'wrist_rotate') {
      if (selectedItem) {
        commitScene((prev) => ({
          ...prev,
          items: prev.items.map((it) =>
            it.id === selectedItem.id ? { ...it, rotationDeg: (it.rotationDeg + 15) % 360 } : it
          )
        }));
      } else {
        updateView({ rotationDeg: (view.rotationDeg + 10) % 360 });
      }
    } else if (gesture === 'two_hand_zoom') {
      updateView({ scale: Math.min(2.4, Number((view.scale + 0.15).toFixed(2))) });
    } else if (gesture === 'split_slash') {
      handleSplitSelected(selectedItem?.splitMode === 'grid-2x2' ? 'fork-ab' : 'grid-2x2');
    } else if (gesture === 'swipe_undo') {
      handleUndo();
    }
  };

  const flushGestureHistoryIfChanged = useCallback(() => {
    const snapshot = gestureSnapshotRef.current;
    gestureSnapshotRef.current = null;
    if (!snapshot) return;

    const current = sceneRef.current;
    if (JSON.stringify(snapshot) !== JSON.stringify(current)) {
      setHistory((h) => [...h.slice(-29), snapshot]);
      setFuture([]);
    }
  }, []);

  const handleHandFrame = useCallback(
    (frame: HandFrameState | null) => {
      const currentScene = sceneRef.current;

      if (!frame || !frame.detected) {
        prevHandFrameRef.current = null;
        flushGestureHistoryIfChanged();
        setActiveGesture('idle');
        return;
      }

      const cmd = evaluateHandGesture(
        prevHandFrameRef.current,
        frame,
        currentScene.calibration,
        gesturesLocked
      );
      prevHandFrameRef.current = frame;

      if (gesturesLocked || cmd.gesture === 'idle' || cmd.gesture === 'fist_lock') {
        flushGestureHistoryIfChanged();
        setActiveGesture(cmd.gesture);
        return;
      }

      if (!gestureSnapshotRef.current) {
        gestureSnapshotRef.current = currentScene;
      }

      setActiveGesture(cmd.gesture);

      if (cmd.gesture === 'open_palm_pan' || cmd.gesture === 'pinch_drag') {
        setScene((prev) => {
          const activePage = prev.activePage;
          const activeView = prev.cameraView[activePage];
          const safeScale = Math.max(0.4, activeView.scale);

          if (selectedId) {
            return {
              ...prev,
              items: prev.items.map((it) =>
                it.id === selectedId
                  ? {
                      ...it,
                      x: it.x + cmd.deltaPanX / safeScale,
                      y: it.y + cmd.deltaPanY / safeScale,
                      scale: Math.min(
                        2.4,
                        Math.max(0.4, Number((it.scale * cmd.deltaScale).toFixed(2)))
                      )
                    }
                  : it
              )
            };
          }

          return {
            ...prev,
            cameraView: {
              ...prev.cameraView,
              [activePage]: {
                ...activeView,
                panX: activeView.panX + cmd.deltaPanX,
                panY: activeView.panY + cmd.deltaPanY,
                scale: Math.min(
                  2.4,
                  Math.max(0.4, Number((activeView.scale * cmd.deltaScale).toFixed(2)))
                )
              }
            }
          };
        });
      } else if (cmd.gesture === 'wrist_rotate') {
        setScene((prev) => {
          const activePage = prev.activePage;
          const activeView = prev.cameraView[activePage];

          if (selectedId) {
            return {
              ...prev,
              items: prev.items.map((it) =>
                it.id === selectedId
                  ? { ...it, rotationDeg: (it.rotationDeg + cmd.deltaRotationDeg) % 360 }
                  : it
              )
            };
          }

          return {
            ...prev,
            cameraView: {
              ...prev.cameraView,
              [activePage]: {
                ...activeView,
                rotationDeg: (activeView.rotationDeg + cmd.deltaRotationDeg) % 360
              }
            }
          };
        });
      }
    },
    [flushGestureHistoryIfChanged, gesturesLocked, selectedId]
  );

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(scene, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `digital-projector-${scene.activePage}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as ProjectorSceneV1;
      if (parsed?.version === 1 && Array.isArray(parsed.items)) {
        commitScene(() => parsed);
      }
    } finally {
      e.target.value = '';
    }
  };

  const splitOptions: Array<[ViewportSplit, string]> = [
    ['single', '1×'],
    ['dual', '2×'],
    ['quad', '4×']
  ];

  return (
    <div className="space-y-2.5 sm:space-y-3">
      {/* Hlavní lišta */}
      <SpotlightCard className="flex flex-wrap items-center justify-between gap-2 p-2.5 sm:p-3">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300 sm:h-9 sm:w-9">
            <Presentation className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-white">Digital Projektor</div>
            <div className="hidden text-[11px] text-slate-400 sm:block">
              Virtuální studio od 0 · mobil, tablet i PC
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={history.length === 0}
            className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-200 hover:bg-white/10 disabled:opacity-35"
            title="Undo"
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={future.length === 0}
            className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-200 hover:bg-white/10 disabled:opacity-35"
            title="Redo"
          >
            <Redo2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => updateView({ scale: Math.max(0.4, Number((view.scale - 0.15).toFixed(2))) })}
            className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-200 hover:bg-white/10"
            title="Oddálit"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="font-mono text-[11px] text-cyan-200">{Math.round(view.scale * 100)}%</span>
          <button
            type="button"
            onClick={() => updateView({ scale: Math.min(2.4, Number((view.scale + 0.15).toFixed(2))) })}
            className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-200 hover:bg-white/10"
            title="Přiblížit"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => updateView({ rotationDeg: (view.rotationDeg + 15) % 360 })}
            className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-200 hover:bg-white/10"
            title="Otočit"
          >
            <RotateCw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => updateView({ panX: 0, panY: 0, scale: 1, rotationDeg: 0 })}
            className="rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-[11px] text-slate-200 hover:bg-white/10"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="flex items-center gap-1 rounded-lg border border-cyan-400/30 bg-cyan-500/15 px-2 py-1.5 text-[11px] text-cyan-200"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">JSON</span>
          </button>
          <label className="flex cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-1.5 text-[11px] text-slate-200">
            <Upload className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Import</span>
            <input type="file" accept="application/json,.json" onChange={handleImportJson} className="hidden" />
          </label>
        </div>
      </SpotlightCard>

      {/* Druhá lišta: 3 podstránky + rozdělení viewportu */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex w-full gap-1.5 overflow-x-auto pb-0.5 sm:w-auto">
          {PAGE_TABS.map((tab) => {
            const active = scene.activePage === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setScene((prev) => ({ ...prev, activePage: tab.id }))}
                className={`shrink-0 rounded-xl border px-3 py-1.5 text-left transition sm:px-3.5 sm:py-2 ${
                  active
                    ? 'border-cyan-400/60 bg-cyan-500/20 text-white'
                    : 'border-white/10 bg-[#111520] text-slate-400 hover:text-slate-200'
                }`}
              >
                <div className="text-xs font-semibold">
                  <span className="sm:hidden">{tab.shortLabel}</span>
                  <span className="hidden sm:inline">{tab.label}</span>
                </div>
                <div className="hidden text-[10px] opacity-75 md:block">{tab.hint}</div>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-[#111520] p-1 text-xs">
          {splitOptions.map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setScene((prev) => ({ ...prev, viewportSplit: mode }))}
              className={`rounded-lg px-2.5 py-1 ${
                scene.viewportSplit === mode
                  ? 'bg-cyan-500/25 text-cyan-200'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Nástrojová lišta tvorby od 0 */}
      {scene.activePage !== 'stage' && (
        <SpotlightCard className="flex items-center justify-between gap-2 overflow-x-auto p-2 sm:p-2.5">
          <div className="flex shrink-0 items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() =>
                addItem({
                  kind: 'note',
                  title: 'Nový návrh',
                  x: -110,
                  y: -70,
                  width: 210,
                  height: 135,
                  rotationDeg: 0,
                  scale: 1,
                  opacity: 1,
                  color: '#111c33',
                  strokeColor: '#22d3ee',
                  text: 'Přesuň, otoč nebo rozděl.'
                })
              }
              className="flex items-center gap-1 rounded-lg bg-white/5 px-2.5 py-1.5 text-slate-200 hover:bg-white/10"
            >
              <StickyNote className="h-3.5 w-3.5 text-cyan-300" />
              Karta
            </button>
            <button
              type="button"
              onClick={() =>
                addItem({
                  kind: 'shape',
                  title: 'Blok',
                  x: -80,
                  y: -60,
                  width: 165,
                  height: 115,
                  rotationDeg: 0,
                  scale: 1,
                  opacity: 1,
                  color: '#1e1b4b',
                  strokeColor: '#818cf8'
                })
              }
              className="flex items-center gap-1 rounded-lg bg-white/5 px-2.5 py-1.5 text-slate-200 hover:bg-white/10"
            >
              <Square className="h-3.5 w-3.5 text-indigo-300" />
              Tvar
            </button>
            <button
              type="button"
              onClick={() =>
                addItem({
                  kind: 'model',
                  title: '3D / ISO Model',
                  x: -95,
                  y: -75,
                  width: 185,
                  height: 145,
                  rotationDeg: 12,
                  scale: 1,
                  opacity: 1,
                  color: '#083344',
                  strokeColor: '#22d3ee',
                  text: 'Slot pro GLB/GLTF'
                })
              }
              className="flex items-center gap-1 rounded-lg bg-white/5 px-2.5 py-1.5 text-slate-200 hover:bg-white/10"
            >
              <Box className="h-3.5 w-3.5 text-emerald-300" />
              Model
            </button>
            <button
              type="button"
              onClick={() =>
                addItem({
                  kind: 'icon',
                  title: 'Ikona',
                  x: -60,
                  y: -60,
                  width: 115,
                  height: 115,
                  rotationDeg: 0,
                  scale: 1,
                  opacity: 1,
                  color: '#172554',
                  strokeColor: '#60a5fa'
                })
              }
              className="flex items-center gap-1 rounded-lg bg-white/5 px-2.5 py-1.5 text-slate-200 hover:bg-white/10"
            >
              <Shapes className="h-3.5 w-3.5 text-sky-300" />
              Ikona
            </button>
            <label className="flex cursor-pointer items-center gap-1 rounded-lg bg-white/5 px-2.5 py-1.5 text-slate-200 hover:bg-white/10">
              <ImagePlus className="h-3.5 w-3.5 text-amber-300" />
              Obrázek
              <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
            </label>
            <button
              type="button"
              onClick={() => setDrawMode((d) => !d)}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 ${
                drawMode ? 'bg-fuchsia-500/25 text-fuchsia-200' : 'bg-white/5 text-slate-200 hover:bg-white/10'
              }`}
            >
              <Pencil className="h-3.5 w-3.5" />
              Kresba
            </button>
            <input
              type="color"
              value={brushColor}
              onChange={(e) => setBrushColor(e.target.value)}
              className="h-7 w-7 shrink-0 cursor-pointer rounded border border-white/10 bg-transparent"
            />
          </div>

          <div className="flex shrink-0 items-center gap-1 text-xs">
            <button
              type="button"
              disabled={!selectedItem}
              onClick={() => handleSplitSelected('split-v')}
              className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-200 disabled:opacity-35"
              title="Rozdělit 1:1"
            >
              <Columns2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={!selectedItem}
              onClick={() => handleSplitSelected('grid-2x2')}
              className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-200 disabled:opacity-35"
              title="Mřížka 2×2"
            >
              <Grid2x2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={!selectedItem}
              onClick={() => handleSplitSelected('fork-ab')}
              className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-200 disabled:opacity-35"
              title="Fork A/B"
            >
              <GitFork className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={!selectedItem}
              onClick={() => handleSplitSelected('none')}
              className="rounded-lg border border-white/10 bg-white/5 p-1.5 text-slate-200 disabled:opacity-35"
              title="Zrušit rozdělení"
            >
              <Scissors className="h-3.5 w-3.5" />
            </button>
            {selectedItem && (
              <button
                type="button"
                onClick={() => {
                  commitScene((prev) => ({
                    ...prev,
                    items: prev.items.filter((i) => i.id !== selectedItem.id)
                  }));
                  setSelectedId(null);
                }}
                className="rounded-lg bg-rose-500/20 p-1.5 text-rose-200"
                title="Smazat"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </SpotlightCard>
      )}

      {/* Hlavní projekční plocha */}
      <div
        className="relative h-[62vh] min-h-[380px] w-full overflow-hidden rounded-2xl border border-cyan-400/25 bg-[#060911] md:h-[580px]"
        style={{ touchAction: 'none' }}
        onPointerDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (drawMode) {
            addItem({
              kind: 'stroke',
              title: 'Tah štětcem',
              x: -90,
              y: -40,
              width: 180,
              height: 80,
              rotationDeg: 0,
              scale: 1,
              opacity: 1,
              color: 'transparent',
              strokeColor: brushColor,
              points: [
                { x: 0, y: 40 },
                { x: 90, y: 10 },
                { x: 180, y: 60 }
              ]
            });
            return;
          }
          dragRef.current = {
            itemId: null,
            startX: e.clientX,
            startY: e.clientY,
            origX: view.panX,
            origY: view.panY,
            panning: true
          };
          setSelectedId(null);
        }}
        onPointerMove={(e) => {
          if (pinchRef.current.active) return;
          const st = dragRef.current;
          if (st.panning) {
            updateView({
              panX: st.origX + (e.clientX - st.startX),
              panY: st.origY + (e.clientY - st.startY)
            });
            return;
          }
          if (st.itemId) {
            const dx = (e.clientX - st.startX) / view.scale;
            const dy = (e.clientY - st.startY) / view.scale;
            setScene((prev) => ({
              ...prev,
              items: prev.items.map((it) =>
                it.id === st.itemId ? { ...it, x: st.origX + dx, y: st.origY + dy } : it
              )
            }));
          }
        }}
        onPointerUp={() => {
          dragRef.current.panning = false;
          dragRef.current.itemId = null;
        }}
        onTouchStart={(e) => {
          if (e.touches.length === 2) {
            const [t1, t2] = [e.touches[0], e.touches[1]];
            pinchRef.current = {
              active: true,
              startDist: Math.max(10, touchDistance(t1, t2)),
              startAngle: touchAngleDeg(t1, t2),
              origScale: view.scale,
              origRot: view.rotationDeg
            };
          }
        }}
        onTouchMove={(e) => {
          if (e.touches.length === 2 && pinchRef.current.active) {
            const [t1, t2] = [e.touches[0], e.touches[1]];
            const dist = Math.max(10, touchDistance(t1, t2));
            const angle = touchAngleDeg(t1, t2);
            const nextScale = Math.min(
              2.4,
              Math.max(0.4, pinchRef.current.origScale * (dist / pinchRef.current.startDist))
            );
            const nextRot = (pinchRef.current.origRot + (angle - pinchRef.current.startAngle)) % 360;
            updateView({ scale: Number(nextScale.toFixed(2)), rotationDeg: Math.round(nextRot) });
          }
        }}
        onTouchEnd={() => {
          pinchRef.current.active = false;
        }}
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, rgba(34,211,238,0.45) 1px, transparent 0)',
            backgroundSize: '28px 28px'
          }}
        />

        {scene.viewportSplit !== 'single' && (
          <div
            className={`pointer-events-none absolute inset-0 grid ${
              scene.viewportSplit === 'quad' ? 'grid-cols-2 grid-rows-2' : 'grid-cols-2'
            }`}
          >
            {Array.from({ length: scene.viewportSplit === 'quad' ? 4 : 2 }).map((_, idx) => (
              <div
                key={idx}
                className="border border-cyan-400/20 p-2 font-mono text-[10px] text-cyan-300/60"
              >
                ZONE 0{idx + 1}
              </div>
            ))}
          </div>
        )}

        <div
          className="absolute left-1/2 top-1/2"
          style={{
            transform: `translate(${view.panX}px, ${view.panY}px) scale(${view.scale}) rotate(${view.rotationDeg}deg)`
          }}
        >
          {pageItems.map((item) => {
            const isSelected = item.id === selectedId;
            return (
              <div
                key={item.id}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setSelectedId(item.id);
                  dragRef.current = {
                    itemId: item.id,
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: item.x,
                    origY: item.y,
                    panning: false
                  };
                }}
                style={{
                  left: item.x,
                  top: item.y,
                  width: item.width,
                  height: item.height,
                  zIndex: item.zIndex,
                  backgroundColor: item.color,
                  borderColor: isSelected ? '#67e8f9' : item.strokeColor ?? '#334155',
                  transform: `rotate(${item.rotationDeg}deg) scale(${item.scale})`
                }}
                className={`absolute cursor-grab rounded-2xl border-2 p-3 text-white shadow-xl ${
                  isSelected ? 'ring-2 ring-cyan-400/50' : ''
                }`}
              >
                {item.imageDataUrl ? (
                  <img
                    src={item.imageDataUrl}
                    alt={item.title}
                    className="h-full w-full rounded-xl object-cover"
                  />
                ) : item.kind === 'stroke' && item.points ? (
                  <svg viewBox="0 0 180 80" className="h-full w-full">
                    <polyline
                      fill="none"
                      stroke={item.strokeColor ?? '#22d3ee'}
                      strokeWidth="4"
                      strokeLinecap="round"
                      points={item.points.map((p) => `${p.x},${p.y}`).join(' ')}
                    />
                  </svg>
                ) : (
                  <div className="flex h-full flex-col justify-between">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-cyan-200">
                      <span>{item.title}</span>
                      <Layers className="h-3.5 w-3.5 opacity-70" />
                    </div>
                    {item.text && <p className="text-[11px] text-slate-200/90">{item.text}</p>}
                    <div className="font-mono text-[10px] text-slate-400">
                      {item.kind} · {Math.round(item.rotationDeg)}° · {item.splitMode}
                    </div>
                  </div>
                )}

                {item.splitMode === 'split-v' && (
                  <div className="pointer-events-none absolute inset-y-0 left-1/2 w-0.5 border-l border-dashed border-amber-300" />
                )}
                {item.splitMode === 'grid-2x2' && (
                  <div className="pointer-events-none absolute inset-0 grid grid-cols-2 grid-rows-2">
                    <div className="border border-dashed border-amber-300/70" />
                    <div className="border border-dashed border-amber-300/70" />
                    <div className="border border-dashed border-amber-300/70" />
                    <div className="border border-dashed border-amber-300/70" />
                  </div>
                )}
                {item.splitMode === 'fork-ab' && (
                  <div className="pointer-events-none absolute -right-2 top-2 flex flex-col gap-1">
                    <span className="rounded bg-cyan-500/80 px-1 text-[9px] font-bold text-slate-950">
                      A
                    </span>
                    <span className="rounded bg-fuchsia-500/80 px-1 text-[9px] font-bold text-white">
                      B
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Levý dolní roh: sbalitelný Hand HUD */}
        <div className="absolute bottom-2.5 left-2.5 z-20 sm:bottom-3 sm:left-3">
          <ProjectorCameraHud
            calibration={scene.calibration}
            activeGesture={activeGesture}
            gesturesLocked={gesturesLocked}
            onHandFrame={handleHandFrame}
            onToggleLock={() => setGesturesLocked((l) => !l)}
            onChangeCalibration={(next) => setScene((prev) => ({ ...prev, calibration: next }))}
            onTriggerGestureTest={handleGestureCommand}
          />
        </div>
      </div>
    </div>
  );
}
