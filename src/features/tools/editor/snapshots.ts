export interface FileSnapshot {
  id: string;
  fileKey: string; // např. "user:notes.ts" nebo "github:owner/repo:src/App.tsx"
  fileName: string;
  content: string;
  savedAt: string;
  label?: string;
}

const SNAPSHOT_PREFIX = 'buddy_code_snapshots_v1_';
const MAX_SNAPSHOTS_PER_FILE = 10;

export function loadSnapshots(userId: string): FileSnapshot[] {
  try {
    const raw = localStorage.getItem(`${SNAPSHOT_PREFIX}${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as FileSnapshot[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function addSnapshot(
  userId: string,
  fileKey: string,
  fileName: string,
  content: string,
  label?: string
): FileSnapshot[] {
  const existing = loadSnapshots(userId);
  const forFile = existing.filter((s) => s.fileKey === fileKey);

  // Neukládej duplicitní snapshot, pokud je obsah totožný s posledním
  if (forFile[0] && forFile[0].content === content) {
    return existing;
  }

  const nextSnapshot: FileSnapshot = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    fileKey,
    fileName,
    content,
    savedAt: new Date().toISOString(),
    label
  };

  const others = existing.filter((s) => s.fileKey !== fileKey);
  const updatedForFile = [nextSnapshot, ...forFile].slice(0, MAX_SNAPSHOTS_PER_FILE);
  const merged = [...updatedForFile, ...others];

  try {
    localStorage.setItem(`${SNAPSHOT_PREFIX}${userId}`, JSON.stringify(merged));
  } catch {
    // ignore quota errors
  }

  return merged;
}
