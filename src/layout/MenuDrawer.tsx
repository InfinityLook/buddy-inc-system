import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { NavItem, RouteId } from '../config/navigation';

interface MenuDrawerProps {
  open: boolean;
  side: 'left' | 'right';
  title: string;
  items: NavItem[];
  activeRoute: RouteId;
  canAccessAdmin: boolean;
  onSelect: (route: RouteId) => void;
  onClose: () => void;
}

export function MenuDrawer({
  open,
  side,
  title,
  items,
  activeRoute,
  canAccessAdmin,
  onSelect,
  onClose
}: MenuDrawerProps) {
  const visibleItems = items.filter((item) => !item.requiresAdmin || canAccessAdmin);

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
          />
          <motion.aside
            initial={{ x: side === 'left' ? '-100%' : '100%', opacity: 0.7 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: side === 'left' ? '-100%' : '100%', opacity: 0.7 }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            className={`fixed top-14 z-50 h-[calc(100vh-3.5rem)] w-72 max-w-[85vw] border-white/10 bg-[#141824]/95 p-4 backdrop-blur-2xl ${
              side === 'left' ? 'left-0 border-r' : 'right-0 border-l'
            }`}
          >
            <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-3">
              <span className="text-xs font-semibold uppercase tracking-widest text-slate-400">
                {title}
              </span>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="space-y-1.5">
              {visibleItems.map((item) => {
                const active = activeRoute === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelect(item.id);
                      onClose();
                    }}
                    className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition active:scale-[0.99] ${
                      active
                        ? 'border-indigo-400/40 bg-indigo-500/15 text-white'
                        : 'border-transparent text-slate-300 hover:border-white/10 hover:bg-white/[0.04]'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-medium">{item.label}</div>
                      {item.subtitle && (
                        <div className="text-[11px] text-slate-400">{item.subtitle}</div>
                      )}
                    </div>
                    {item.standby && (
                      <span className="rounded-md bg-white/5 px-1.5 py-0.5 text-[10px] text-slate-400">
                        SOON
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
