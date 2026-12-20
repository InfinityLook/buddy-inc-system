import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FolderGit2,
  GitBranch,
  GitCommitHorizontal,
  KeyRound,
  RefreshCw,
  Trash2
} from 'lucide-react';
import { canAccessAdminPanel } from '../../../config/ranks';
import { useAuth } from '../../../core/auth/AuthContext';
import {
  computeLineDiff,
  GitHubBranch,
  GitHubClient,
  GitHubFileContent,
  GitHubRepo,
  GitHubTreeEntry,
  scanForSecrets
} from './githubClient';
import { clearGitHubSession, loadGitHubSession, saveGitHubSession } from './githubVault';

interface GitHubDrawerProps {
  currentFilePath?: string;
  currentContent: string;
  onFileLoaded: (file: GitHubFileContent, repoFullName: string, branch: string) => void;
  onCommitted: (message: string, newSha: string) => void;
}

export function GitHubDrawer({
  currentFilePath,
  currentContent,
  onFileLoaded,
  onCommitted
}: GitHubDrawerProps) {
  const { user } = useAuth();
  const isAdmin = canAccessAdminPanel(user.rankId);

  const saved = useMemo(() => loadGitHubSession(user.id), [user.id]);

  const [token, setToken] = useState(saved?.config.token ?? '');
  const [repos, setRepos] = useState<GitHubRepo[]>([]);
  const [selectedRepo, setSelectedRepo] = useState(saved?.selectedRepoFullName ?? '');
  const [branches, setBranches] = useState<GitHubBranch[]>([]);
  const [selectedBranch, setSelectedBranch] = useState(saved?.selectedBranch ?? 'main');
  const [tree, setTree] = useState<GitHubTreeEntry[]>([]);
  const [filter, setFilter] = useState('');

  const [loadedFile, setLoadedFile] = useState<GitHubFileContent | null>(null);
  const [commitMessage, setCommitMessage] = useState('');
  const [allowProtectedMain, setAllowProtectedMain] = useState(Boolean(saved?.allowProtectedMain));
  const [showDiff, setShowDiff] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const client = useMemo(
    () => new GitHubClient({ mode: 'pat', token: token.trim() }),
    [token]
  );

  const persist = (overrides?: Partial<{ repo: string; branch: string; allowMain: boolean }>) => {
    saveGitHubSession(user.id, {
      config: { mode: 'pat', token: token.trim() },
      selectedRepoFullName: overrides?.repo ?? selectedRepo,
      selectedBranch: overrides?.branch ?? selectedBranch,
      allowProtectedMain: overrides?.allowMain ?? allowProtectedMain,
      updatedAt: new Date().toISOString()
    });
  };

  const handleLoadRepos = async () => {
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const list = await client.listRepos();
      setRepos(list);
      persist();
      if (!selectedRepo && list[0]) {
        setSelectedRepo(list[0].fullName);
        setSelectedBranch(list[0].defaultBranch);
      }
      setNotice(`Načteno ${list.length} repozitářů.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nepodařilo se načíst repozitáře.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!token.trim() || !selectedRepo) return;
    const [owner, repo] = selectedRepo.split('/');
    if (!owner || !repo) return;

    let cancelled = false;
    setError(null);
    client
      .listBranches(owner, repo)
      .then((list) => {
        if (cancelled) return;
        setBranches(list);
        const branchToUse = list.some((b) => b.name === selectedBranch)
          ? selectedBranch
          : list[0]?.name ?? 'main';
        setSelectedBranch(branchToUse);
        persist({ repo: selectedRepo, branch: branchToUse });
        return client.getTree(owner, repo, branchToUse);
      })
      .then((entries) => {
        if (cancelled || !entries) return;
        setTree(entries.filter((e) => e.type === 'blob'));
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Chyba při načítání větví/stromu.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedRepo, selectedBranch, token]);

  const handleOpenBlob = async (path: string) => {
    const [owner, repo] = selectedRepo.split('/');
    if (!owner || !repo) return;
    setError(null);
    setLoading(true);
    try {
      const file = await client.getFile(owner, repo, path, selectedBranch);
      setLoadedFile(file);
      onFileLoaded(file, selectedRepo, selectedBranch);
      setNotice(`Otevřeno z GitHubu: ${file.path}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nepodařilo se načíst soubor.');
    } finally {
      setLoading(false);
    }
  };

  const secrets = useMemo(() => scanForSecrets(currentContent), [currentContent]);
  const diffLines = useMemo(
    () => (loadedFile ? computeLineDiff(loadedFile.content, currentContent) : []),
    [loadedFile, currentContent]
  );

  const handleCommit = async () => {
    const [owner, repo] = selectedRepo.split('/');
    const targetPath = loadedFile?.path ?? currentFilePath;
    if (!owner || !repo || !targetPath) {
      setError('Vyber soubor z GitHubu nebo zadej cestu.');
      return;
    }
    if (!commitMessage.trim()) {
      setError('Zadej commit zprávu.');
      return;
    }

    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const res = await client.commitFile({
        owner,
        repo,
        branch: selectedBranch,
        path: targetPath,
        content: currentContent,
        message: commitMessage.trim(),
        sha: loadedFile?.sha,
        allowProtectedBranch: isAdmin && allowProtectedMain
      });
      setLoadedFile((prev) =>
        prev ? { ...prev, sha: res.fileSha, content: currentContent } : prev
      );
      setCommitMessage('');
      onCommitted(commitMessage.trim(), res.commitSha);
      setNotice(`Commit hotov (${res.commitSha.slice(0, 7)}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Commit selhal.');
    } finally {
      setLoading(false);
    }
  };

  const handleDisconnect = () => {
    clearGitHubSession(user.id);
    setToken('');
    setRepos([]);
    setBranches([]);
    setTree([]);
    setLoadedFile(null);
    setNotice('Lokální PAT byl odstraněn z prohlížeče.');
  };

  const filteredTree = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const list = q ? tree.filter((e) => e.path.toLowerCase().includes(q)) : tree;
    return list.slice(0, 80);
  }, [tree, filter]);

  const isMainBranch = selectedBranch === 'main' || selectedBranch === 'master';

  return (
    <div className="space-y-3 rounded-xl border border-white/10 bg-[#0F1117]/80 p-3 text-xs">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 font-semibold text-slate-200">
          <FolderGit2 className="h-3.5 w-3.5 text-cyan-300" />
          <span>GitHub (lokální PAT)</span>
        </div>
        {token && (
          <button
            type="button"
            onClick={handleDisconnect}
            title="Smazat PAT ze zařízení"
            className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-rose-400"
          >
            <Trash2 className="h-3 w-3" />
            Odpojit
          </button>
        )}
      </div>

      <div className="flex gap-1.5">
        <div className="relative flex-1">
          <KeyRound className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-slate-500" />
          <input
            type="password"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="github_pat_..."
            className="w-full rounded-lg border border-white/10 bg-[#0A0D14] py-1.5 pl-7 pr-2 font-mono text-[11px] text-slate-100 outline-none focus:border-cyan-400"
          />
        </div>
        <button
          type="button"
          onClick={handleLoadRepos}
          disabled={loading || !token.trim()}
          className="flex items-center gap-1 rounded-lg bg-cyan-500/20 px-2.5 text-[11px] font-medium text-cyan-200 hover:bg-cyan-500/30 disabled:opacity-40"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
          Načíst
        </button>
      </div>

      {repos.length > 0 && (
        <div className="grid grid-cols-1 gap-1.5">
          <select
            value={selectedRepo}
            onChange={(e) => {
              setSelectedRepo(e.target.value);
              persist({ repo: e.target.value });
            }}
            className="rounded-lg border border-white/10 bg-[#0A0D14] px-2 py-1.5 text-[11px] text-slate-100 outline-none"
          >
            {repos.map((r) => (
              <option key={r.id} value={r.fullName}>
                {r.fullName}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5">
            <GitBranch className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            <select
              value={selectedBranch}
              onChange={(e) => {
                setSelectedBranch(e.target.value);
                persist({ branch: e.target.value });
              }}
              className="flex-1 rounded-lg border border-white/10 bg-[#0A0D14] px-2 py-1.5 text-[11px] text-slate-100 outline-none"
            >
              {branches.map((b) => (
                <option key={b.name} value={b.name}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {tree.length > 0 && (
        <div className="space-y-1.5">
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filtrovat soubory v repu..."
            className="w-full rounded-lg border border-white/10 bg-[#0A0D14] px-2 py-1 text-[11px] text-slate-100 outline-none focus:border-cyan-400"
          />
          <div className="max-h-40 space-y-0.5 overflow-y-auto rounded-lg border border-white/10 bg-[#0A0D14] p-1">
            {filteredTree.map((entry) => (
              <button
                key={entry.sha}
                type="button"
                onClick={() => handleOpenBlob(entry.path)}
                className={`block w-full truncate rounded px-2 py-1 text-left font-mono text-[11px] ${
                  loadedFile?.path === entry.path
                    ? 'bg-cyan-500/20 text-cyan-200'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                {entry.path}
              </button>
            ))}
          </div>
        </div>
      )}

      {loadedFile && (
        <div className="space-y-2 border-t border-white/10 pt-2">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span className="truncate font-mono text-cyan-300">{loadedFile.path}</span>
            <button
              type="button"
              onClick={() => setShowDiff((d) => !d)}
              className="text-indigo-300 hover:underline"
            >
              {showDiff ? 'Skrýt diff' : 'Zobrazit diff'}
            </button>
          </div>

          {showDiff && (
            <div className="max-h-36 overflow-auto rounded-lg border border-white/10 bg-[#090B11] p-2 font-mono text-[10px]">
              {diffLines.map((line, i) => (
                <div
                  key={i}
                  className={
                    line.type === 'add'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : line.type === 'remove'
                        ? 'bg-rose-500/15 text-rose-300'
                        : 'text-slate-500'
                  }
                >
                  {line.type === 'add' ? '+ ' : line.type === 'remove' ? '- ' : '  '}
                  {line.text}
                </div>
              ))}
            </div>
          )}

          {secrets.length > 0 && (
            <div className="flex items-start gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 p-2 text-[11px] text-rose-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>Detekováno tajemství: {secrets.join(', ')}</span>
            </div>
          )}

          {isMainBranch && (
            <label className="flex items-center gap-1.5 text-[11px] text-amber-300">
              <input
                type="checkbox"
                checked={allowProtectedMain}
                disabled={!isAdmin}
                onChange={(e) => {
                  setAllowProtectedMain(e.target.checked);
                  persist({ allowMain: e.target.checked });
                }}
              />
              Povolit přímý commit do {selectedBranch} {isAdmin ? '' : '(jen Vedení)'}
            </label>
          )}

          <input
            type="text"
            value={commitMessage}
            onChange={(e) => setCommitMessage(e.target.value)}
            placeholder="Commit zpráva..."
            className="w-full rounded-lg border border-white/10 bg-[#0A0D14] px-2 py-1.5 text-[11px] text-slate-100 outline-none focus:border-cyan-400"
          />

          <button
            type="button"
            onClick={handleCommit}
            disabled={loading || secrets.length > 0 || (isMainBranch && (!isAdmin || !allowProtectedMain))}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-500/25 py-1.5 text-[11px] font-semibold text-indigo-100 hover:bg-indigo-500/40 disabled:opacity-40"
          >
            <GitCommitHorizontal className="h-3.5 w-3.5" />
            Commitnout na GitHub
          </button>
        </div>
      )}

      {error && <div className="text-[11px] text-rose-400">{error}</div>}
      {notice && (
        <div className="flex items-center gap-1 text-[11px] text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
    </div>
  );
}
