import { canAccessAdminPanel } from '../../config/ranks';
import { RankId, UserProfile } from '../types/user';

export interface AiReply {
  text: string;
  scope: 'admin' | 'staff';
}

const API_KEY_STORAGE = 'buddy_ai_api_key_v1';

export function getSavedAiKey(): string {
  try {
    return localStorage.getItem(API_KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

export function saveAiKey(key: string): void {
  try {
    localStorage.setItem(API_KEY_STORAGE, key.trim());
  } catch {
    // ignore storage errors
  }
}

function getMockReply(prompt: string, user: UserProfile, messageCount: number): AiReply {
  const isAdmin = canAccessAdminPanel(user.rankId);
  const q = prompt.toLowerCase();

  if (q.includes('rank') || q.includes('oprávnění') || q.includes('opravneni')) {
    return {
      scope: isAdmin ? 'admin' : 'staff',
      text: isAdmin
        ? `Jako ${user.rankId} máš plný přístup ke správě firmy, kontrole korespondence (${messageCount} zpráv) a tvorbě nových řadových ranků.`
        : `Tvůj aktuální rank je ${user.rankId}. Pomůžu ti s poznámkami a odesláním korespondence do Vedení, ale správu ranků má pouze Vedení a Manažer.`
    };
  }

  if (q.includes('korespondenc') || q.includes('zpráv') || q.includes('zprav')) {
    return {
      scope: isAdmin ? 'admin' : 'staff',
      text: isAdmin
        ? `V korespondenci pro Vedení je aktuálně ${messageCount} záznamů. Můžeš je otevřít přes pravé čtvercové tlačítko Korespondence.`
        : `Chceš poslat podklad Vedení? Klikni na pravé čtvercové tlačítko Korespondence, vyber své oddělení a zprávu odešli.`
    };
  }

  if (q.includes('poznámk') || q.includes('poznamk')) {
    return {
      scope: isAdmin ? 'admin' : 'staff',
      text: 'Rychlé poznámky najdeš pod levým čtvercovým tlačítkem. Ukládají se lokálně v zařízení, později je napojíme na Supabase.'
    };
  }

  return {
    scope: isAdmin ? 'admin' : 'staff',
    text: isAdmin
      ? `Rozumím (${user.fullName}). Pracuji v demo režimu s oprávněním Vedení. Až v budoucnu zadáš free API klíč, odpovím na cokoliv v reálném čase.`
      : `Rozumím (${user.fullName}). Pracuji v demo režimu pro řadový rank (${user.rankId}). Pomůžu ti s poznámkami nebo odesláním korespondence.`
  };
}

export async function askBuddyAi(
  prompt: string,
  user: UserProfile,
  messageCount: number,
  rankId: RankId
): Promise<AiReply> {
  // Bezpečnostní pojistka – později zde voláme Gemini/Groq API nebo Supabase Edge Function
  await new Promise((r) => setTimeout(r, 420));
  return getMockReply(prompt, { ...user, rankId }, messageCount);
}
