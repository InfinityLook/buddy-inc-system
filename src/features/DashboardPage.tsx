import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Building2, FileUp, Send } from 'lucide-react';
import { RouteId } from '../../config/navigation';
import { DEPARTMENTS } from '../../config/ranks';
import { useAuth } from '../../core/auth/AuthContext';
import { apiClient } from '../../core/api/client';
import { DispatchMessage } from '../../core/types/message';
import { RankBadge } from '../../design-system/components/RankBadge';
import { SpotlightCard } from '../../design-system/surfaces/SpotlightCard';

interface DashboardPageProps {
  onOpenOffice: (route: RouteId) => void;
}

export function DashboardPage({ onOpenOffice }: DashboardPageProps) {
  const { user, ranks } = useAuth();
  const [messages, setMessages] = useState<DispatchMessage[]>([]);
  const [fromDept, setFromDept] = useState<string>('Marketing');
  const [title, setTitle] = useState('');
  const [fileName, setFileName] = useState('');
  const [sending, setSending] = useState(false);

  const currentRank = ranks.find((r) => r.id === user.rankId) ?? ranks[0];

  const loadMessages = async () => {
    const list = await apiClient.listMessages();
    setMessages(list);
  };

  useEffect(() => {
    loadMessages().catch(() => {});
  }, []);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSending(true);
    try {
      await apiClient.sendMessage({
        fromDepartment: fromDept,
        toTarget: 'vedeni',
        title: title.trim(),
        fileName: fileName.trim() || undefined
      });
      setTitle('');
      setFileName('');
      await loadMessages();
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Horní část: Rámeček se jménem a rankem */}
      <SpotlightCard
        glowColor={`${currentRank?.accentColor ?? '#4F46E5'}33`}
        className="p-5 sm:p-6"
      >
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="text-xs font-medium uppercase tracking-widest text-slate-400">
              Identita účtu · Spravováno vedením
            </div>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-white">
              {user.fullName}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span>Oddělení: <strong className="text-slate-200">{user.department}</strong></span>
              <span>•</span>
              <span>Spolupráce: <strong className="tabular-nums text-slate-200">{user.cooperation}</strong></span>
            </div>
          </div>
          <div className="self-start sm:self-center">
            {currentRank && <RankBadge rank={currentRank} />}
          </div>
        </div>
      </SpotlightCard>

      {/* Pod ním: Okénko zpráv / dokumentů pro vedení */}
      <SpotlightCard className="p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">Zprávy a dokumenty pro Vedení</h2>
            <p className="text-xs text-slate-400">
              Oddělení (např. Marketing, Finance) mohou poslat podklady vedení
            </p>
          </div>
          <span className="tabular-nums rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-slate-300">
            {messages.length}
          </span>
        </div>

        <form onSubmit={handleSend} className="grid gap-3 sm:grid-cols-12">
          <select
            value={fromDept}
            onChange={(e) => setFromDept(e.target.value)}
            className="rounded-xl border border-white/10 bg-[#0F1117]/80 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-indigo-400 sm:col-span-3"
          >
            {DEPARTMENTS.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>

          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Název zprávy nebo podkladu…"
            className="rounded-xl border border-white/10 bg-[#0F1117]/80 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-indigo-400 sm:col-span-4"
          />

          <input
            type="text"
            value={fileName}
            onChange={(e) => setFileName(e.target.value)}
            placeholder="Soubor (např. report.pdf)"
            className="rounded-xl border border-white/10 bg-[#0F1117]/80 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-indigo-400 sm:col-span-3"
          />

          <button
            type="submit"
            disabled={sending}
            className="flex items-center justify-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-500/30 active:scale-95 sm:col-span-2"
          >
            <Send className="h-4 w-4" />
            Poslat
          </button>
        </form>

        <div className="mt-5 max-h-64 space-y-2.5 overflow-y-auto pr-1">
          {messages.map((m) => (
            <div
              key={m.id}
              className="flex flex-col justify-between gap-2 rounded-xl border border-white/10 bg-[#0F1117]/60 px-4 py-3 sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="rounded-md bg-indigo-500/15 px-2 py-0.5 font-medium text-indigo-300">
                    {m.fromDepartment} → Vedení
                  </span>
                  <span className="text-slate-400">{m.senderName}</span>
                </div>
                <div className="mt-1 text-sm font-medium text-slate-100">{m.title}</div>
                {m.fileName && (
                  <div className="mt-0.5 inline-flex items-center gap-1 text-xs text-cyan-300/90">
                    <FileUp className="h-3.5 w-3.5" />
                    {m.fileName}
                  </div>
                )}
              </div>
              <div className="tabular-nums text-xs text-slate-500">
                {new Date(m.createdAt).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' })}
              </div>
            </div>
          ))}
        </div>
      </SpotlightCard>

      {/* Spodní akční tlačítko Kancelář */}
      <motion.button
        whileHover={{ scale: 1.01 }}
        whileTap={{ scale: 0.98 }}
        type="button"
        onClick={() => onOpenOffice('office')}
        className="flex w-full items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-indigo-600 to-indigo-500 px-6 py-4 text-base font-semibold text-white shadow-xl shadow-indigo-600/25 transition hover:from-indigo-500 hover:to-cyan-500"
      >
        <Building2 className="h-5 w-5" />
        Kancelář
      </motion.button>
    </div>
  );
}
