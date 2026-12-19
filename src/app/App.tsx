import { useState } from 'react';
import { RouteId } from '../config/navigation';
import { AuthProvider, useAuth } from '../core/auth/AuthContext';
import { AppShell } from '../layout/AppShell';
import { LoginScreen } from '../features/auth/LoginScreen';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { ModuleStandby } from '../design-system/components/ModuleStandby';

const STANDBY_META: Record<Exclude<RouteId, 'login' | 'dashboard'>, { title: string; subtitle: string }> = {
  office: { title: 'Kancelář', subtitle: 'Pracovní modul' },
  messages: { title: 'Zprávy & Dokumenty', subtitle: 'Firemní komunikace' },
  departments: { title: 'Oddělení', subtitle: 'Struktura týmů' },
  admin: { title: 'Vedení / Správa', subtitle: 'Správa ranků a oprávnění' },
  account: { title: 'Účet', subtitle: 'Osobní údaje a profil' },
  contract: { title: 'Smlouva', subtitle: 'Typ spolupráce a dokumenty' },
  training: { title: 'Školení', subtitle: 'Vzdělávání a certifikace' },
  benefits: { title: 'Benefity', subtitle: 'Zaměstnanecké výhody' },
  settings: { title: 'Nastavení', subtitle: 'Systémové předvolby' }
};

function AppContent() {
  const { isAuthenticated } = useAuth();
  const [route, setRoute] = useState<RouteId>('dashboard');

  if (!isAuthenticated) {
    return <LoginScreen />;
  }

  return (
    <AppShell activeRoute={route} onNavigate={setRoute}>
      {route === 'dashboard' ? (
        <DashboardPage onOpenOffice={setRoute} />
      ) : (
        <ModuleStandby
          title={STANDBY_META[route].title}
          subtitle={STANDBY_META[route].subtitle}
        />
      )}
    </AppShell>
  );
}

export function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
