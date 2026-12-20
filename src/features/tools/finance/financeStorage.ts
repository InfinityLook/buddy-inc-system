import {
  AuditEvent,
  EXECUTIVE_THRESHOLD_NET_CZK,
  FinanceEntry,
  FinanceSnapshotV1,
  ProjectBudget
} from './financeTypes';

const SNAPSHOT_STORAGE_KEY = 'buddy_finance_snapshot_v1';

const DEFAULT_PROJECTS: ProjectBudget[] = [
  {
    id: 'prj-2027-q1-core',
    code: 'PRJ-27-01',
    name: 'Buddy Office – Q1 rozšíření',
    period: '2027-Q1',
    managerId: 'mgr-1',
    managerName: 'Manažer provozu',
    budgetNetCzk: 320_000,
    contingencyNetCzk: 40_000,
    status: 'active',
    approvedByExecutive: true,
    increaseRequests: []
  }
];

const DEFAULT_ENTRIES: FinanceEntry[] = [
  {
    id: 'fin-seed-1',
    period: '2026-12',
    date: '2026-12-01',
    title: 'Klíčová faktura – prosinec',
    counterparty: 'Klient A s.r.o.',
    type: 'income',
    category: 'tržby',
    allocations: [],
    amountNetCzk: 240_000,
    vatRate: 21,
    status: 'paid',
    createdBy: 'Vedení',
    createdAt: '2026-12-01T09:00:00.000Z',
    updatedAt: '2026-12-01T09:00:00.000Z'
  },
  {
    id: 'fin-seed-2',
    period: '2026-12',
    date: '2026-12-10',
    title: 'Mzdový fond – rozpis týmu',
    counterparty: 'Interní mzdy',
    type: 'expense',
    category: 'mzdy',
    projectId: 'prj-2027-q1-core',
    allocations: [
      { userId: 'u-1', userName: 'Vývojář 1', sharePercent: 60 },
      { userId: 'u-2', userName: 'Vývojář 2', sharePercent: 40 }
    ],
    amountNetCzk: 120_000,
    vatRate: 0,
    status: 'pending_executive',
    createdBy: 'Manažer provozu',
    createdAt: '2026-12-10T10:30:00.000Z',
    updatedAt: '2026-12-10T10:30:00.000Z'
  }
];

const DEFAULT_AUDIT: AuditEvent[] = [
  {
    id: 'aud-seed-1',
    timestamp: '2026-12-01T09:00:00.000Z',
    actor: 'Systém',
    role: 'executive',
    action: 'create',
    targetType: 'snapshot',
    targetId: 'init-v1',
    note: 'Inicializace výchozího finančního snapshotu v1.'
  }
];

export function createDefaultSnapshot(): FinanceSnapshotV1 {
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    currency: 'CZK',
    executiveThresholdNetCzk: EXECUTIVE_THRESHOLD_NET_CZK,
    lockedPeriods: [],
    projects: DEFAULT_PROJECTS,
    entries: DEFAULT_ENTRIES,
    auditLog: DEFAULT_AUDIT
  };
}

export function loadFinanceSnapshot(): FinanceSnapshotV1 {
  try {
    const raw = localStorage.getItem(SNAPSHOT_STORAGE_KEY);
    if (!raw) {
      const initial = createDefaultSnapshot();
      saveFinanceSnapshot(initial);
      return initial;
    }

    const parsed = JSON.parse(raw) as Partial<FinanceSnapshotV1>;
    if (parsed.schemaVersion !== 1) {
      return createDefaultSnapshot();
    }

    return {
      schemaVersion: 1,
      exportedAt: parsed.exportedAt ?? new Date().toISOString(),
      currency: 'CZK',
      executiveThresholdNetCzk:
        typeof parsed.executiveThresholdNetCzk === 'number'
          ? parsed.executiveThresholdNetCzk
          : EXECUTIVE_THRESHOLD_NET_CZK,
      lockedPeriods: Array.isArray(parsed.lockedPeriods) ? parsed.lockedPeriods : [],
      projects: Array.isArray(parsed.projects) ? parsed.projects : DEFAULT_PROJECTS,
      entries: Array.isArray(parsed.entries) ? parsed.entries : DEFAULT_ENTRIES,
      auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : DEFAULT_AUDIT
    };
  } catch {
    return createDefaultSnapshot();
  }
}

export function saveFinanceSnapshot(snapshot: FinanceSnapshotV1): void {
  try {
    const normalized: FinanceSnapshotV1 = {
      ...snapshot,
      schemaVersion: 1,
      exportedAt: new Date().toISOString()
    };
    localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // ignore storage quota errors
  }
}

export function serializeSnapshotJson(snapshot: FinanceSnapshotV1): string {
  return JSON.stringify(
    {
      ...snapshot,
      exportedAt: new Date().toISOString()
    },
    null,
    2
  );
}

export function parseSnapshotJson(raw: string): FinanceSnapshotV1 {
  const parsed = JSON.parse(raw) as Partial<FinanceSnapshotV1>;
  if (
    parsed.schemaVersion !== 1 ||
    !Array.isArray(parsed.projects) ||
    !Array.isArray(parsed.entries) ||
    !Array.isArray(parsed.auditLog)
  ) {
    throw new Error('Neplatný formát snapshotu ekonomiky firmy (očekáváno schemaVersion 1).');
  }

  return {
    schemaVersion: 1,
    exportedAt: parsed.exportedAt ?? new Date().toISOString(),
    currency: 'CZK',
    executiveThresholdNetCzk:
      typeof parsed.executiveThresholdNetCzk === 'number'
        ? parsed.executiveThresholdNetCzk
        : EXECUTIVE_THRESHOLD_NET_CZK,
    lockedPeriods: Array.isArray(parsed.lockedPeriods) ? parsed.lockedPeriods : [],
    projects: parsed.projects,
    entries: parsed.entries,
    auditLog: parsed.auditLog
  };
}

export function buildEntriesCsvWithBom(entries: FinanceEntry[]): string {
  const header =
    'ID,Obdobi,Datum,Nazev,Protistrana,Typ,Kategorie,ProjektID,Zaklad_CZK,DPH_%,Stav,Alokace,Autor';
  const rows = entries.map((e) => {
    const allocText = e.allocations
      .map((a) => `${a.userName}:${a.sharePercent}%`)
      .join(' | ');
    const cols = [
      e.id,
      e.period,
      e.date,
      e.title,
      e.counterparty ?? '',
      e.type,
      e.category,
      e.projectId ?? '',
      String(e.amountNetCzk),
      String(e.vatRate),
      e.status,
      allocText,
      e.createdBy
    ].map((val) => `"${String(val).replace(/"/g, '""')}"`);
    return cols.join(',');
  });

  return '\uFEFF' + [header, ...rows].join('\n');
}
