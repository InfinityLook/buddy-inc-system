import React, { useState } from 'react';
import { Check, Eye, EyeOff, KeyRound, Trash2 } from 'lucide-react';
import {
  getSavedAiKey,
  getSavedAiModel,
  saveAiKey,
  saveAiModel
} from '../../core/ai/aiService';
import { SpotlightCard } from '../../design-system/surfaces/SpotlightCard';

const MODELS = [
  { id: 'gemini-2.0-flash', label: 'gemini-2.0-flash (rychlý, doporučeno)' },
  { id: 'gemini-2.0-flash-lite', label: 'gemini-2.0-flash-lite (nejúspornější)' },
  { id: 'gemini-1.5-flash', label: 'gemini-1.5-flash' }
];

export function SettingsPage() {
  const [apiKey, setApiKey] = useState<string>(() => getSavedAiKey());
  const [model, setModel] = useState<string>(() => getSavedAiModel());
  const [showKey, setShowKey] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    saveAiKey(apiKey);
    saveAiModel(model);
    setSaved(true);
    setTimeout(() => setSaved(false), 2200);
  };

  const handleClear = () => {
    setApiKey('');
    saveAiKey('');
    setSaved(true);
    setTimeout(() => setSaved(false), 2200);
  };

  const hasKey = apiKey.trim().length > 0;

  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Nastavení</h1>
        <p className="mt-1 text-sm text-slate-400">
          Lokální předvolby aplikace a připojení bezplatného AI asistenta
        </p>
      </div>

      <SpotlightCard className="p-5 sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">Gemini API klíč</h2>
              <p className="text-xs text-slate-400">
                Ukládá se pouze lokálně v tomto prohlížeči (`localStorage`), nikam se neodesílá na GitHub.
              </p>
            </div>
          </div>
          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
              hasKey
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'bg-slate-500/20 text-slate-300'
            }`}
          >
            {hasKey ? 'Aktivní' : 'Mock režim'}
          </span>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              API klíč z Google AI Studio
            </label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="AIzaSy..."
                  autoComplete="off"
                  className="w-full rounded-xl border border-white/10 bg-[#0F1117]/80 px-3.5 py-2.5 pr-10 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-400"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  aria-label={showKey ? 'Skrýt klíč' : 'Zobrazit klíč'}
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {hasKey && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="flex items-center justify-center rounded-xl border border-white/10 bg-white/5 px-3 text-slate-300 transition hover:border-rose-500/40 hover:bg-rose-500/15 hover:text-rose-300"
                  title="Odstranit klíč"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Model Gemini
            </label>
            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#0F1117]/80 px-3.5 py-2.5 text-sm text-slate-100 outline-none focus:border-cyan-400"
            >
              {MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              className="flex items-center gap-2 rounded-xl bg-cyan-500/20 px-4 py-2.5 text-sm font-medium text-cyan-200 transition hover:bg-cyan-500/30 active:scale-95"
            >
              <Check className="h-4 w-4" />
              Uložit nastavení AI
            </button>
            {saved && (
              <span className="text-xs font-medium text-emerald-300">
                Uloženo v zařízení.
              </span>
            )}
          </div>
        </form>
      </SpotlightCard>
    </div>
  );
}
