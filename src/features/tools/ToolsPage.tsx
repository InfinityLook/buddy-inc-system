import { useState } from 'react';
import { ArrowLeft, Wrench } from 'lucide-react';
import { RouteId } from '../../config/navigation';
import { canAccessAdminPanel } from '../../config/ranks';
import { useAuth } from '../../core/auth/AuthContext';
import { RankBadge } from '../../design-system/components/RankBadge';
import { TOOLS_REGISTRY, ToolId } from './toolsRegistry';

interface ToolsPageProps {
  onBackToOffice: (route: RouteId) => void;
}

export function ToolsPage({ onBackToOffice }: ToolsPageProps) {
  const { user, ranks } = useAuth();
  const isAdmin = canAccessAdminPanel(user.rankId);
  const currentRank = ranks.find((r) => r.id === user.rankId) ?? ranks[0];

  const availableTools = TOOLS_REGISTRY.filter((t) => !t.adminOnly || isAdmin);
  const [activeToolId, setActiveToolId] = useState<ToolId>(availableTools[0]?.id ?? 'editor');
  const activeTool = availableTools.find((t) => t.id === activeToolId) ?? availableTools[0];

  return (
    <div className="space-y-4 pb-8">
      <div className="rounded-2xl border border-white/10 bg-[#141824]/85 p-3.5 backdrop-blur-xl sm:p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onBackToOffice('office')}
              className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-white/25 hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Kancelář
            </button>
            <div className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-slate-400">
              <Wrench className="h-3.5 w-3.5 text-cyan-300" />
              <span>Přepínač nástrojů</span>
            </div>
          </div>
          {currentRank && <RankBadge rank={currentRank} />}
        </div>

        <div
          role="tablist"
          aria-label="Přepínač nástrojů"
          className="flex gap-2 overflow-x-auto pb-1"
        >
          {availableTools.map((tool) => {
            const Icon = tool.icon;
            const selected = tool.id === activeTool?.id;
            return (
              <button
                key={tool.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveToolId(tool.id)}
                className={`flex shrink-0 items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition sm:text-sm ${
                  selected
                    ? 'border-cyan-400/60 bg-cyan-500/20 text-white'
                    : 'border-white/10 bg-[#0F1117]/70 text-slate-300 hover:border-white/25'
                }`}
              >
                <Icon className="h-4 w-4 text-cyan-300" />
                {tool.label}
              </button>
            );
          })}
        </div>

        {activeTool && (
          <p className="mt-2.5 text-xs text-slate-400">{activeTool.description}</p>
        )}
      </div>

      {activeTool?.render()}
    </div>
  );
}
