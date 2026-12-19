import { motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';

interface ModuleStandbyProps {
  title: string;
  subtitle?: string;
}

export function ModuleStandby({ title, subtitle }: ModuleStandbyProps) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 14, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
      className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#1A1D27]/80 p-10 text-center backdrop-blur-xl"
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-indigo-400/50 to-transparent" />
      <div className="mx-auto mb-4 inline-flex items-center gap-2 rounded-full border border-indigo-400/25 bg-indigo-500/10 px-3.5 py-1 text-xs font-medium tracking-wider text-indigo-300">
        <Sparkles className="h-3.5 w-3.5" />
        MODULE // STANDBY
      </div>
      <h2 className="text-2xl font-semibold tracking-tight text-slate-100">{title}</h2>
      {subtitle && <p className="mt-1 text-xs text-slate-400">{subtitle}</p>}
      <div className="mx-auto mt-6 h-1.5 w-48 overflow-hidden rounded-full bg-white/5">
        <div className="shimmer-bar h-full w-1/2 rounded-full bg-gradient-to-r from-indigo-500/20 via-indigo-400/80 to-cyan-400/20" />
      </div>
      <p className="mt-5 text-sm font-medium text-slate-300">Připravuje se</p>
    </motion.section>
  );
}
