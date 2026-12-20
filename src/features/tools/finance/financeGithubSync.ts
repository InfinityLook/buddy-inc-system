import { FinanceSnapshotV1 } from './financeTypes';
import { serializeSnapshotJson } from './financeStorage';

export interface FinanceGitHubConfig {
  owner: string;
  repo: string;
  branch: string;
  pathPrefix: string; // např. "finance-snapshots"
  token: string;
}

export interface CommitSnapshotResult {
  path: string;
  commitSha: string | null;
  htmlUrl: string | null;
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
  const token = config.token.trim();

  if (!owner || !repo || !token) {
    throw new Error('Chybí owner, repo nebo GitHub PAT token.');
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
