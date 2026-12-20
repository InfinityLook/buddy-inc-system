export type GitHubTransportMode = 'pat' | 'supabase-proxy';

export interface GitHubAuthConfig {
  mode: GitHubTransportMode;
  token?: string; // Fine-grained PAT (pouze pro lokální režim 'pat')
  proxyUrl?: string; // Budoucí Supabase Edge Function endpoint
  proxyAuthToken?: string;
}

export interface GitHubRepo {
  id: number;
  name: string;
  fullName: string;
  private: boolean;
  defaultBranch: string;
  permissions?: {
    pull?: boolean;
    push?: boolean;
    admin?: boolean;
  };
}

export interface GitHubBranch {
  name: string;
  commitSha: string;
  protected: boolean;
}

export interface GitHubTreeEntry {
  path: string;
  mode: string;
  type: 'blob' | 'tree';
  sha: string;
  size?: number;
}

export interface GitHubFileContent {
  path: string;
  sha: string;
  content: string;
  encoding: 'utf-8';
  size: number;
}

export interface GitHubRateLimit {
  remaining: number | null;
  limit: number | null;
  resetAt: string | null;
}

export interface CommitFileInput {
  owner: string;
  repo: string;
  branch: string;
  path: string;
  content: string;
  message: string;
  sha?: string; // Povinné při přepisu existujícího souboru
  allowProtectedBranch?: boolean;
}

export interface CommitFileResult {
  commitSha: string;
  fileSha: string;
  htmlUrl?: string;
}

export interface DiffLine {
  type: 'context' | 'add' | 'remove';
  lineNumberOld?: number;
  lineNumberNew?: number;
  text: string;
}

const GITHUB_API_BASE = 'https://api.github.com';

function decodeBase64Utf8(base64: string): string {
  const clean = base64.replace(/\n/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

function encodeBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Jednoduchý řádkový diff (LCS-lite přes řádky) pro kontrolu před commitem.
 */
export function computeLineDiff(oldText: string, newText: string): DiffLine[] {
  const oldLines = oldText.split('\n');
  const newLines = newText.split('\n');
  const result: DiffLine[] = [];

  let i = 0;
  let j = 0;
  while (i < oldLines.length || j < newLines.length) {
    const o = oldLines[i];
    const n = newLines[j];

    if (o === n) {
      result.push({ type: 'context', lineNumberOld: i + 1, lineNumberNew: j + 1, text: o ?? '' });
      i += 1;
      j += 1;
    } else if (n !== undefined && !oldLines.slice(i + 1, i + 8).includes(n)) {
      result.push({ type: 'add', lineNumberNew: j + 1, text: n });
      j += 1;
    } else if (o !== undefined) {
      result.push({ type: 'remove', lineNumberOld: i + 1, text: o });
      i += 1;
    } else {
      result.push({ type: 'add', lineNumberNew: j + 1, text: n ?? '' });
      j += 1;
    }
  }

  return result;
}

/**
 * Základní sken tajemství před commitem (klíče/tokeny/private keys).
 */
export function scanForSecrets(content: string): string[] {
  const patterns: Array<{ label: string; regex: RegExp }> = [
    { label: 'GitHub PAT', regex: /\b(ghp_|github_pat_)[A-Za-z0-9_]{10,}\b/ },
    { label: 'OpenAI / API klíč', regex: /\bsk-[A-Za-z0-9]{20,}\b/ },
    { label: 'Private Key', regex: /-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
    { label: 'Bearer / Secret assignment', regex: /(api_key|secret_key|service_role_key)\s*[:=]\s*['"][^'"]{12,}['"]/i }
  ];

  return patterns.filter((p) => p.regex.test(content)).map((p) => p.label);
}

export class GitHubClient {
  private rateLimit: GitHubRateLimit = { remaining: null, limit: null, resetAt: null };

  constructor(private readonly config: GitHubAuthConfig) {}

  getRateLimit(): GitHubRateLimit {
    return this.rateLimit;
  }

  private updateRateLimit(headers: Headers): void {
    const remaining = headers.get('x-ratelimit-remaining');
    const limit = headers.get('x-ratelimit-limit');
    const reset = headers.get('x-ratelimit-reset');
    this.rateLimit = {
      remaining: remaining ? Number(remaining) : null,
      limit: limit ? Number(limit) : null,
      resetAt: reset ? new Date(Number(reset) * 1000).toISOString() : null
    };
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    if (this.config.mode === 'supabase-proxy') {
      if (!this.config.proxyUrl) {
        throw new Error('Chybí URL Supabase Edge Function proxy.');
      }
      const res = await fetch(this.config.proxyUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(this.config.proxyAuthToken
            ? { Authorization: `Bearer ${this.config.proxyAuthToken}` }
            : {})
        },
        body: JSON.stringify({ path, method: init?.method ?? 'GET', body: init?.body })
      });
      if (!res.ok) {
        throw new Error(`Proxy chyba (${res.status}): ${await res.text()}`);
      }
      return (await res.json()) as T;
    }

    if (!this.config.token?.trim()) {
      throw new Error('Není nastaven lokální GitHub PAT token.');
    }

    const res = await fetch(`${GITHUB_API_BASE}${path}`, {
      ...init,
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        Authorization: `Bearer ${this.config.token.trim()}`,
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(init?.headers ?? {})
      }
    });

    this.updateRateLimit(res.headers);

    if (!res.ok) {
      const errorText = await res.text();
      if (res.status === 401) throw new Error('GitHub PAT je neplatný nebo expiroval (401).');
      if (res.status === 403) throw new Error('Nedostatečná práva PAT nebo překročen rate limit (403).');
      if (res.status === 409) throw new Error('Konflikt revize (SHA nesedí). Obnov soubor před commitem (409).');
      throw new Error(`GitHub API chyba (${res.status}): ${errorText}`);
    }

    return (await res.json()) as T;
  }

  async listRepos(): Promise<GitHubRepo[]> {
    const raw = await this.request<
      Array<{
        id: number;
        name: string;
        full_name: string;
        private: boolean;
        default_branch: string;
        permissions?: { pull?: boolean; push?: boolean; admin?: boolean };
      }>
    >('/user/repos?sort=updated&per_page=50');

    return raw.map((r) => ({
      id: r.id,
      name: r.name,
      fullName: r.full_name,
      private: r.private,
      defaultBranch: r.default_branch,
      permissions: r.permissions
    }));
  }

  async listBranches(owner: string, repo: string): Promise<GitHubBranch[]> {
    const raw = await this.request<
      Array<{ name: string; protected: boolean; commit: { sha: string } }>
    >(`/repos/${owner}/${repo}/branches?per_page=50`);

    return raw.map((b) => ({
      name: b.name,
      commitSha: b.commit.sha,
      protected: b.protected
    }));
  }

  async getTree(owner: string, repo: string, branch: string): Promise<GitHubTreeEntry[]> {
    const raw = await this.request<{ tree: GitHubTreeEntry[] }>(
      `/repos/${owner}/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`
    );
    return raw.tree ?? [];
  }

  async getFile(owner: string, repo: string, path: string, branch: string): Promise<GitHubFileContent> {
    const encodedPath = path
      .split('/')
      .map(encodeURIComponent)
      .join('/');
    const raw = await this.request<{
      path: string;
      sha: string;
      content: string;
      size: number;
    }>(`/repos/${owner}/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`);

    return {
      path: raw.path,
      sha: raw.sha,
      content: decodeBase64Utf8(raw.content),
      encoding: 'utf-8',
      size: raw.size
    };
  }

  async commitFile(input: CommitFileInput): Promise<CommitFileResult> {
    const isProtectedMain =
      (input.branch === 'main' || input.branch === 'master') && !input.allowProtectedBranch;
    if (isProtectedMain) {
      throw new Error(
        `Přímý zápis do větve "${input.branch}" je zablokován. Vytvoř feature větev nebo povol přepis.`
      );
    }

    const secrets = scanForSecrets(input.content);
    if (secrets.length > 0) {
      throw new Error(`Commit zablokován – detekováno možné tajemství: ${secrets.join(', ')}.`);
    }

    const encodedPath = input.path
      .split('/')
      .map(encodeURIComponent)
      .join('/');

    const raw = await this.request<{
      commit: { sha: string; html_url?: string };
      content: { sha: string };
    }>(`/repos/${input.owner}/${input.repo}/contents/${encodedPath}`, {
      method: 'PUT',
      body: JSON.stringify({
        message: input.message.trim(),
        content: encodeBase64Utf8(input.content),
        branch: input.branch,
        ...(input.sha ? { sha: input.sha } : {})
      })
    });

    return {
      commitSha: raw.commit.sha,
      fileSha: raw.content.sha,
      htmlUrl: raw.commit.html_url
    };
  }
}
