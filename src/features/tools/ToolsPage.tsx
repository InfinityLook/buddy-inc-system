import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Calculator,
  CheckSquare,
  FileText,
  FolderKanban,
  Landmark,
  Presentation,
  RefreshCw,
  Search,
  Wrench
} from 'lucide-react';
import { useAuth } from '../../core/auth/AuthContext';
import { usePwaUpdate } from '../../core/pwa/usePwaUpdate';
import { SpotlightCard } from '../../design-system/surfaces/SpotlightCard';
import { FinanceTool } from './finance/FinanceTool';
import { loadFinanceSnapshot, saveFinanceSnapshot } from './finance/financeStorage';
import { canAccessFinanceModule, resolveFinanceRole } from './finance/financeTypes';
import {
  backupProjectorBeforePwaReload,
  loadProjectorScene
} from './projector/projectorStorage';
import { ProjectorTool } from './projector/ProjectorTool';

type ToolId = 'finance' | 'projector' | 'calc' | 'checklist' | 'notes' | 'projects';

export interface ToolsPageProps {
  onBackToOffice?: () => void;
}

interface ToolMeta {
  id: ToolId;
  title: string;
  subtitle: string;
  category: string;
  icon: typeof Wrench;
  restricted?: boolean;
}

const TOOLS: ToolMeta[] = [
  {
    id: 'finance',
    title: 'Ekonomika firmy',
    subtitle: 'Rozpočty projektů, schvalování, DPH, alokace lidí a audit snapshotů',
    category: 'Finance & RBAC',
    icon: Landmark,
    restricted: true
  },
  {
    id: 'projector',
    title: 'Digital Projektor',
    subtitle: 'Interaktivní plátno od 0, rotace, zoom, split a ovládání rukama',
    category: 'Studio & HUD',
    icon: Presentation
  },
  {
    id: 'projects',
    title: 'Přehled zakázek',
    subtitle: 'Rychlé poznámky k milníkům a stavům dodávek',
    category: 'Provoz',
    icon: FolderKanban
  },
  {
    id: 'checklist',
    title: 'Kontrolní listy',
    subtitle: 'Předávací protokoly, uzávěrky a provozní rutiny',
    category: 'Kvalita',
    icon: CheckSquare
  },
  {
    id: 'calc',
    title: 'Maržová kalkulačka',
    subtitle: 'Orientační přepočet základu, DPH a hrubé marže',
    category: 'Finance',
    icon: Calculator
  },
  {
    id: 'notes',
    title: 'Rychlé zápisky',
    subtitle: 'Sdílené podklady pro porady a schvalovací kola',
    category: 'Dokumentace',
    icon: FileText
  }
];

export function ToolsPage({ onBackToOffice }: ToolsPageProps) {
  const { user } = useAuth();
  const financeRole = resolveFinanceRole(user.rankId, user.department);
  const canSeeFinance = canAccessFinanceModule(financeRole);

  const [activeTool, setActiveTool] = useState<ToolId | null>(null);
  const [search, setSearch] = useState('');

  // Jednoduché lokální stavy pro pomocné mini-nástroje
  const [calcNet, setCalcNet] = useState('100000');
  const [calcVat, setCalcVat] = useState('21');
  const [notesText, setNotesText] = useState('');
  const [checklistItems, setChecklistItems] = useState([
    { id: 'c1', label: 'Kontrola spárovaných plateb a variabilních symbolů', done: true },
    { id: 'c2', label: 'Ověření limitů projektů před uzávěrkou', done: false },
    { id: 'c3', label: 'Export JSON snapshotu na větev finance-snapshots', done: false }
  ]);

  const { updateAvailable, remoteVersion, isApplying, applyUpdate } = usePwaUpdate({
    onBeforeReload: () => {
      try {
        const current = loadFinanceSnapshot();
        saveFinanceSnapshot(current);
      } catch {
        // Pokud modul ještě nebyl inicializován, nenecháme reload spadnout
      }
      try {
        backupProjectorBeforePwaReload(loadProjectorScene());
      } catch {
        // ignoruj chybu při záloze projektoru
      }
    }
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (activeTool) {
          setActiveTool(null);
        } else {
          onBackToOffice?.();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTool, onBackToOffice]);

  const visibleTools = TOOLS.filter((tool) => {
    if (tool.restricted && !canSeeFinance) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      tool.title.toLowerCase().includes(q) ||
      tool.subtitle.toLowerCase().includes(q) ||
      tool.category.toLowerCase().includes(q)
    );
  });

  const parsedNet = Number(calcNet.replace(',', '.'));
  const parsedVat = Number(calcVat.replace(',', '.'));
  const safeNet = Number.isFinite(parsedNet) && parsedNet >= 0 ? parsedNet : 0;
  const safeVat = Number.isFinite(parsedVat) && parsedVat >= 0 ? parsedVat : 0;
  const vatAmount = safeNet * (safeVat / 100);
  const grossAmount = safeNet + vatAmount;

  return (
    <div className="space-y-4">
      {/* Horní lišta kancelářských nástrojů */}
      <SpotlightCard className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-3">
          {activeTool ? (
            <button
              type="button"
              onClick={() => setActiveTool(null)}
              className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Zpět na nástroje
            </button>
          ) : (
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300">
              <Wrench className="h-5 w-5" />
            </div>
          )}

          <div>
            <h1 className="text-base font-semibold text-white">
              {activeTool
                ? TOOLS.find((t) => t.id === activeTool)?.title ?? 'Nástroj'
                : 'Kancelářské nástroje'}
            </h1>
            <p className="text-[11px] text-slate-400">
              Buddy Inc System · Office workspace{activeTool ? ' · Esc zavře modul' : ''}
            </p>
          </div>
        </div>

        {!activeTool && (
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Hledat nástroj..."
              className="w-full rounded-xl border border-white/10 bg-[#0A0D14] py-1.5 pr-3 pl-8 text-xs text-white outline-none focus:border-cyan-400"
            />
          </div>
        )}
      </SpotlightCard>

      {/* Neblokující banner nové PWA verze */}
      {updateAvailable && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-400/40 bg-cyan-500/15 px-4 py-2.5 text-xs text-cyan-100">
          <div className="flex items-center gap-2">
            <RefreshCw className="h-4 w-4 shrink-0 text-cyan-300" />
            <span>
              Je dostupná nová verze aplikace{remoteVersion ? ` (${remoteVersion})` : ''}. Lokální
              snapshot se před aktualizací bezpečně uloží.
            </span>
          </div>
          <button
            type="button"
            disabled={isApplying}
            onClick={applyUpdate}
            className="rounded-xl bg-cyan-400 px-3 py-1.5 font-semibold text-slate-950 transition hover:bg-cyan-300 disabled:opacity-50"
          >
            {isApplying ? 'Aktualizuji…' : 'Aktualizovat teď'}
          </button>
        </div>
      )}

      {/* Rozcestník nástrojů */}
      {!activeTool && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visibleTools.map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => setActiveTool(tool.id)}
                className="text-left"
              >
                <SpotlightCard className="h-full space-y-2.5 p-4 transition hover:border-cyan-400/40">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300">
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className="rounded-md bg-white/5 px-2 py-0.5 text-[10px] text-slate-400">
                      {tool.category}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-white">{tool.title}</div>
                  <p className="text-xs text-slate-400">{tool.subtitle}</p>
                </SpotlightCard>
              </button>
            );
          })}
        </div>
      )}

      {/* Aktivní modul */}
      {activeTool === 'finance' && <FinanceTool />}
      {activeTool === 'projector' && <ProjectorTool />}

      {activeTool === 'calc' && (
        <SpotlightCard className="space-y-4 p-4">
          <div className="text-sm font-semibold text-white">Orientační kalkulačka DPH</div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs text-slate-300">
              <span>Základ bez DPH (CZK)</span>
              <input
                type="number"
                value={calcNet}
                onChange={(e) => setCalcNet(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#0A0D14] px-3 py-2 text-white outline-none"
              />
            </label>
            <label className="space-y-1 text-xs text-slate-300">
              <span>Sazba DPH (%)</span>
              <select
                value={calcVat}
                onChange={(e) => setCalcVat(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#0A0D14] px-3 py-2 text-white outline-none"
              >
                <option value="21">21 %</option>
                <option value="12">12 %</option>
                <option value="0">0 %</option>
              </select>
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-[#0A0D14]/80 p-3 text-xs">
              <div className="text-slate-400">DPH (orientačně)</div>
              <div className="mt-1 font-mono text-base text-cyan-200">
                {vatAmount.toLocaleString('cs-CZ', { maximumFractionDigits: 0 })} Kč
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#0A0D14]/80 p-3 text-xs">
              <div className="text-slate-400">Celkem s DPH</div>
              <div className="mt-1 font-mono text-base text-emerald-300">
                {grossAmount.toLocaleString('cs-CZ', { maximumFractionDigits: 0 })} Kč
              </div>
            </div>
          </div>
        </SpotlightCard>
      )}

      {activeTool === 'checklist' && (
        <SpotlightCard className="space-y-2.5 p-4">
          <div className="text-sm font-semibold text-white">Kontrolní list uzávěrky</div>
          {checklistItems.map((item) => (
            <label
              key={item.id}
              className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-white/10 bg-[#0A0D14]/80 px-3 py-2 text-xs text-slate-200"
            >
              <input
                type="checkbox"
                checked={item.done}
                onChange={() =>
                  setChecklistItems((prev) =>
                    prev.map((row) => (row.id === item.id ? { ...row, done: !row.done } : row))
                  )
                }
                className="accent-cyan-400"
              />
              <span className={item.done ? 'text-slate-500 line-through' : ''}>{item.label}</span>
            </label>
          ))}
        </SpotlightCard>
      )}

      {activeTool === 'notes' && (
        <SpotlightCard className="space-y-3 p-4">
          <div className="text-sm font-semibold text-white">Rychlé zápisky</div>
          <textarea
            rows={6}
            value={notesText}
            onChange={(e) => setNotesText(e.target.value)}
            placeholder="Poznámky k rozpočtům, schvalování nebo podklady pro účetní..."
            className="w-full rounded-xl border border-white/10 bg-[#0A0D14] p-3 text-xs text-white outline-none focus:border-cyan-400"
          />
        </SpotlightCard>
      )}

      {activeTool === 'projects' && (
        <SpotlightCard className="space-y-2 p-4 text-xs text-slate-300">
          <div className="text-sm font-semibold text-white">Přehled zakázek</div>
          <p className="text-slate-400">
            Detailní limity, rezervy a žádosti o navýšení rozpočtu najdeš v modulu{' '}
            <button
              type="button"
              onClick={() => setActiveTool('finance')}
              className="text-cyan-300 underline hover:text-cyan-200"
            >
              Ekonomika firmy
            </button>
            .
          </p>
        </SpotlightCard>
      )}
    </div>
  );
}
