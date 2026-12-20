import { useState } from 'react';
import { Check, Loader2, Sparkles, X } from 'lucide-react';

interface AiPatchPanelProps {
  fileName: string;
  content: string;
  rankLabel: string;
  onApply: (nextContent: string) => void;
  onClose: () => void;
}

const GEMINI_KEY_STORAGE = 'buddy_gemini_api_key';

export function AiPatchPanel({
  fileName,
  content,
  rankLabel,
  onApply,
  onClose
}: AiPatchPanelProps) {
  const [prompt, setPrompt] = useState('');
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [explanation, setExplanation] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runAction = async (instruction: string) => {
    setError(null);
    setSuggestion(null);
    setExplanation(null);

    const apiKey = localStorage.getItem(GEMINI_KEY_STORAGE)?.trim();
    if (!apiKey) {
      setError('Nejprve v Nastavení ulož svůj Gemini API klíč.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: `Jsi AI pomocník v editoru Buddy Inc System (uživatel má rank: ${rankLabel}).\nSoubor: ${fileName}\nÚkol: ${instruction}\n\nOdpověz stručně česky. Pokud navrhuješ úpravu kódu, dej celý upravený soubor do jednoho markdown bloku kódu.\n\nAktuální obsah:\n\`\`\`\n${content}\n\`\`\``
                  }
                ]
              }
            ]
          })
        }
      );

      if (!res.ok) {
        throw new Error(`AI chyba (${res.status})`);
      }

      const data = await res.json();
      const text: string =
        data?.candidates?.[0]?.content?.parts?.[0]?.text ?? 'Bez odpovědi.';

      const codeMatch = text.match(/```(?:\w+)?\n([\s\S]*?)```/);
      if (codeMatch?.[1]) {
        setSuggestion(codeMatch[1].trimEnd() + '\n');
        setExplanation(text.replace(codeMatch[0], '').trim() || 'Návrh úpravy připraven.');
      } else {
        setExplanation(text);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI požadavek selhal.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-2.5 rounded-xl border border-indigo-400/30 bg-[#111524] p-3 text-xs">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 font-semibold text-indigo-200">
          <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
          <span>AI Asistent · {fileName}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          disabled={loading}
          onClick={() => runAction('Vysvětli přehledně, co tento soubor dělá.')}
          className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-white/10 disabled:opacity-40"
        >
          Vysvětlit kód
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={() => runAction('Najdi případné chyby nebo rizika a navrhni opravenou verzi.')}
          className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-white/10 disabled:opacity-40"
        >
          Najít chybu
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={() => runAction('Zjednoduš a zpřehledni kód při zachování stejného chování.')}
          className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-white/10 disabled:opacity-40"
        >
          Zjednodušit
        </button>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (prompt.trim()) runAction(prompt.trim());
        }}
        className="flex gap-1.5"
      >
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Vlastní pokyn pro AI..."
          className="flex-1 rounded-lg border border-white/10 bg-[#0A0D14] px-2.5 py-1.5 text-[11px] text-white outline-none focus:border-cyan-400"
        />
        <button
          type="submit"
          disabled={loading || !prompt.trim()}
          className="flex items-center gap-1 rounded-lg bg-indigo-500/25 px-3 py-1.5 text-[11px] font-medium text-indigo-100 hover:bg-indigo-500/40 disabled:opacity-40"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Odeslat'}
        </button>
      </form>

      {error && <div className="text-[11px] text-rose-400">{error}</div>}

      {explanation && (
        <div className="max-h-36 overflow-y-auto whitespace-pre-wrap rounded-lg border border-white/10 bg-[#0A0D14] p-2 text-[11px] text-slate-300">
          {explanation}
        </div>
      )}

      {suggestion && (
        <div className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-2">
          <span className="text-[11px] text-emerald-200">
            AI připravila návrh změny celého souboru.
          </span>
          <button
            type="button"
            onClick={() => onApply(suggestion)}
            className="flex items-center gap-1 rounded-lg bg-emerald-500/25 px-2.5 py-1 text-[11px] font-semibold text-emerald-100 hover:bg-emerald-500/40"
          >
            <Check className="h-3.5 w-3.5" />
            Vložit změnu
          </button>
        </div>
      )}
    </div>
  );
}
