import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, FolderKanban, Lock, MonitorPlay, Wrench } from 'lucide-react';
import { canAccessAdminPanel } from '../../config/ranks';
import { useAuth } from '../../core/auth/AuthContext';
import { RankBadge } from '../../design-system/components/RankBadge';
import { SpotlightCard } from '../../design-system/surfaces/SpotlightCard';
import { ToolsPage } from '../tools/ToolsPage';
import { getAccessibleOfficeTiles, OFFICE_TILES_4X2 } from './officeConfig';

type OfficeFocus = 'screen' | 'projects' | 'tools';

interface OfficeUserState {
  screenTitle: string;
  screenNote: string;
  selectedTileId: string;
  lastFocus: OfficeFocus;
}

const DEFAULT_STATE: OfficeUserState = {
  screenTitle: 'Pracovní obrazovka',
  screenNote: 'Připravený interaktivní slot – sem později doplníme tvůj živý modul.',
  selectedTileId: 'tasks',
  lastFocus: 'screen'
};

function storageKeyForUser(userId: string): string {
  return `buddy_office_state_v1_${userId}`;
}

function loadUserOfficeState(userId: string): OfficeUserState {
  try {
    const raw = localStorage.getItem(storageKeyForUser(userId));
    if (!raw) return DEFAULT_STATE;
    return { ...DEFAULT_STATE, ...(JSON.parse(raw) as Partial<OfficeUserState>) };
  } catch {
    return DEFAULT_STATE;
  }
}

export function OfficePage() {
  const { user, ranks } = useAuth();
  const [state, setState] = useState<OfficeUserState>(() => loadUserOfficeState(user.id));

  useEffect(() => {
    setState(loadUserOfficeState(user.id));
  }, [user.id]);

  useEffect(() => {
    try {
      localStorage.setItem(storageKeyForUser(user.id), JSON.stringify(state));
    } catch {
      // ignore storage errors
    }
  }, [user.id, state]);

  const closeToolsPage = () => {
    setState((prev) => ({
      ...prev,
      lastFocus: 'screen',
      screenTitle: 'Pracovní obrazovka'
    }));
  };

  useEffect(() => {
    if (state.lastFocus !== 'tools') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeToolsPage();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state.lastFocus]);

  const currentRank = ranks.find((r) => r.id === user.rankId) ?? ranks[0];
  const accent = currentRank?.accentColor ?? '#4F46E5';
  const isAdmin = canAccessAdminPanel(user.rankId);

  const accessibleTiles = useMemo(() => getAccessibleOfficeTiles(user.rankId), [user.rankId]);
  const accessibleIds = useMemo(() => new Set(accessibleTiles.map((t) => t.id)), [accessibleTiles]);

  const selectedTile =
    OFFICE_TILES_4X2.find((t) => t.id === state.selectedTileId) ?? accessibleTiles[0];

  const handleSelectSection = (focus: 'projects' | 'tools') => {
    setState((prev) => ({
      ...prev,
      lastFocus: focus,
      screenTitle: focus === 'projects' ? 'Projekty · Obrazovka' : 'Nástroje · Obrazovka',
      screenNote:
        focus === 'projects'
          ? `Osobní projekty pro ${user.fullName} (${user.department}).`
          : `Pracovní nástroje pro rank ${user.rankId}${isAdmin ? ' (plný režim)' : ' (standardní režim)'}.`
    }));
  };

  return (
    <>
      <div className="flex min-h-[calc(100dvh-7.5rem)] flex-col gap-4 pb-6">
        {/* Horní část hlavní plochy: interaktivní obdélníková obrazovka */}
        <SpotlightCard
          glowColor={`${accent}33`}
          className="relative flex min-h-44 flex-col justify-between p-4 sm:min-h-56 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-widest text-slate-400">
              <MonitorPlay className="h-4 w-4 text-cyan-300" />
              <span>{state.screenTitle}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-slate-300">
                {user.fullName}
              </span>
              {currentRank && <RankBadge rank={currentRank} />}
            </div>
          </div>

          <div className="my-4 rounded-xl border border-dashed border-white/15 bg-[#0A0D14]/70 p-4 text-center">
            <p className="text-sm font-medium text-slate-200">{state.screenNote}</p>
            <p className="mt-1 text-xs text-slate-400">
              Aktivní slot: <strong className="text-white">{selectedTile?.label}</strong> ·{' '}
              {selectedTile?.defaultNote}
            </p>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span>Oddělení: {user.department}</span>
            <span>Režim: {state.lastFocus}</span>
          </div>
        </SpotlightCard>

        {/* Střed: 2 obdélníková tlačítka (Projekty | Nástroje) */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          <motion.button
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={() => handleSelectSection('projects')}
            className={`flex aspect-square max-h-44 w-full flex-col items-center justify-center gap-2 rounded-2xl border p-4 transition sm:aspect-[4/3] ${
              state.lastFocus === 'projects'
                ? 'border-indigo-400/60 bg-indigo-500/20 text-white shadow-lg shadow-indigo-500/15'
                : 'border-white/10 bg-[#1A1D27]/85 text-slate-200 hover:border-white/25 hover:bg-white/[0.06]'
            }`}
          >
            <FolderKanban className="h-8 w-8 text-indigo-300" />
            <span className="text-base font-semibold">Projekty</span>
            <span className="text-[11px] text-slate-400">Osobní přehled</span>
          </motion.button>

          <motion.button
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={() => handleSelectSection('tools')}
            className={`flex aspect-square max-h-44 w-full flex-col items-center justify-center gap-2 rounded-2xl border p-4 transition sm:aspect-[4/3] ${
              state.lastFocus === 'tools'
                ? 'border-cyan-400/60 bg-cyan-500/20 text-white shadow-lg shadow-cyan-500/15'
                : 'border-white/10 bg-[#1A1D27]/85 text-slate-200 hover:border-white/25 hover:bg-white/[0.06]'
            }`}
          >
            <Wrench className="h-8 w-8 text-cyan-300" />
            <span className="text-base font-semibold">Nástroje</span>
            <span className="text-[11px] text-slate-400">
              {isAdmin ? 'Rozšířené (rank)' : 'Základní (rank)'}
            </span>
          </motion.button>
        </div>

        {/* Spodní obdélníkové okénko: mřížka čtverečků 4x2 */}
        <SpotlightCard className="p-4">
          <div className="mb-3 flex items-center justify-between text-xs text-slate-400">
            <span className="font-medium text-slate-200">Rychlé moduly</span>
            <span>4 × 2</span>
          </div>

          <div className="grid grid-cols-4 grid-rows-2 gap-2.5">
            {OFFICE_TILES_4X2.map((tile) => {
              const unlocked = accessibleIds.has(tile.id);
              const active = state.selectedTileId === tile.id && unlocked;

              return (
                <button
                  key={tile.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() =>
                    setState((prev) => ({
                      ...prev,
                      lastFocus: 'screen',
                      selectedTileId: tile.id,
                      screenTitle: `${tile.label} · Obrazovka`,
                      screenNote: tile.defaultNote
                    }))
                  }
                  className={`flex aspect-square flex-col items-center justify-center gap-1 rounded-xl border p-1.5 text-center transition ${
                    !unlocked
                      ? 'cursor-not-allowed border-white/5 bg-[#0F1117]/40 text-slate-600'
                      : active
                        ? 'border-cyan-400/70 bg-cyan-500/20 text-white'
                        : 'border-white/10 bg-[#0F1117]/80 text-slate-200 hover:border-white/25 hover:bg-white/[0.06]'
                  }`}
                >
                  {!unlocked ? (
                    <Lock className="h-4 w-4 text-slate-600" />
                  ) : (
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: active ? '#67E8F9' : accent }}
                    />
                  )}
                  <span className="line-clamp-1 text-[10px] font-medium leading-tight">
                    {tile.label}
                  </span>
                </button>
              );
            })}
          </div>
        </SpotlightCard>
      </div>

      {/* Samostatná stránka / menu nástrojů přes celou obrazovku */}
      {state.lastFocus === 'tools' && (
        <div className="fixed inset-0 z-40 overflow-y-auto bg-[#090B11]/95 p-4 backdrop-blur-md sm:p-6">
          <div className="mx-auto max-w-7xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#111520] px-4 py-3">
              <div className="flex items-center gap-2.5">
                <Wrench className="h-5 w-5 text-cyan-300" />
                <div>
                  <div className="text-sm font-semibold text-white">Menu nástrojů</div>
                  <div className="text-[11px] text-slate-400">
                    {user.fullName} · {user.department}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={closeToolsPage}
                className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-medium text-slate-100 transition hover:bg-white/10"
              >
                <ArrowLeft className="h-4 w-4" />
                Zpět do kanceláře (Esc)
              </button>
            </div>

            <ToolsPage onBackToOffice={closeToolsPage} />
          </div>
        </div>
      )}
    </>
  );
}
