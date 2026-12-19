export type RouteId =
  | 'login'
  | 'dashboard'
  | 'office'
  | 'messages'
  | 'departments'
  | 'admin'
  | 'account'
  | 'contract'
  | 'training'
  | 'benefits'
  | 'settings';

export interface NavItem {
  id: RouteId;
  label: string;
  subtitle?: string;
  requiresAdmin?: boolean;
  standby?: boolean;
}

export const LEFT_COMPANY_MENU: NavItem[] = [
  { id: 'dashboard', label: 'Přehled', subtitle: 'Účet, poznámky, AI a korespondence' },
  { id: 'office', label: 'Kancelář', subtitle: 'Pracovní prostor', standby: true },
  { id: 'messages', label: 'Korespondence', subtitle: 'Archiv zpráv a podkladů', standby: true },
  { id: 'departments', label: 'Oddělení', subtitle: 'Marketing, Finance, Vedení', standby: true },
  { id: 'admin', label: 'Vedení / Správa', subtitle: 'Ranky a oprávnění', requiresAdmin: true, standby: true }
];

export const RIGHT_USER_MENU: NavItem[] = [
  { id: 'account', label: 'Účet', subtitle: 'Změna údajů a profil', standby: true },
  { id: 'contract', label: 'Smlouva', subtitle: 'HPP, Dohoda, Brigáda, ŽL', standby: true },
  { id: 'training', label: 'Školení', subtitle: 'Certifikace a kurzy', standby: true },
  { id: 'benefits', label: 'Benefity', subtitle: 'Firemní výhody', standby: true },
  { id: 'settings', label: 'Nastavení', subtitle: 'Předvolby aplikace', standby: true }
];
