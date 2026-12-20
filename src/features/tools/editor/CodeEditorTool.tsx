import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Command,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  FilePlus2,
  History,
  Lock,
  Pencil,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  X
} from 'lucide-react';
import { canAccessAdminPanel } from '../../../config/ranks';
import { useAuth } from '../../../core/auth/AuthContext';
import { SpotlightCard } from '../../../design-system/surfaces/SpotlightCard';
import { GitHubDrawer } from '../github/GitHubDrawer';
import { GitHubFileContent } from '../github/githubClient';
import {
  CodeFile,
  detectLanguage,
  getDefaultUserFiles,
  loadSharedTemplates,
  loadUserCodeFiles,
  saveSharedTemplates,
  saveUserCodeFiles
} from '../toolsStorage';
import { AiPatchPanel } from './AiPatchPanel';
import { CodeMirrorHost } from './CodeMirrorHost';
import { CommandPalette, PaletteCommand } from './CommandPalette';
import { PreviewPane } from './PreviewPane';
import { addSnapshot, FileSnapshot, loadSnapshots } from './snapshots';

type MobileTab = 'files' | 'code' | 'preview';
type Scope = 'user' | 'template';

interface OpenTab {
  id: string;
  scope: Scope;
}

export function CodeEditorTool() {
  const { user } = useAuth();
  const isAdmin = canAccessAdminPanel(user.rankId);

  const [userFiles, setUserFiles] = useState<CodeFile[]>(() =>
    loadUserCodeFiles(user.id, user.fullName)
  );
  const [templates, setTemplates] = useState<CodeFile[]>(() => loadSharedTemplates());

  const [openTabs, setOpenTabs] = useState<OpenTab[]>(() =>
    userFiles[0] ? [{ id: userFiles[0].id, scope: 'user' }] : []
  );
  const [activeId, setActiveId] = useState<string>(() => userFiles[0]?.id ?? '');
  const [activeScope, setActiveScope] = useState<Scope>('user');

  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const [explorerSource, setExplorerSource] = useState<'local' | 'github'>('local');
  const [githubActivePath, setGithubActivePath] = useState<string | undefined>(undefined);

  const [newFileName, setNewFileName] = useState('');
  const [createAsTemplate, setCreateAsTemplate] = useState(false);
  const [editingNameId, setEditingNameId] = useState<string | null>(null);
  const [editingNameValue, setEditingNameValue] = useState('');

  const [showPreview, setShowPreview] = useState(true);
  const [showAi, setShowAi] = useState(false);
  const [showSnapshots, setShowSnapshots] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [snapshots, setSnapshots] = useState<FileSnapshot[]>(() => loadSnapshots(user.id));

  const [mobileTab, setMobileTab] = useState<MobileTab>('code');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [editorStats, setEditorStats] = useState({
    lines: 1,
    chars: 0,
    cursorLine: 1,
    cursorCol: 1
  });

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const loadedUser = loadUserCodeFiles(user.id, user.fullName);
    const loadedTpl = loadSharedTemplates();
    setUserFiles(loadedUser);
    setTemplates(loadedTpl);
    setSnapshots(loadSnapshots(user.id));
    setDrafts({});
    setGithubActivePath(undefined);
    setActiveScope('user');
    setActiveId(loadedUser[0]?.id ?? '');
    setOpenTabs(loadedUser[0] ? [{ id: loadedUser[0].id, scope: 'user' }] : []);
    setStatusMessage(null);
  }, [user.id, user.fullName]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const getFile = (id: string, scope: Scope): CodeFile | undefined => {
    const list = scope === 'template' ? templates : userFiles;
    return list.find((f) => f.id === id);
  };

  const activeFile = useMemo(
    () => getFile(activeId, activeScope) ?? userFiles[0] ?? templates[0],
    [activeId, activeScope, userFiles, templates]
  );

  const activeKey = activeFile ? `${activeScope}:${activeFile.id}` : '';
  const currentContent = activeFile
    ? drafts[activeKey] !== undefined
      ? drafts[activeKey]
      : activeFile.content
    : '';

  const isReadOnly = activeScope === 'template' && !isAdmin;
  const isDirty = (id: string, scope: Scope): boolean => {
    const file = getFile(id, scope);
    if (!file) return false;
    const key = `${scope}:${id}`;
    return drafts[key] !== undefined && drafts[key] !== file.content;
  };

  const hasAnyUnsaved = useMemo(
    () =>
      Object.entries(drafts).some(([key, value]) => {
        const [scope, id] = key.split(':') as [Scope, string];
        const file = getFile(id, scope);
        return file ? value !== file.content : false;
      }),
    [drafts, userFiles, templates]
  );

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!hasAnyUnsaved) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasAnyUnsaved]);

  const notify = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage((prev) => (prev === msg ? null : prev)), 2600);
  };

  const openFile = (file: CodeFile, scope: Scope) => {
    setActiveScope(scope);
    setActiveId(file.id);
    setOpenTabs((prev) =>
      prev.some((t) => t.id === file.id && t.scope === scope)
        ? prev
        : [...prev, { id: file.id, scope }]
    );
    setMobileTab('code');
    setStatusMessage(null);
  };

  const closeTab = (id: string, scope: Scope) => {
    if (isDirty(id, scope) && !window.confirm('Soubor má neuložené změny. Zavřít záložku?')) {
      return;
    }
    setOpenTabs((prev) => {
      const next = prev.filter((t) => !(t.id === id && t.scope === scope));
      if (activeId === id && activeScope === scope) {
        const fallback = next[next.length - 1];
        if (fallback) {
          setActiveId(fallback.id);
          setActiveScope(fallback.scope);
        }
      }
      return next;
    });
  };

  const handleContentChange = (nextValue: string) => {
    if (!activeFile || isReadOnly) return;
    setDrafts((prev) => ({
      ...prev,
      [`${activeScope}:${activeFile.id}`]: nextValue
    }));
  };

  const handleSave = () => {
    if (!activeFile || isReadOnly) return;
    const updatedAt = new Date().toISOString();
    if (activeScope === 'template') {
      const next = templates.map((f) =>
        f.id === activeFile.id ? { ...f, content: currentContent, updatedAt } : f
      );
      setTemplates(next);
      saveSharedTemplates(next);
    } else {
      const next = userFiles.map((f) =>
        f.id === activeFile.id ? { ...f, content: currentContent, updatedAt } : f
      );
      setUserFiles(next);
      saveUserCodeFiles(user.id, next);
    }
    const nextSnaps = addSnapshot(
      user.id,
      activeKey,
      activeFile.name,
      currentContent,
      'Uloženo'
    );
    setSnapshots(nextSnaps);
    setDrafts((prev) => {
      const copy = { ...prev };
      delete copy[`${activeScope}:${activeFile.id}`];
      return copy;
    });
    notify(`Uloženo: ${activeFile.name}`);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newFileName.trim();
    if (!cleanName) return;

    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const nextFile: CodeFile = {
      id,
      name: cleanName,
      language: detectLanguage(cleanName),
      content: '',
      updatedAt: new Date().toISOString(),
      isTemplate: createAsTemplate && isAdmin
    };

    if (nextFile.isTemplate) {
      const next = [nextFile, ...templates];
      setTemplates(next);
      saveSharedTemplates(next);
      openFile(nextFile, 'template');
      notify(`Publikována šablona: ${cleanName}`);
    } else {
      const next = [nextFile, ...userFiles];
      setUserFiles(next);
      saveUserCodeFiles(user.id, next);
      openFile(nextFile, 'user');
      notify(`Vytvořeno: ${cleanName}`);
    }
    setNewFileName('');
  };

  const startRename = (file: CodeFile) => {
    setEditingNameId(file.id);
    setEditingNameValue(file.name);
  };

  const commitRename = (file: CodeFile, scope: Scope) => {
    const clean = editingNameValue.trim();
    setEditingNameId(null);
    if (!clean || clean === file.name) return;

    const updated = {
      ...file,
      name: clean,
      language: detectLanguage(clean),
      updatedAt: new Date().toISOString()
    };

    if (scope === 'template') {
      if (!isAdmin) return;
      const next = templates.map((f) => (f.id === file.id ? updated : f));
      setTemplates(next);
      saveSharedTemplates(next);
    } else {
      const next = userFiles.map((f) => (f.id === file.id ? updated : f));
      setUserFiles(next);
      saveUserCodeFiles(user.id, next);
    }
    notify(`Přejmenováno na: ${clean}`);
  };

  const handleDuplicateTemplate = (tpl: CodeFile) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const copy: CodeFile = {
      ...tpl,
      id,
      name: tpl.name.includes('.')
        ? tpl.name.replace(/(\.[^.]+)$/, '-kopie$1')
        : `${tpl.name}-kopie`,
      isTemplate: false,
      updatedAt: new Date().toISOString()
    };
    const next = [copy, ...userFiles];
    setUserFiles(next);
    saveUserCodeFiles(user.id, next);
    openFile(copy, 'user');
    notify(`Zkopírováno do mých souborů: ${copy.name}`);
  };

  const handleDelete = (id: string, scope: Scope) => {
    if (scope === 'template') {
      if (!isAdmin) return;
      if (templates.length <= 1) {
        notify('Musí zůstat alespoň jedna šablona.');
        return;
      }
      const next = templates.filter((f) => f.id !== id);
      setTemplates(next);
      saveSharedTemplates(next);
      setOpenTabs((prev) => prev.filter((t) => !(t.id === id && t.scope === 'template')));
      if (activeScope === 'template' && activeId === id) {
        openFile(next[0], 'template');
      }
      notify('Šablona smazána.');
      return;
    }

    if (userFiles.length <= 1) {
      notify('Musí zůstat alespoň jeden osobní soubor.');
      return;
    }
    const next = userFiles.filter((f) => f.id !== id);
    setUserFiles(next);
    saveUserCodeFiles(user.id, next);
    setOpenTabs((prev) => prev.filter((t) => !(t.id === id && t.scope === 'user')));
    if (activeScope === 'user' && activeId === id) {
      openFile(next[0], 'user');
    }
    notify('Soubor smazán.');
  };

  const handleValidateJson = () => {
    if (!activeFile || isReadOnly) return;
    try {
      const parsed = JSON.parse(currentContent);
      handleContentChange(`${JSON.stringify(parsed, null, 2)}\n`);
      notify('Platný JSON – naformátováno.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Neplatný JSON';
      notify(`JSON chyba: ${msg}`);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(currentContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      notify('Kopírování se nepodařilo.');
    }
  };

  const handleDownload = () => {
    if (!activeFile) return;
    const blob = new Blob([currentContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.name;
    a.click();
    URL.revokeObjectURL(url);
    notify(`Staženo: ${activeFile.name}`);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const imported: CodeFile = {
        id,
        name: file.name,
        language: detectLanguage(file.name),
        content,
        updatedAt: new Date().toISOString()
      };
      const next = [imported, ...userFiles];
      setUserFiles(next);
      saveUserCodeFiles(user.id, next);
      openFile(imported, 'user');
      notify(`Importováno: ${file.name}`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleResetUserDefaults = () => {
    const defaults = getDefaultUserFiles(user.fullName);
    setUserFiles(defaults);
    saveUserCodeFiles(user.id, defaults);
    openFile(defaults[0], 'user');
    notify('Obnoveny výchozí osobní soubory.');
  };

  const previewSupported = activeFile?.language === 'html' || activeFile?.language === 'md';

  const fileSnapshots = useMemo(
    () => snapshots.filter((s) => s.fileKey === activeKey),
    [snapshots, activeKey]
  );

  const paletteCommands = useMemo<PaletteCommand[]>(
    () => [
      { id: 'save', label: 'Uložit aktivní soubor', group: 'Akce', shortcut: 'Ctrl+S', run: handleSave },
      { id: 'ai', label: 'Otevřít / zavřít AI asistenta', group: 'Akce', run: () => setShowAi((a) => !a) },
      { id: 'history', label: 'Zobrazit historii verzí (snapshoty)', group: 'Akce', run: () => setShowSnapshots((s) => !s) },
      { id: 'src-local', label: 'Přepnout Explorer na Lokální soubory', group: 'Zdroj', run: () => setExplorerSource('local') },
      { id: 'src-gh', label: 'Přepnout Explorer na GitHub (PAT)', group: 'Zdroj', run: () => setExplorerSource('github') },
      ...userFiles.map((f): PaletteCommand => ({
        id: `open-${f.id}`,
        label: `Otevřít ${f.name}`,
        group: 'Soubory',
        run: () => openFile(f, 'user')
      }))
    ],
    [userFiles, activeFile, currentContent]
  );

  return (
    <div className="space-y-3">
      {/* Mobilní přepínač Soubory | Kód | Náhled */}
      <div className="grid grid-cols-3 gap-2 lg:hidden">
        <button
          type="button"
          onClick={() => setMobileTab('files')}
          className={`rounded-xl border px-2 py-2 text-xs font-semibold transition ${
            mobileTab === 'files'
              ? 'border-cyan-400/60 bg-cyan-500/20 text-white'
              : 'border-white/10 bg-[#141824]/80 text-slate-300'
          }`}
        >
          Soubory
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('code')}
          className={`rounded-xl border px-2 py-2 text-xs font-semibold transition ${
            mobileTab === 'code'
              ? 'border-cyan-400/60 bg-cyan-500/20 text-white'
              : 'border-white/10 bg-[#141824]/80 text-slate-300'
          }`}
        >
          Kód
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('preview')}
          className={`rounded-xl border px-2 py-2 text-xs font-semibold transition ${
            mobileTab === 'preview'
              ? 'border-cyan-400/60 bg-cyan-500/20 text-white'
              : 'border-white/10 bg-[#141824]/80 text-slate-300'
          }`}
        >
          Náhled
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Explorer */}
        <SpotlightCard
          className={`space-y-4 p-3.5 lg:col-span-3 ${
            mobileTab === 'files' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#0A0D14] p-1">
            <button
              type="button"
              onClick={() => setExplorerSource('local')}
              className={`rounded-lg py-1.5 text-[11px] font-semibold transition ${
                explorerSource === 'local' ? 'bg-cyan-500/20 text-white' : 'text-slate-400'
              }`}
            >
              Lokální
            </button>
            <button
              type="button"
              onClick={() => setExplorerSource('github')}
              className={`rounded-lg py-1.5 text-[11px] font-semibold transition ${
                explorerSource === 'github' ? 'bg-cyan-500/20 text-white' : 'text-slate-400'
              }`}
            >
              GitHub
            </button>
          </div>

          {explorerSource === 'github' ? (
            <GitHubDrawer
              currentFilePath={githubActivePath ?? activeFile?.name}
              currentContent={currentContent}
              onFileLoaded={(file: GitHubFileContent) => {
                const id = `gh-${file.path}`;
                const ghFile: CodeFile = {
                  id,
                  name: file.path.split('/').pop() ?? file.path,
                  language: detectLanguage(file.path),
                  content: file.content,
                  updatedAt: new Date().toISOString()
                };
                setGithubActivePath(file.path);
                setUserFiles((prev) => [ghFile, ...prev.filter((f) => f.id !== id)]);
                openFile(ghFile, 'user');
              }}
              onCommitted={(msg, sha) =>
                notify(`GitHub commit OK (${sha.slice(0, 7)}): ${msg}`)
              }
            />
          ) : (
            <>
              <form onSubmit={handleCreate} className="space-y-2">
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newFileName}
                    onChange={(e) => setNewFileName(e.target.value)}
                    placeholder="novy.html / app.ts"
                    className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#0F1117]/80 px-2.5 py-2 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-cyan-400"
                  />
                  <button
                    type="submit"
                    title="Vytvořit soubor"
                    className="flex items-center justify-center rounded-xl bg-cyan-500/20 px-2.5 text-cyan-200 transition hover:bg-cyan-500/30"
                  >
                    <FilePlus2 className="h-4 w-4" />
                  </button>
                </div>
                {isAdmin && (
                  <label className="flex items-center gap-2 text-[11px] text-slate-400">
                    <input
                      type="checkbox"
                      checked={createAsTemplate}
                      onChange={(e) => setCreateAsTemplate(e.target.checked)}
                      className="rounded border-white/20 bg-[#0F1117]"
                    />
                    Vytvořit jako firemní šablonu
                  </label>
                )}
              </form>

              {/* Moje soubory */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Moje soubory
                  </span>
                  <div className="flex items-center gap-1">
                    <input
                      ref={fileInputRef}
                      type="file"
                      className="hidden"
                      onChange={handleImportFile}
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      title="Importovat ze zařízení"
                      className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                    >
                      <Upload className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleResetUserDefaults}
                      title="Obnovit výchozí"
                      className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  {userFiles.map((file) => {
                    const active = activeScope === 'user' && file.id === activeFile?.id;
                    const dirty = isDirty(file.id, 'user');
                    return (
                      <div
                        key={file.id}
                        className={`flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-2 text-xs transition ${
                          active
                            ? 'border-cyan-400/50 bg-cyan-500/15 text-white'
                            : 'border-white/10 bg-[#0F1117]/60 text-slate-300 hover:border-white/20'
                        }`}
                      >
                        {editingNameId === file.id ? (
                          <input
                            autoFocus
                            value={editingNameValue}
                            onChange={(e) => setEditingNameValue(e.target.value)}
                            onBlur={() => commitRename(file, 'user')}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') commitRename(file, 'user');
                              if (e.key === 'Escape') setEditingNameId(null);
                            }}
                            className="min-w-0 flex-1 rounded bg-[#0A0D14] px-1.5 py-0.5 font-mono text-xs text-white outline-none ring-1 ring-cyan-400"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => openFile(file, 'user')}
                            className="flex min-w-0 flex-1 items-center gap-2 text-left"
                          >
                            <FileCode2 className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
                            <span className="truncate font-mono">{file.name}</span>
                            {dirty && (
                              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-300" />
                            )}
                          </button>
                        )}
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startRename(file)}
                            title="Přejmenovat"
                            className="text-slate-500 hover:text-cyan-300"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          {userFiles.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleDelete(file.id, 'user')}
                              aria-label={`Smazat ${file.name}`}
                              className="text-slate-500 hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Firemní šablony */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Firemní šablony
                  </span>
                  {!isAdmin && <Lock className="h-3 w-3 text-slate-500" />}
                </div>
                <div className="space-y-1.5">
                  {templates.map((tpl) => {
                    const active = activeScope === 'template' && tpl.id === activeFile?.id;
                    return (
                      <div
                        key={tpl.id}
                        className={`flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-2 text-xs transition ${
                          active
                            ? 'border-indigo-400/50 bg-indigo-500/15 text-white'
                            : 'border-white/10 bg-[#0F1117]/60 text-slate-300 hover:border-white/20'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => openFile(tpl, 'template')}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        >
                          <FileCode2 className="h-3.5 w-3.5 shrink-0 text-indigo-300" />
                          <span className="truncate font-mono">{tpl.name}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateTemplate(tpl)}
                          title="Duplikovat do mých souborů"
                          className="text-[10px] font-medium text-indigo-300 hover:text-indigo-200"
                        >
                          Kopie
                        </button>
                        {isAdmin && templates.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDelete(tpl.id, 'template')}
                            className="text-slate-500 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </SpotlightCard>

        {/* Editor + Záložky */}
        <SpotlightCard
          className={`flex flex-col overflow-hidden p-3 sm:p-4 ${
            showPreview && previewSupported ? 'lg:col-span-5' : 'lg:col-span-9'
          } ${mobileTab === 'code' ? 'flex' : 'hidden lg:flex'}`}
        >
          {/* Otevřené záložky */}
          <div className="mb-2.5 flex gap-1.5 overflow-x-auto border-b border-white/10 pb-2">
            {openTabs.map((tab) => {
              const file = getFile(tab.id, tab.scope);
              if (!file) return null;
              const selected = tab.id === activeFile?.id && tab.scope === activeScope;
              const dirty = isDirty(tab.id, tab.scope);
              return (
                <div
                  key={`${tab.scope}:${tab.id}`}
                  className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-xs transition ${
                    selected
                      ? 'border-cyan-400/50 bg-cyan-500/15 text-white'
                      : 'border-white/10 bg-[#0F1117]/70 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => openFile(file, tab.scope)}
                    className="flex items-center gap-1.5"
                  >
                    <span>{file.name}</span>
                    {dirty && <span className="h-1.5 w-1.5 rounded-full bg-amber-300" />}
                  </button>
                  {openTabs.length > 1 && (
                    <button
                      type="button"
                      onClick={() => closeTab(tab.id, tab.scope)}
                      aria-label={`Zavřít ${file.name}`}
                      className="text-slate-500 hover:text-white"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Akční lišta */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-white/10 px-2 py-0.5 font-mono text-[10px] uppercase text-cyan-300">
                {activeFile?.language}
              </span>
              {isReadOnly && (
                <span className="rounded-md bg-indigo-500/20 px-2 py-0.5 text-[10px] font-medium text-indigo-200">
                  Jen čtení
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/10"
              >
                <Command className="h-3.5 w-3.5 text-cyan-300" />
                Příkazy
              </button>
              <button
                type="button"
                onClick={() => setShowSnapshots((s) => !s)}
                className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/10"
              >
                <History className="h-3.5 w-3.5 text-amber-300" />
                Historie
              </button>
              <button
                type="button"
                onClick={() => setShowAi((a) => !a)}
                className="flex items-center gap-1 rounded-xl border border-indigo-400/30 bg-indigo-500/15 px-2.5 py-1.5 text-xs text-indigo-100 hover:bg-indigo-500/25"
              >
                <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
                AI
              </button>
              {activeFile?.language === 'json' && !isReadOnly && (
                <button
                  type="button"
                  onClick={handleValidateJson}
                  className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-slate-200 hover:border-emerald-400/50 hover:bg-emerald-500/15"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
                  JSON
                </button>
              )}
              <button
                type="button"
                onClick={handleCopy}
                className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/10"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-300" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copied ? 'Hotovo' : 'Kopírovat'}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="flex items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/10"
              >
                <Download className="h-3.5 w-3.5" />
                Export
              </button>
              {previewSupported && (
                <button
                  type="button"
                  onClick={() => setShowPreview((p) => !p)}
                  className="hidden items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/10 lg:flex"
                >
                  {showPreview ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                  Náhled
                </button>
              )}
              {isReadOnly && activeFile ? (
                <button
                  type="button"
                  onClick={() => handleDuplicateTemplate(activeFile)}
                  className="rounded-xl bg-indigo-500/25 px-3 py-1.5 text-xs font-medium text-indigo-100 hover:bg-indigo-500/40"
                >
                  Duplikovat
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSave}
                  className="flex items-center gap-1.5 rounded-xl bg-indigo-500/25 px-3 py-1.5 text-xs font-medium text-indigo-100 hover:bg-indigo-500/40"
                >
                  <Save className="h-3.5 w-3.5" />
                  Uložit
                </button>
              )}
            </div>
          </div>

          <div className="min-h-[380px] flex-1">
            {activeFile && (
              <CodeMirrorHost
                value={currentContent}
                language={activeFile.language}
                readOnly={isReadOnly}
                onChange={handleContentChange}
                onSaveShortcut={handleSave}
                onStatsChange={setEditorStats}
              />
            )}
          </div>

          {showAi && activeFile && (
            <div className="mt-3">
              <AiPatchPanel
                fileName={activeFile.name}
                content={currentContent}
                rankLabel={user.rankId}
                onApply={(next) => {
                  handleContentChange(next);
                  setShowAi(false);
                  notify('AI návrh vložen (zkontroluj a ulož).');
                }}
                onClose={() => setShowAi(false)}
              />
            </div>
          )}

          {showSnapshots && activeFile && (
            <div className="mt-3 space-y-1.5 rounded-xl border border-white/10 bg-[#0D1019] p-3 text-xs">
              <div className="font-semibold text-slate-200">
                Lokální historie ({activeFile.name})
              </div>
              {fileSnapshots.length === 0 ? (
                <div className="text-[11px] text-slate-500">
                  Zatím žádné uložené snapshoty.
                </div>
              ) : (
                fileSnapshots.map((snap) => (
                  <div
                    key={snap.id}
                    className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0A0D14] px-2.5 py-1.5"
                  >
                    <span className="text-[11px] text-slate-300">
                      {new Date(snap.savedAt).toLocaleString('cs-CZ')}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        handleContentChange(snap.content);
                        notify('Snapshot obnoven do konceptu.');
                      }}
                      className="text-[11px] font-medium text-cyan-300 hover:underline"
                    >
                      Obnovit
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
            <span>
              Řádek {editorStats.cursorLine}, Sloupec {editorStats.cursorCol} ·{' '}
              {editorStats.lines} řádků · {editorStats.chars} znaků · Ctrl/Cmd + S · Ctrl/Cmd + K
            </span>
            <span className="text-cyan-300">
              {statusMessage ??
                (activeScope === 'template' ? 'Sdílená šablona' : 'Osobní soubor')}
            </span>
          </div>
        </SpotlightCard>

        {/* Živý náhled + Konzole */}
        {activeFile && (
          <div
            className={`lg:col-span-4 ${
              mobileTab === 'preview'
                ? 'block'
                : showPreview && previewSupported
                  ? 'hidden lg:block'
                  : 'hidden'
            }`}
          >
            <PreviewPane
              fileName={activeFile.name}
              language={activeFile.language}
              content={currentContent}
            />
          </div>
        )}
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        commands={paletteCommands}
      />
    </div>
  );
}
