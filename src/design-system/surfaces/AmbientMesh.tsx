import { motion } from 'framer-motion';

interface AmbientMeshProps {
  accentColor?: string;
}

export function AmbientMesh({ accentColor = '#4F46E5' }: AmbientMeshProps) {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#0F1117]">
      <motion.div
        animate={{ scale: [1, 1.12, 1], opacity: [0.22, 0.34, 0.22] }}
        transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut' }}
        style={{ background: `radial-gradient(circle, ${accentColor}55, transparent 70%)` }}
        className="absolute -left-24 -top-24 h-[420px] w-[420px] rounded-full blur-3xl"
      />
      <motion.div
        animate={{ scale: [1.08, 0.96, 1.08], opacity: [0.16, 0.26, 0.16] }}
        transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute -bottom-32 -right-24 h-[460px] w-[460px] rounded-full bg-cyan-500/20 blur-3xl"
      />
      <div className="noise-overlay absolute inset-0 opacity-60" />
    </div>
  );
}
