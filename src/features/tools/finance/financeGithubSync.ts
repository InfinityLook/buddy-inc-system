import { FinanceSnapshotV1 } from './financeTypes';
import { serializeSnapshotJson } from './financeStorage';
import * as githubVault from '../../../core/github/githubVault';

export interface FinanceGitHubConfig {
  owner: string;
  repo: string;
  branch: string;
  pathPrefix: string; // např. "snapshots"
  token?: string; // volitelný fallback, primárně se bere z githubVault.ts
}

export interface CommitSnapshotResult {
  path: string;
  commitSha: string | null;
  htmlUrl: string | null;
}

type VaultModule = Record<string, unknown>;

function resolveTokenFromVault(fallbackToken?: string): string {
  const vault = githubVault as unknown as VaultModule;

  const candidateGetters = [
    'getGitHubToken',
    'loadGitHubToken',
    'readGitHubToken',
    'getVaultToken',
    'getToken'
  ];

  for (const fnName of candidateGetters) {
    const fn = vault[fnName];
    if (typeof fn === 'function') {
      const value = (fn as () => unknown)();
      if (typeof value === 'string' && value.trim()) {
        return value.trim();
      }
    }
  }

  const candidateVaultGetters = ['loadGithubVault', 'loadGitHubVault', 'getVaultConfig', 'readVault'];
  for (const fnName of candidateVaultGetters) {
    const fn = vault[fnName];
    if (typeof fn === 'function') {
      const record = (fn as () => unknown)();
      if (record && typeof record === 'object') {
        const obj = record as Record<string, unknown>;
        const tokenVal = obj.token ?? obj.pat ?? obj.accessToken;
        if (typeof tokenVal === 'string' && tokenVal.trim()) {
          return tokenVal.trim();
        }
      }
    }
  }

  const fallback = fallbackToken?.trim();
  if (fallback) {
    return fallback;
  }

  throw new Error(
    'GitHub PAT token nebyl nalezen v githubVault.ts. Ulož token do trezoru před commitem snapshotu.'
  );
}

function encodeBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export async function commitFinanceSnapshotToGitHub(
  snapshot: FinanceSnapshotV1,
  config: FinanceGitHubConfig,
  actorName: string
): Promise<CommitSnapshotResult> {
  const owner = config.owner.trim();
  const repo = config.repo.trim();
  const branch = config.branch.trim() || 'main';
  const token = resolveTokenFromVault(config.token);

  if (!owner || !repo) {
    throw new Error('Chybí owner nebo repo pro GitHub commit.');
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const prefix = config.pathPrefix.replace(/^\/+|\/+$/g, '') || 'finance-snapshots';
  const path = `${prefix}/snapshot-${stamp}.json`;

  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json'
  };

  const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${path}`;

  // 1. Ověření, zda soubor už existuje (kvůli sha)
  let existingSha: string | undefined;
  const getRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, { headers });
  if (getRes.ok) {
    const existing = (await getRes.json()) as { sha?: string };
    existingSha = existing.sha;
  } else if (getRes.status !== 404) {
    throw new Error(`GitHub GET selhal (${getRes.status}).`);
  }

  // 2. Commit souboru
  const contentJson = serializeSnapshotJson(snapshot);
  const body = {
    message: `chore(finance): snapshot ${snapshot.exportedAt.slice(0, 19)} by ${actorName}`,
    content: encodeBase64Utf8(contentJson),
    branch,
    ...(existingSha ? { sha: existingSha } : {})
  };

  const putRes = await fetch(apiUrl, {
    method: 'PUT',
    headers,
    body: JSON.stringify(body)
  });

  if (!putRes.ok) {
    const errText = await putRes.text();
    throw new Error(`GitHub commit selhal (${putRes.status}): ${errText.slice(0, 180)}`);
  }

  const data = (await putRes.json()) as {
    commit?: { sha?: string; html_url?: string };
    content?: { html_url?: string };
  };

  return {
    path,
    commitSha: data.commit?.sha ?? null,
    htmlUrl: data.content?.html_url ?? data.commit?.html_url ?? null
  };
}
