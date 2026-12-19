import { AppDataClient } from './client';

const notConnected = (method: string) => () =>
  Promise.reject(new Error(`Supabase adaptér ještě není napojen (${method}). Přepněte VITE_DATA_PROVIDER=mock.`));

export const supabaseClient: AppDataClient = {
  getCurrentUser: notConnected('getCurrentUser'),
  listRanks: notConnected('listRanks'),
  createStaffRank: notConnected('createStaffRank'),
  assignUserRank: notConnected('assignUserRank'),
  listMessages: notConnected('listMessages'),
  sendMessage: notConnected('sendMessage')
};
