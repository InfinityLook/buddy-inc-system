import { useEffect, useMemo, useState } from 'react';
import { RefreshCw, Terminal } from 'lucide-react';
import { CodeLanguage } from '../toolsStorage';

interface ConsoleEntry {
  level: 'log' | 'warn' | 'error';
  text: string;
}

interface PreviewPaneProps {
  fileName: string;
  language: CodeLanguage;
  content: string;
}

function renderSimpleMarkdown(md: string): string {
  const escaped = md
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  return escaped
    .replace(/^### (.*)$/gm, '<h3 class="mt-3 text-sm font-semibold text-white">$1</h3>')
    .replace(/^## (.*)$/gm, '<h2 class="mt-4 text-base font-semibold text-white">$1</h2>')
    .replace(/^# (.*)$/gm, '<h1 class="mt-2 text-lg font-bold text-white">$1</h1>')
    .replace(/\*\*(.*?)\*\*/g, '<strong class="text-white">$1</strong>')
    .replace(/`([^`]+)`/g, '<code class="rounded bg-white/10 px-1 py-0.5 font-mono text-xs text-cyan-300">$1</code>')
    .replace(/\n/g, '<br />');
}

export function PreviewPane({ fileName, language, content }: PreviewPaneProps) {
  const [reloadKey, setReloadKey] = useState(0);
  const [logs, setLogs] = useState<ConsoleEntry[]>([]);

  useEffect(() => {
    setLogs([]);
    const onMessage = (event: MessageEvent) => {
      if (event.data?.source === 'buddy-sandbox-console') {
        setLogs((prev) => [
          ...prev.slice(-49),
          {
            level: event.data.level ?? 'log',
            text: String(event.data.message ?? '')
          }
        ]);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [reloadKey, fileName]);

  const srcDoc = useMemo(() => {
    const bridge = `<script>
      (function(){
        const send = (level, args) => parent.postMessage({
          source: 'buddy-sandbox-console',
          level,
          message: args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ')
        }, '*');
        console.log = (...a) => send('log', a);
        console.warn = (...a) => send('warn', a);
        console.error = (...a) => send('error', a);
        window.addEventListener('error', e => send('error', [e.message]));
      })();
    </script>`;

    if (language === 'md') {
      return `<!doctype html><html><body style="font-family:system-ui;background:#0f1117;color:#e2e8f0;padding:16px;line-height:1.6">${renderSimpleMarkdown(content)}</body></html>`;
    }

    if (content.includes('</body>')) {
      return content.replace('</body>', `${bridge}</body>`);
    }
    return `${bridge}${content}`;
  }, [content, language]);

  const supported = language === 'html' || language === 'md';

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-xl border border-white/10 bg-[#0D1019]">
      <div className="flex items-center justify-between border-b border-white/10 px-3 py-2 text-xs">
        <span className="truncate font-medium text-slate-200">
          Živý náhled ({fileName})
        </span>
        <button
          type="button"
          onClick={() => {
            setLogs([]);
            setReloadKey((k) => k + 1);
          }}
          className="flex items-center gap-1 rounded-lg px-2 py-1 text-slate-300 hover:bg-white/10"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Obnovit
        </button>
      </div>

      {supported ? (
        <iframe
          key={`${fileName}-${reloadKey}`}
          title={`Náhled ${fileName}`}
          sandbox="allow-scripts"
          srcDoc={srcDoc}
          className="min-h-[240px] flex-1 w-full bg-[#0F1117]"
        />
      ) : (
        <div className="flex flex-1 items-center justify-center p-4 text-center text-xs text-slate-400">
          Živý náhled je dostupný pro soubory <span className="mx-1 font-mono text-cyan-300">.html</span> a <span className="font-mono text-cyan-300">.md</span>.
        </div>
      )}

      <div className="border-t border-white/10 bg-[#090B11] p-2.5">
        <div className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
          <Terminal className="h-3.5 w-3.5 text-cyan-300" />
          Konzole náhledu ({logs.length})
        </div>
        <div className="max-h-28 space-y-1 overflow-y-auto font-mono text-[11px]">
          {logs.length === 0 ? (
            <div className="text-slate-600">Žádné výstupy</div>
          ) : (
            logs.map((entry, idx) => (
              <div
                key={idx}
                className={
                  entry.level === 'error'
                    ? 'text-rose-400'
                    : entry.level === 'warn'
                      ? 'text-amber-300'
                      : 'text-slate-300'
                }
              >
                [{entry.level}] {entry.text}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
