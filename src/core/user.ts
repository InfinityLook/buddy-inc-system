export type CoreRankId = 'vedeni' | 'manazer' | 'vedouci_oddeleni' | 'vedouci';
export type DefaultStaffRankId =
  | 'ucetni'
  | 'developer'
  | 'marketing'
  | 'tester'
  | 'it_specialista'
  | 'eshop'
  | 'podpora';

export type RankId = CoreRankId | DefaultStaffRankId | (string & {});

export type CooperationType = 'HPP' | 'Dohoda' | 'Brigada' | 'Zivnost';

export interface RankDefinition {
  id: RankId;
  label: string;
  tier: number;
  isCustom?: boolean;
  accentColor: string;
}

export interface UserProfile {
  id: string;
  fullName: string;
  rankId: RankId;
  department: string;
  cooperation: CooperationType;
}
