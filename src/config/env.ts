export type DataProvider = 'mock' | 'supabase';

export const env = {
  dataProvider: ((import.meta.env.VITE_DATA_PROVIDER as DataProvider) || 'mock') as DataProvider,
  authBypass: import.meta.env.PROD ? false : import.meta.env.VITE_AUTH_BYPASS !== 'false',
  supabaseUrl: (import.meta.env.VITE_SUPABASE_URL as string) || '',
  supabaseAnonKey: (import.meta.env.VITE_SUPABASE_ANON_KEY as string) || ''
};
