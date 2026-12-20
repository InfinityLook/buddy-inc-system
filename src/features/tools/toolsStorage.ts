export type CodeLanguage =
  | 'html'
  | 'css'
  | 'js'
  | 'jsx'
  | 'ts'
  | 'tsx'
  | 'json'
  | 'sql'
  | 'py'
  | 'md'
  | 'yml'
  | 'env'
  | 'txt';

export interface CodeFile {
  id: string;
  name: string;
  language: CodeLanguage;
  content: string;
  updatedAt: string;
  isTemplate?: boolean;
}

const USER_FILES_PREFIX = 'buddy_code_files_v2_';
const SHARED_TEMPLATES_KEY = 'buddy_code_shared_templates_v1';

export function detectLanguage(fileName: string): CodeLanguage {
  const lower = fileName.trim().toLowerCase();
  if (lower.endsWith('.tsx')) return 'tsx';
  if (lower.endsWith('.ts')) return 'ts';
  if (lower.endsWith('.jsx')) return 'jsx';
  if (lower.endsWith('.js') || lower.endsWith('.mjs')) return 'js';
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.sql')) return 'sql';
  if (lower.endsWith('.py')) return 'py';
  if (lower.endsWith('.md')) return 'md';
  if (lower.endsWith('.yml') || lower.endsWith('.yaml')) return 'yml';
  if (lower === '.env' || lower.endsWith('.env')) return 'env';
  return 'txt';
}

export function getDefaultUserFiles(userName: string): CodeFile[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'user-notes-ts',
      name: 'notes.ts',
      language: 'ts',
      updatedAt: now,
      content: `// Osobní pracovní skript – ${userName}\nexport function greet(rank: string) {\n  return \`Ahoj z Buddy Inc System (\${rank})\`;\n}\n`
    },
    {
      id: 'user-page-html',
      name: 'preview.html',
      language: 'html',
      updatedAt: now,
      content: `<!doctype html>\n<html lang="cs">\n  <head>\n    <meta charset="UTF-8" />\n    <title>Ukázka</title>\n    <style>\n      body { font-family: system-ui; padding: 1.5rem; background: #0f1117; color: #e2e8f0; }\n    </style>\n  </head>\n  <body>\n    <h1>Buddy Inc · Sandbox</h1>\n    <p>Živý náhled + konzole jsou aktivní.</p>\n    <script>\n      console.log('Sandbox připraven');\n    </script>\n  </body>\n</html>\n`
    },
    {
      id: 'user-config-json',
      name: 'config.json',
      language: 'json',
      updatedAt: now,
      content: `{\n  "app": "Buddy Inc System",\n  "mode": "mock",\n  "editor": {\n    "engine": "codemirror-6",\n    "tabSize": 2\n  }\n}\n`
    }
  ];
}

export function getDefaultSharedTemplates(): CodeFile[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'tpl-react-card',
      name: 'CardTemplate.tsx',
      language: 'tsx',
      isTemplate: true,
      updatedAt: now,
      content: `interface CardProps {\n  title: string;\n  subtitle?: string;\n}\n\nexport function CardTemplate({ title, subtitle }: CardProps) {\n  return (\n    <div className="rounded-2xl border border-white/10 bg-[#141824] p-4">\n      <h3 className="text-sm font-semibold text-white">{title}</h3>\n      {subtitle && <p className="mt-1 text-xs text-slate-400">{subtitle}</p>}\n    </div>\n  );\n}\n`
    },
    {
      id: 'tpl-sql-table',
      name: 'schema.sql',
      language: 'sql',
      isTemplate: true,
      updatedAt: now,
      content: `-- Firemní šablona pro budoucí Supabase tabulku\nCREATE TABLE IF NOT EXISTS code_files (\n  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),\n  owner_id uuid NOT NULL,\n  name text NOT NULL,\n  language text NOT NULL,\n  content text NOT NULL DEFAULT '',\n  is_template boolean NOT NULL DEFAULT false,\n  updated_at timestamptz NOT NULL DEFAULT now()\n);\n`
    },
    {
      id: 'tpl-python-script',
      name: 'report.py',
      language: 'py',
      isTemplate: true,
      updatedAt: now,
      content: `def summarize(items: list[str]) -> str:\n    return f"Celkem položek: {len(items)}"\n\nif __name__ == "__main__":\n    print(summarize(["A", "B", "C"]))\n`
    }
  ];
}

export function loadUserCodeFiles(userId: string, userName: string): CodeFile[] {
  try {
    const raw = localStorage.getItem(`${USER_FILES_PREFIX}${userId}`);
    if (!raw) return getDefaultUserFiles(userName);
    const parsed = JSON.parse(raw) as CodeFile[];
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed
      : getDefaultUserFiles(userName);
  } catch {
    return getDefaultUserFiles(userName);
  }
}

export function saveUserCodeFiles(userId: string, files: CodeFile[]): void {
  try {
    localStorage.setItem(`${USER_FILES_PREFIX}${userId}`, JSON.stringify(files));
  } catch {
    // ignore storage errors
  }
}

export function loadSharedTemplates(): CodeFile[] {
  try {
    const raw = localStorage.getItem(SHARED_TEMPLATES_KEY);
    if (!raw) return getDefaultSharedTemplates();
    const parsed = JSON.parse(raw) as CodeFile[];
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed
      : getDefaultSharedTemplates();
  } catch {
    return getDefaultSharedTemplates();
  }
}

export function saveSharedTemplates(templates: CodeFile[]): void {
  try {
    localStorage.setItem(SHARED_TEMPLATES_KEY, JSON.stringify(templates));
  } catch {
    // ignore storage errors
  }
}
