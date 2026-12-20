import { canAccessAdminPanel } from '../../config/ranks';
import { RankId, UserProfile } from '../types/user';

export interface AiReply {
  text: string;
  scope: 'admin' | 'staff';
  source: 'gemini' | 'mock';
}

const API_KEY_STORAGE = 'buddy_ai_api_key_v1';
const MODEL_STORAGE = 'buddy_ai_model_v1';
const DEFAULT_MODEL = 'gemini-2.0-flash';

export function getSavedAiKey(): string {
  try {
    return localStorage.getItem(API_KEY_STORAGE) || '';
  } catch {
    return '';
  }
}

export function saveAiKey(key: string): void {
  try {
    const trimmed = key.trim();
    if (trimmed) {
      localStorage.setItem(API_KEY_STORAGE, trimmed);
    } else {
      localStorage.removeItem(API_KEY_STORAGE);
    }
  } catch {
    // ignore storage errors
  }
}

export function getSavedAiModel(): string {
  try {
    return localStorage.getItem(MODEL_STORAGE) || DEFAULT_MODEL;
  } catch {
    return DEFAULT_MODEL;
  }
}

export function saveAiModel(model: string): void {
  try {
    localStorage.setItem(MODEL_STORAGE, model.trim() || DEFAULT_MODEL);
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
      source: 'mock',
      text: isAdmin
        ? `Jako ${user.rankId} máš plný přístup ke správě firmy, kontrole korespondence (${messageCount} zpráv) a tvorbě nových řadových ranků.`
        : `Tvůj aktuální rank je ${user.rankId}. Pomůžu ti s poznámkami a odesláním korespondence do Vedení, ale správu ranků má pouze Vedení a Manažer.`
    };
  }

  if (q.includes('korespondenc') || q.includes('zpráv') || q.includes('zprav')) {
    return {
      scope: isAdmin ? 'admin' : 'staff',
      source: 'mock',
      text: isAdmin
        ? `V korespondenci pro Vedení je aktuálně ${messageCount} záznamů. Můžeš je otevřít přes pravé čtvercové tlačítko Korespondence.`
        : `Chceš poslat podklad Vedení? Klikni na pravé čtvercové tlačítko Korespondence, vyber své oddělení a zprávu odešli.`
    };
  }

  if (q.includes('poznámk') || q.includes('poznamk')) {
    return {
      scope: isAdmin ? 'admin' : 'staff',
      source: 'mock',
      text: 'Rychlé poznámky najdeš pod levým čtvercovým tlačítkem. Ukládají se lokálně v zařízení, později je napojíme na Supabase.'
    };
  }

  return {
    scope: isAdmin ? 'admin' : 'staff',
    source: 'mock',
    text: isAdmin
      ? `Rozumím (${user.fullName}). Běžím v demo režimu s oprávněním Vedení. Vlož v Nastavení svůj bezplatný Gemini API klíč a odpovím naživo.`
      : `Rozumím (${user.fullName}). Běžím v demo režimu pro řadový rank (${user.rankId}). Vlož v Nastavení Gemini API klíč pro živé odpovědi.`
  };
}

export async function askBuddyAi(
  prompt: string,
  user: UserProfile,
  messageCount: number,
  rankId: RankId
): Promise<AiReply> {
  const apiKey = getSavedAiKey();
  const isAdmin = canAccessAdminPanel(rankId);
  const scope: 'admin' | 'staff' = isAdmin ? 'admin' : 'staff';

  if (!apiKey) {
    await new Promise((r) => setTimeout(r, 380));
    return getMockReply(prompt, { ...user, rankId }, messageCount);
  }

  const model = getSavedAiModel();
  const systemInstruction = isAdmin
    ? `Jsi interní AI asistent aplikace Buddy Inc System. Mluvíš česky, stručně, věcně a bez formátování navíc (odpověď se čte i nahlas). Uživatel je ${user.fullName}, oddělení ${user.department}, rank ${rankId} (Vedení / Manažer – má plný přístup ke správě ranků a kontrole korespondence; aktuálně je v korespondenci ${messageCount} zpráv).`
    : `Jsi interní AI asistent aplikace Buddy Inc System. Mluvíš česky, stručně, věcně a bez formátování navíc (odpověď se čte i nahlas). Uživatel je ${user.fullName}, oddělení ${user.department}, řadový rank ${rankId}. Nesmíš mu nabízet ani popisovat administrativní zásahy do ranků nebo cizích účtů – můžeš mu pomáhat s poznámkami a odesláním korespondence Vedení.`;

  try {
    const isBearerKey = apiKey.startsWith('AQ.');
    const endpoint = isBearerKey
      ? `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`
      : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    };
    if (isBearerKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    const response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemInstruction }]
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: prompt }]
          }
        ],
        generationConfig: {
          temperature: 0.6,
          maxOutputTokens: 280
        }
      })
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new Error(`HTTP ${response.status} ${errBody.slice(0, 120)}`);
    }

    const data = await response.json();
    const text =
      data?.candidates?.[0]?.content?.parts
        ?.map((p: { text?: string }) => p.text ?? '')
        .join('')
        .trim() || 'Gemini nevrátil žádný text.';

    return { text, scope, source: 'gemini' };
  } catch (err) {
    console.warn('Gemini API error, fallback to mock:', err);
    return {
      scope,
      source: 'mock',
      text: 'Nepodařilo se spojit s Gemini API. Zkontroluj API klíč nebo připojení v sekci Nastavení.'
    };
  }
}
