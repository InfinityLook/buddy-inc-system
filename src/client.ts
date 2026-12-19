import { env } from '../../config/env';
import { CooperationType, RankDefinition, RankId, UserProfile } from '../types/user';
import { DispatchMessage, DispatchMessageInput } from '../types/message';
import { mockClient } from './mockClient';
import { supabaseClient } from './supabaseClient';

export interface AppDataClient {
  getCurrentUser(): Promise<UserProfile>;
  listRanks(): Promise<RankDefinition[]>;
  createStaffRank(label: string, accentColor?: string): Promise<RankDefinition>;
  assignUserRank(userId: string, rankId: RankId, cooperation?: CooperationType): Promise<UserProfile>;
  listMessages(): Promise<DispatchMessage[]>;
  sendMessage(input: DispatchMessageInput): Promise<DispatchMessage>;
}

export const apiClient: AppDataClient =
  env.dataProvider === 'supabase' ? supabaseClient : mockClient;
