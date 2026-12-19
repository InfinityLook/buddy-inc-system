import { motion } from 'framer-motion';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../core/auth/AuthContext';
import { AmbientMesh } from '../../design-system/surfaces/AmbientMesh';

export function LoginScreen() {
  const { loginMock, isBooting } = useAuth();

  return (
    <div className="relative flex min-h-screen items-center justify-center px-4">
      <AmbientMesh accentColor="#4F46E5" />
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 300, damping: 26 }}
        className="relative w-full max-w-md overflow-hidden rounded-3xl border border-white/10 bg-[#1A1D27]/85 p-8 text-center shadow-2xl backdrop-blur-2xl"
      >
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-indigo-400/60 to-transparent" />
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-indigo-400/30 bg-indigo-500/15 text-indigo-300">
          <ShieldCheck className="h-7 w-7" />
        </div>
        <div className="text-xs font-semibold uppercase tracking-[0.22em] text-indigo-300/90">
          MOCK MODE // MVP
        </div>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-white">Buddy Inc System</h1>
        <p className="mt-2 text-sm text-slate-400">
          Provizorní přihlášení pro testování funkcí. Plný login a Supabase napojíme později.
        </p>

        <motion.button
          whileHover={{ scale: 1.015 }}
          whileTap={{ scale: 0.97 }}
          type="button"
          disabled={isBooting}
          onClick={loginMock}
          className="mt-7 flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/30 transition hover:bg-indigo-500 disabled:opacity-60"
        >
          {isBooting ? 'Spouštím systém…' : 'Login'}
          <ArrowRight className="h-4 w-4" />
        </motion.button>
      </motion.div>
    </div>
  );
}
