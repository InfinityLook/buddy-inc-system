import React, { useState } from 'react';
import { LEFT_COMPANY_MENU, RIGHT_USER_MENU, RouteId } from '../config/navigation';
import { canAccessAdminPanel } from '../config/ranks';
import { useAuth } from '../core/auth/AuthContext';
import { AmbientMesh } from '../design-system/surfaces/AmbientMesh';
import { TopBar } from './TopBar';
import { MenuDrawer } from './MenuDrawer';

interface AppShellProps {
  activeRoute: RouteId;
  onNavigate: (route: RouteId) => void;
  children: React.ReactNode;
}

export function AppShell({ activeRoute, onNavigate, children }: AppShellProps) {
  const { user, ranks } = useAuth();
  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);

  const rankDef = ranks.find((r) => r.id === user.rankId) ?? ranks[0];
  const adminAllowed = canAccessAdminPanel(user.rankId);

  return (
    <div className="relative min-h-screen text-slate-100">
      <AmbientMesh accentColor={rankDef?.accentColor} />
      <TopBar
        leftActive={leftOpen}
        rightActive={rightOpen}
        onToggleLeftMenu={() => {
          setRightOpen(false);
          setLeftOpen((v) => !v);
        }}
        onToggleRightMenu={() => {
          setLeftOpen(false);
          setRightOpen((v) => !v);
        }}
      />

      <MenuDrawer
        open={leftOpen}
        side="left"
        title="Firemní navigace"
        items={LEFT_COMPANY_MENU}
        activeRoute={activeRoute}
        canAccessAdmin={adminAllowed}
        onSelect={onNavigate}
        onClose={() => setLeftOpen(false)}
      />

      <MenuDrawer
        open={rightOpen}
        side="right"
        title="Účet uživatele"
        items={RIGHT_USER_MENU}
        activeRoute={activeRoute}
        canAccessAdmin={adminAllowed}
        onSelect={onNavigate}
        onClose={() => setRightOpen(false)}
      />

      <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
