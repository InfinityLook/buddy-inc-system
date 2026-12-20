import { GitHubAuthConfig } from './githubClient';

const VAULT_PREFIX = 'buddy_github_vault_v1_';

export interface StoredGitHubSession {
  config: GitHubAuthConfig;
  selectedRepoFullName?: string;
  selectedBranch?: string;
  allowProtectedMain?: boolean;
  updatedAt: string;
}

export function loadGitHubSession(userId: string): StoredGitHubSession | null {
  try {
    const raw = localStorage.getItem(`${VAULT_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredGitHubSession;
    return parsed?.config ? parsed : null;
  } catch {
    return null;
  }
}

export function saveGitHubSession(userId: string, session: StoredGitHubSession): void {
  try {
    localStorage.setItem(`${VAULT_PREFIX}${userId}`, JSON.stringify(session));
  } catch {
    // ignore storage quota errors
  }
}

export function clearGitHubSession(userId: string): void {
  try {
    localStorage.removeItem(`${VAULT_PREFIX}${userId}`);
  } catch {
    // ignore storage errors
  }
}
