import { RankDefinition, RankId } from '../core/types/user';

export const BASE_RANKS: RankDefinition[] = [
  { id: 'vedeni', label: 'Vedení', tier: 1, accentColor: '#F59E0B' },
  { id: 'manazer', label: 'Manažer', tier: 2, accentColor: '#8B5CF6' },
  { id: 'vedouci_oddeleni', label: 'Vedoucí Oddělení', tier: 3, accentColor: '#3B82F6' },
  { id: 'vedouci', label: 'Vedoucí', tier: 4, accentColor: '#06B6D4' },
  { id: 'ucetni', label: 'Účetní', tier: 5, accentColor: '#10B981' },
  { id: 'developer', label: 'Developer', tier: 5, accentColor: '#10B981' },
  { id: 'marketing', label: 'Marketing', tier: 5, accentColor: '#10B981' },
  { id: 'tester', label: 'Tester', tier: 5, accentColor: '#10B981' },
  { id: 'it_specialista', label: 'IT specialista', tier: 5, accentColor: '#10B981' },
  { id: 'eshop', label: 'E-shop', tier: 5, accentColor: '#10B981' },
  { id: 'podpora', label: 'Podpora', tier: 5, accentColor: '#10B981' }
];

export const DEPARTMENTS = [
  'Vedení',
  'Management',
  'Marketing',
  'Finance',
  'Vývoj',
  'IT & Podpora',
  'E-shop'
] as const;

export function canCreateStaffRank(rankId: RankId): boolean {
  return rankId === 'vedeni' || rankId === 'manazer';
}

export function canAccessAdminPanel(rankId: RankId): boolean {
  return rankId === 'vedeni' || rankId === 'manazer';
}
