import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Building2, FileUp, Mail, Mic, Plus, Send, StickyNote, Trash2, Volume2, X } from 'lucide-react';
import { RouteId } from '../../config/navigation';
import { DEPARTMENTS } from '../../config/ranks';
import { useAuth } from '../../core/auth/AuthContext';
import { apiClient } from '../../core/api/client';
import { askBuddyAi } from '../../core/ai/aiService';
import { DispatchMessage } from '../../core/types/message';
import { RankBadge } from '../../design-system/components/RankBadge';
import { SpotlightCard } from '../../design-system/surfaces/SpotlightCard';

interface DashboardPageProps {
  onOpenOffice: (route: RouteId) => void;
}

interface QuickNote {
  id: string;
  text: string;
  createdAt: string;
}

type PanelMode = 'none' | 'notes' | 'correspondence' | 'ai';
type VoiceState = 'idle' | 'thinking' | 'speaking';

const NOTES_STORAGE_KEY = 'buddy_quick_notes_v1';

function readNotes(): QuickNote[] {
  try {
    const raw = localStorage.getItem(NOTES_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as QuickNote[]) : [];
  } catch {
    return [];
  }
}

function speakCzech(text: string, onEnd: () => void) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onEnd();
    return;
  }
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = 'cs-CZ';
  utter.rate = 1.03;
  utter.onend = onEnd;
  utter.onerror = onEnd;
  window.speechSynthesis.speak(utter);
}

export function DashboardPage({ onOpenOffice }: DashboardPageProps) {
  const { user, ranks } = useAuth();
  const [activePanel, setActivePanel] = useState<PanelMode>('none');

  // Korespondence
  const [messages, setMessages] = useState<DispatchMessage[]>([]);
  const [fromDept, setFromDept] = useState<string>('Marketing');
  const [title, setTitle] = useState('');
  const [fileName, setFileName] = useState('');
  const [sending, setSending] = useState(false);

  // Poznámky
  const [notes, setNotes] = useState<QuickNote[]>(() => readNotes());
  const [noteInput, setNoteInput] = useState('');

  // AI vlnka
  const [voiceState, setVoiceState] = useState<VoiceState>('idle');
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiReply, setAiReply] = useState<string>(
    'Klikni na vlnku nebo napiš dotaz. Pomůžu ti podle oprávnění tvého ranku.'
  );
  const inputRef = useRef<HTMLInputElement>(null);

  const currentRank = ranks.find((r) => r.id === user.rankId) ?? ranks[0];
  const accent = currentRank?.accentColor ?? '#4F46E5';

  const loadMessages = async () => {
    const list = await apiClient.listMessages();
    setMessages(list);
  };

  useEffect(() => {
    loadMessages().catch(() => {});
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notes));
    } catch {
      // ignore
    }
  }, [notes]);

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

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim()) return;
    const next: QuickNote = {
      id: crypto.randomUUID(),
      text: noteInput.trim(),
      createdAt: new Date().toISOString()
    };
    setNotes((prev) => [next, ...prev]);
    setNoteInput('');
  };

  const handleDeleteNote = (id: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
  };

  const handleAskAi = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const prompt = aiPrompt.trim() || 'Co mám za oprávnění?';
    setActivePanel('ai');
    setVoiceState('thinking');
    setAiPrompt('');
    try {
      const res = await askBuddyAi(prompt, user, messages.length, user.rankId);
      setAiReply(res.text);
      setVoiceState('speaking');
      speakCzech(res.text, () => setVoiceState('idle'));
    } catch {
      setAiReply('Nepodařilo se získat odpověď AI asistenta.');
      setVoiceState('idle');
    }
  };

  const togglePanel = (mode: PanelMode) => {
    setActivePanel((prev) => (prev === mode ? 'none' : mode));
    if (mode === 'ai') {
      setTimeout(() => inputRef.current?.focus(), 120);
    }
  };

  const waveBars = [0.4, 0.8, 1.0, 0.65, 0.9, 0.5];

  return (
    <div className="space-y-6 pb-8">
      {/* Horní karta identity */}
      <SpotlightCard glowColor={`${accent}33`} className="p-5 sm:p-6">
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

      {/* 3-sloupcové ovládání: Poznámky | AI Vlnka | Korespondence */}
      <div className="grid grid-cols-3 items-center gap-3 sm:gap-5">
        {/* Vlevo: Čtvercové tlačítko Poznámky */}
        <motion.button
          whileTap={{ scale: 0.96 }}
          type="button"
          onClick={() => togglePanel('notes')}
          className={`group flex aspect-square max-h-28 w-full flex-col items-center justify-center gap-2 justify-self-start rounded-2xl border p-3 transition sm:aspect-auto sm:h-28 sm:max-w-[160px] ${
            activePanel === 'notes'
              ? 'border-amber-400/50 bg-amber-500/15 text-amber-200 shadow-lg shadow-amber-500/10'
              : 'border-white/10 bg-[#1A1D27]/80 text-slate-200 hover:border-white/25 hover:bg-white/[0.06]'
          }`}
        >
          <StickyNote className="h-6 w-6 text-amber-300 transition group-hover:scale-110" />
          <span className="text-xs font-semibold sm:text-sm">Poznámky</span>
          <span className="tabular-nums text-[10px] text-slate-400">{notes.length}</span>
        </motion.button>

        {/* Uprostřed: Pulzující AI vlnka */}
        <div className="flex flex-col items-center justify-center">
          <motion.button
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.94 }}
            type="button"
            onClick={() => togglePanel('ai')}
            aria-label="Otevřít AI asistenta"
            style={{
              boxShadow:
                voiceState === 'speaking'
                  ? `0 0 38px ${accent}77`
                  : `0 0 18px ${accent}33`
            }}
            className="relative flex h-24 w-24 items-center justify-center rounded-full border border-white/15 bg-[#141824]/90 backdrop-blur-xl transition sm:h-28 sm:w-28"
          >
            <motion.div
              animate={{
                scale: voiceState === 'speaking' ? [1, 1.18, 1] : [1, 1.06, 1],
                opacity: voiceState === 'speaking' ? [0.45, 0.85, 0.45] : [0.18, 0.35, 0.18]
              }}
              transition={{ duration: voiceState === 'speaking' ? 0.9 : 2.8, repeat: Infinity }}
              style={{ backgroundColor: accent }}
              className="absolute inset-0 rounded-full blur-xl"
            />
            <div className="relative flex items-center gap-1.5">
              {waveBars.map((h, i) => (
                <motion.span
                  key={i}
                  animate={{
                    scaleY:
                      voiceState === 'speaking'
                        ? [0.35, h * 1.45, 0.45]
                        : voiceState === 'thinking'
                          ? [0.3, 0.7, 0.3]
                          : [0.3, h * 0.65, 0.3]
                  }}
                  transition={{
                    duration: voiceState === 'speaking' ? 0.45 : 1.6,
                    repeat: Infinity,
                    delay: i * 0.09,
                    ease: 'easeInOut'
                  }}
                  style={{ backgroundColor: accent }}
                  className="h-9 w-1.5 origin-center rounded-full"
                />
              ))}
            </div>
          </motion.button>
          <span className="mt-2 text-[11px] font-medium tracking-wide text-slate-400">
            {voiceState === 'speaking'
              ? 'AI mluví…'
              : voiceState === 'thinking'
                ? 'Přemýšlím…'
                : 'AI Asistent'}
          </span>
        </div>

        {/* Vpravo: Čtvercové tlačítko Korespondence */}
        <motion.button
          whileTap={{ scale: 0.96 }}
          type="button"
          onClick={() => togglePanel('correspondence')}
          className={`group flex aspect-square max-h-28 w-full flex-col items-center justify-center gap-2 justify-self-end rounded-2xl border p-3 transition sm:aspect-auto sm:h-28 sm:max-w-[160px] ${
            activePanel === 'correspondence'
              ? 'border-indigo-400/50 bg-indigo-500/20 text-indigo-100 shadow-lg shadow-indigo-500/10'
              : 'border-white/10 bg-[#1A1D27]/80 text-slate-200 hover:border-white/25 hover:bg-white/[0.06]'
          }`}
        >
          <Mail className="h-6 w-6 text-indigo-300 transition group-hover:scale-110" />
          <span className="text-xs font-semibold sm:text-sm">Korespondence</span>
          <span className="tabular-nums text-[10px] text-slate-400">{messages.length}</span>
        </motion.button>
      </div>

      {/* Rozbalovací panel podle výběru */}
      <AnimatePresence mode="wait">
        {activePanel === 'notes' && (
          <motion.div
            key="notes"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
          >
            <SpotlightCard className="p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-semibold text-white">Rychlé poznámky</h2>
                <button
                  type="button"
                  onClick={() => setActivePanel('none')}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <form onSubmit={handleAddNote} className="flex gap-2">
                <input
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Napsat rychlou poznámku…"
                  className="flex-1 rounded-xl border border-white/10 bg-[#0F1117]/80 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-amber-400"
                />
                <button
                  type="submit"
                  className="flex items-center gap-1.5 rounded-xl bg-amber-500/20 px-4 py-2.5 text-sm font-medium text-amber-200 transition hover:bg-amber-500/30"
                >
                  <Plus className="h-4 w-4" />
                  Přidat
                </button>
              </form>
              <div className="mt-4 max-h-56 space-y-2 overflow-y-auto pr-1">
                {notes.length === 0 ? (
                  <p className="text-xs text-slate-500">Zatím tu nemáš žádné poznámky.</p>
                ) : (
                  notes.map((n) => (
                    <div
                      key={n.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0F1117]/60 px-3.5 py-2.5"
                    >
                      <span className="text-sm text-slate-200">{n.text}</span>
                      <button
                        type="button"
                        onClick={() => handleDeleteNote(n.id)}
                        className="text-slate-500 transition hover:text-rose-400"
                        aria-label="Smazat poznámku"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </SpotlightCard>
          </motion.div>
        )}

        {activePanel === 'correspondence' && (
          <motion.div
            key="correspondence"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
          >
            <SpotlightCard className="p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-white">Korespondence pro Vedení</h2>
                  <p className="text-xs text-slate-400">
                    Oddělení (např. Marketing, Finance) mohou poslat podklady vedení
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePanel('none')}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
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
          </motion.div>
        )}

        {activePanel === 'ai' && (
          <motion.div
            key="ai"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ type: 'spring', stiffness: 360, damping: 30 }}
          >
            <SpotlightCard glowColor={`${accent}44`} className="p-5 sm:p-6">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Volume2 className="h-4 w-4 text-cyan-300" />
                  <h2 className="text-base font-semibold text-white">AI Asistent (mock režim)</h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    window.speechSynthesis?.cancel();
                    setVoiceState('idle');
                    setActivePanel('none');
                  }}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="rounded-xl border border-white/10 bg-[#0F1117]/70 p-3.5 text-sm leading-relaxed text-slate-200">
                {aiReply}
              </p>
              <form onSubmit={handleAskAi} className="mt-3 flex gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="Zeptej se např. na ranky nebo korespondenci…"
                  className="flex-1 rounded-xl border border-white/10 bg-[#0F1117]/80 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-400"
                />
                <button
                  type="submit"
                  className="flex items-center gap-1.5 rounded-xl bg-cyan-500/20 px-4 py-2.5 text-sm font-medium text-cyan-200 transition hover:bg-cyan-500/30"
                >
                  <Mic className="h-4 w-4" />
                  Zeptat se
                </button>
              </form>
            </SpotlightCard>
          </motion.div>
        )}
      </AnimatePresence>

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
