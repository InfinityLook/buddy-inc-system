import { useState } from 'react';
import { RouteId } from '../config/navigation';
import { AuthProvider, useAuth } from '../core/auth/AuthContext';
import { AppShell } from '../layout/AppShell';
import { LoginScreen } from '../features/auth/LoginScreen';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { OfficePage } from '../features/office/OfficePage';
import { SettingsPage } from '../features/settings/SettingsPage';
import { ModuleStandby } from '../design-system/components/ModuleStandby';

type StandbyRouteId = Exclude<RouteId, 'login' | 'dashboard' | 'office' | 'settings'>;

const STANDBY_META: Record<StandbyRouteId, { title: string; subtitle: string }> = {
  messages: { title: 'Korespondence', subtitle: 'Firemní zprávy a dokumenty' },
  departments: { title: 'Oddělení', subtitle: 'Struktura týmů' },
  admin: { title: 'Vedení / Správa', subtitle: 'Správa ranků a oprávnění' },
  account: { title: 'Účet', subtitle: 'Osobní údaje a profil' },
  contract: { title: 'Smlouva', subtitle: 'Typ spolupráce a dokumenty' },
  training: { title: 'Školení', subtitle: 'Vzdělávání a certifikace' },
  benefits: { title: 'Benefity', subtitle: 'Zaměstnanecké výhody' }
};

function AppContent() {
  const { isAuthenticated } = useAuth();
  const [route, setRoute] = useState<RouteId>('dashboard');

  if (!isAuthenticated || route === 'login') {
    return <LoginScreen />;
  }

  const standby = STANDBY_META[route as StandbyRouteId];

  return (
    <AppShell activeRoute={route} onNavigate={setRoute}>
      {route === 'dashboard' ? (
        <DashboardPage onOpenOffice={setRoute} />
      ) : route === 'office' ? (
        <OfficePage />
      ) : route === 'settings' ? (
        <SettingsPage />
      ) : (
        <ModuleStandby title={standby.title} subtitle={standby.subtitle} />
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
