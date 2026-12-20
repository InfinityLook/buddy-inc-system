import { canAccessAdminPanel } from '../../config/ranks';
import { RankId } from '../../core/types/user';

export interface OfficeTile {
  id: string;
  label: string;
  adminOnly?: boolean;
  defaultNote: string;
}

export const OFFICE_TILES_4X2: OfficeTile[] = [
  { id: 'tasks', label: 'Úkoly', defaultNote: 'Osobní fronta úkolů pro dnešní směnu.' },
  { id: 'calendar', label: 'Plán', defaultNote: 'Porady, termíny a uzávěrky.' },
  { id: 'files', label: 'Podklady', defaultNote: 'Rozpracované soubory a šablony.' },
  { id: 'briefs', label: 'Zadání', defaultNote: 'Aktivní briefy a instrukce.' },
  { id: 'metrics', label: 'Výkazy', defaultNote: 'Přehled výkonu a odpracovaných hodin.' },
  { id: 'handoff', label: 'Předání', defaultNote: 'Poznámky pro další směnu.' },
  { id: 'audit', label: 'Audit', adminOnly: true, defaultNote: 'Kontrola záznamů a schvalování.' },
  { id: 'ranks', label: 'Ranky', adminOnly: true, defaultNote: 'Správa oprávnění a týmů.' }
];

export function getAccessibleOfficeTiles(rankId: RankId): OfficeTile[] {
  const isAdmin = canAccessAdminPanel(rankId);
  return OFFICE_TILES_4X2.filter((tile) => !tile.adminOnly || isAdmin).slice(0, 8);
}
