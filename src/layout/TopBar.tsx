import { MoreVertical, Square } from 'lucide-react';

interface TopBarProps {
  onToggleLeftMenu: () => void;
  onToggleRightMenu: () => void;
  leftActive: boolean;
  rightActive: boolean;
}

export function TopBar({
  onToggleLeftMenu,
  onToggleRightMenu,
  leftActive,
  rightActive
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-40 h-14 border-b border-white/10 bg-[#141824]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-full max-w-6xl items-center justify-between px-3 sm:px-6">
        <button
          type="button"
          onClick={onToggleLeftMenu}
          aria-label="Otevřít firemní menu"
          className={`flex h-10 w-10 items-center justify-center rounded-xl border transition active:scale-95 ${
            leftActive
              ? 'border-indigo-400/50 bg-indigo-500/20 text-indigo-200'
              : 'border-white/10 bg-white/[0.03] text-slate-200 hover:bg-white/[0.08]'
          }`}
        >
          <Square className="h-4 w-4" />
        </button>

        <div className="text-sm font-semibold tracking-wider text-slate-100 sm:text-base">
          Buddy Inc System
        </div>

        <button
          type="button"
          onClick={onToggleRightMenu}
          aria-label="Otevřít osobní menu"
          className={`flex h-10 w-10 items-center justify-center rounded-xl border transition active:scale-95 ${
            rightActive
              ? 'border-indigo-400/50 bg-indigo-500/20 text-indigo-200'
              : 'border-white/10 bg-white/[0.03] text-slate-200 hover:bg-white/[0.08]'
          }`}
        >
          <MoreVertical className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}
