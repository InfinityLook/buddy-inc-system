import { Menu, UserCircle2 } from 'lucide-react';

interface TopBarProps {
  title?: string;
  leftActive: boolean;
  rightActive: boolean;
  onToggleLeftMenu: () => void;
  onToggleRightMenu: () => void;
}

export function TopBar({
  title,
  leftActive,
  rightActive,
  onToggleLeftMenu,
  onToggleRightMenu
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0F1117]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
        <button
          type="button"
          onClick={onToggleLeftMenu}
          aria-label="Otevřít firemní menu"
          className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition ${
            leftActive
              ? 'border-indigo-400/60 bg-indigo-500/20 text-white'
              : 'border-white/10 bg-white/5 text-slate-200 hover:border-white/25 hover:bg-white/10'
          }`}
        >
          <Menu className="h-4 w-4 text-indigo-300" />
          <span className="hidden sm:inline">Menu</span>
        </button>

        <div className="truncate px-2 text-sm font-semibold tracking-wide text-white sm:text-base">
          {title ?? 'Buddy Inc System'}
        </div>

        <button
          type="button"
          onClick={onToggleRightMenu}
          aria-label="Otevřít uživatelské menu"
          className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition ${
            rightActive
              ? 'border-cyan-400/60 bg-cyan-500/20 text-white'
              : 'border-white/10 bg-white/5 text-slate-200 hover:border-white/25 hover:bg-white/10'
          }`}
        >
          <span className="hidden sm:inline">Účet</span>
          <UserCircle2 className="h-4 w-4 text-cyan-300" />
        </button>
      </div>
    </header>
  );
}
