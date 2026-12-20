import React from 'react';
import { Braces, Code2, Globe } from 'lucide-react';
import { CodeEditorTool } from './editor/CodeEditorTool';

export type ToolId = 'editor' | 'json-sql' | 'api-tester';

export interface ToolDefinition {
  id: ToolId;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
  render: () => React.ReactNode;
}

export const TOOLS_REGISTRY: ToolDefinition[] = [
  {
    id: 'editor',
    label: 'Editor kódu',
    description:
      'CodeMirror 6 IDE: HTML/CSS/JS/TS/JSON/SQL/Python/MD, záložky, živý náhled s konzolí, firemní šablony a Ctrl/Cmd + S',
    icon: Code2,
    render: () => <CodeEditorTool />
  },
  {
    id: 'json-sql',
    label: 'JSON/SQL Utilita',
    description: 'Připraveno pro rychlý validátor, formátovač a převodník JSON/SQL dotazů',
    icon: Braces,
    render: () => (
      <div className="rounded-2xl border border-white/10 bg-[#141824]/85 p-6 text-center text-sm text-slate-400">
        Modul <span className="font-semibold text-white">JSON/SQL Utilita</span> je připraven k napojení v další fázi.
      </div>
    )
  },
  {
    id: 'api-tester',
    label: 'API Tester',
    description: 'Připraveno pro testování REST / Supabase / GitHub endpointů',
    icon: Globe,
    render: () => (
      <div className="rounded-2xl border border-white/10 bg-[#141824]/85 p-6 text-center text-sm text-slate-400">
        Modul <span className="font-semibold text-white">API Tester</span> je připraven k napojení v další fázi.
      </div>
    )
  }
];
