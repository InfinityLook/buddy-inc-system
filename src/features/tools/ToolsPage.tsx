import { useState } from 'react';
import { ArrowLeft, Code2, FolderGit2, Landmark, Sparkles, Wrench } from 'lucide-react';
import { useAuth } from '../../core/auth/AuthContext';
import { SpotlightCard } from '../../design-system/surfaces/SpotlightCard';
import { CodeEditorTool } from './editor/CodeEditorTool';
import { FinanceTool } from './finance/FinanceTool';
import { canAccessFinanceModule, resolveFinanceRole } from './finance/financeTypes';

type ToolId = 'menu' | 'code-editor' | 'finance';

interface ToolsPageProps {
  onBackToOffice?: () => void;
}

export function ToolsPage({ onBackToOffice }: ToolsPageProps) {
  const { user } = useAuth();
  const [activeTool, setActiveTool] = useState<ToolId>('menu');
  const financeRole = resolveFinanceRole(user.rankId, user.department);
  const canSeeFinance = canAccessFinanceModule(financeRole);

  if (activeTool === 'code-editor') {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#0F1117]/80 px-4 py-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Code2 className="h-4 w-4 text-cyan-300" />
            <span>Editor kódu</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTool('menu')}
              className="rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/10"
            >
              Zpět na menu nástrojů
            </button>
            {onBackToOffice && (
              <button
                type="button"
                onClick={onBackToOffice}
                className="flex items-center gap-1.5 rounded-xl border border-cyan-400/30 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-500/25"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Kancelář
              </button>
            )}
          </div>
        </div>
        <CodeEditorTool />
      </div>
    );
  }

  if (activeTool === 'finance') {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#0F1117]/80 px-4 py-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Landmark className="h-4 w-4 text-emerald-300" />
            <span>Ekonomika firmy</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTool('menu')}
              className="rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/10"
            >
              Zpět na menu nástrojů
            </button>
            {onBackToOffice && (
              <button
                type="button"
                onClick={onBackToOffice}
                className="flex items-center gap-1.5 rounded-xl border border-cyan-400/30 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-500/25"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Kancelář
              </button>
            )}
          </div>
        </div>
        <FinanceTool />
      </div>
    );
  }

  const tools = [
    {
      id: 'code-editor' as const,
      title: 'Editor kódu',
      description:
        'CodeMirror 6, živý náhled, lokální snapshoty, Command Palette, AI patch panel a GitHub PAT commit.',
      badge: 'PWA IDE',
      icon: Code2
    },
    ...(canSeeFinance
      ? [
          {
            id: 'finance' as const,
            title: 'Ekonomika firmy',
            description:
              'Rozpočty projektů, alokace na zaměstnance, vícestupňové schvalování, DPH bilance, audit log a export.',
            badge: 'RBAC',
            icon: Landmark
          }
        ]
      : [])
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Wrench className="h-5 w-5 text-cyan-300" />
          <h2 className="text-lg font-semibold text-white">Nástroje</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
          <span className="flex items-center gap-1">
            <FolderGit2 className="h-3.5 w-3.5 text-indigo-300" />
            GitHub PAT připraven
          </span>
          <span className="flex items-center gap-1">
            <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
            AI asistent
          </span>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {tools.map((tool) => {
          const Icon = tool.icon;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => setActiveTool(tool.id)}
              className="text-left"
            >
              <SpotlightCard className="flex h-full flex-col justify-between gap-4 p-4 transition hover:border-cyan-400/50">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="rounded-md bg-white/10 px-2 py-0.5 font-mono text-[10px] uppercase text-cyan-200">
                      {tool.badge}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-white">{tool.title}</div>
                  <p className="text-xs leading-relaxed text-slate-400">{tool.description}</p>
                </div>
                <div className="text-xs font-medium text-cyan-300">Otevřít nástroj →</div>
              </SpotlightCard>
            </button>
          );
        })}
      </div>
    </div>
  );
}
