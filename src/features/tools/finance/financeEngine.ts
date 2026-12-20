import {
  AuditAction,
  AuditEvent,
  EmployeeAllocation,
  EntryStatus,
  EXECUTIVE_THRESHOLD_NET_CZK,
  FinanceEntry,
  FinanceRole,
  FinanceSummary,
  ProjectBudget,
  ValidationResult
} from './financeTypes';

const ALLOCATION_TOLERANCE = 0.01;

export function calculateVatCzk(amountNetCzk: number, vatRate: 0 | 12 | 21): number {
  return (amountNetCzk * vatRate) / 100;
}

export function calculateGrossCzk(amountNetCzk: number, vatRate: 0 | 12 | 21): number {
  return amountNetCzk + calculateVatCzk(amountNetCzk, vatRate);
}

export function sumAllocationShares(allocations: EmployeeAllocation[]): number {
  return allocations.reduce((sum, item) => sum + item.sharePercent, 0);
}

export function validateEntry(
  entry: Pick<
    FinanceEntry,
    'title' | 'date' | 'period' | 'type' | 'amountNetCzk' | 'allocations' | 'projectId'
  >,
  projects: ProjectBudget[],
  lockedPeriods: Set<string>,
  role: FinanceRole,
  isNewDraft: boolean
): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!entry.title.trim()) {
    errors.push('Chybí název položky.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.date)) {
    errors.push('Datum musí být ve formátu RRRR-MM-DD.');
  }
  if (!/^\d{4}-\d{2}$/.test(entry.period)) {
    errors.push('Období musí být ve formátu RRRR-MM.');
  }
  if (!Number.isFinite(entry.amountNetCzk) || entry.amountNetCzk <= 0) {
    errors.push('Základ bez DPH musí být kladné číslo.');
  }

  if (lockedPeriods.has(entry.period) && !isNewDraft && role !== 'executive') {
    errors.push(`Období ${entry.period} je uzamčeno. Úpravy má povolené pouze vedení.`);
  }

  if (entry.projectId) {
    const project = projects.find((p) => p.id === entry.projectId);
    if (!project) {
      errors.push('Vybraný projekt neexistuje.');
    } else if (project.status === 'closed') {
      warnings.push(`Projekt ${project.code} je uzavřený.`);
    }
  }

  if (entry.type === 'expense' && entry.allocations.length > 0) {
    const totalShare = sumAllocationShares(entry.allocations);
    if (Math.abs(totalShare - 100) > ALLOCATION_TOLERANCE) {
      errors.push(`Součet podílů zaměstnanců musí být 100 % (aktuálně ${totalShare.toFixed(2)} %).`);
    }
    for (const alloc of entry.allocations) {
      if (alloc.sharePercent < 0) {
        errors.push(`Podíl zaměstnance ${alloc.userName} nemůže být záporný.`);
      }
    }
  } else if (entry.type === 'expense') {
    warnings.push('Výdaj nemá přiřazené žádné zaměstnance (alokace).');
  }

  if (entry.amountNetCzk > EXECUTIVE_THRESHOLD_NET_CZK) {
    warnings.push(
      `Částka přesahuje práh ${EXECUTIVE_THRESHOLD_NET_CZK.toLocaleString('cs-CZ')} Kč bez DPH – vyžaduje schválení vedením.`
    );
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings
  };
}

export function findDuplicateEntries(
  candidate: Pick<FinanceEntry, 'id' | 'date' | 'counterparty' | 'title' | 'amountNetCzk'>,
  existingEntries: FinanceEntry[]
): FinanceEntry[] {
  const normCounterparty = (candidate.counterparty ?? candidate.title).trim().toLowerCase();
  return existingEntries.filter((entry) => {
    if (entry.id === candidate.id) return false;
    if (entry.status === 'reversed' || entry.status === 'rejected') return false;
    const entryParty = (entry.counterparty ?? entry.title).trim().toLowerCase();
    return (
      entry.date === candidate.date &&
      entryParty === normCounterparty &&
      Math.abs(entry.amountNetCzk - candidate.amountNetCzk) < 0.01
    );
  });
}

export function getNextApprovalStatus(
  current: EntryStatus,
  amountNetCzk: number,
  thresholdNetCzk = EXECUTIVE_THRESHOLD_NET_CZK
): EntryStatus {
  if (current === 'draft') return 'pending_manager';
  if (current === 'pending_manager') return 'pending_accounting';
  if (current === 'pending_accounting') {
    return amountNetCzk > thresholdNetCzk ? 'pending_executive' : 'approved';
  }
  if (current === 'pending_executive') return 'approved';
  return current;
}

export function computeProjectConsumptionNetCzk(
  projectId: string,
  entries: FinanceEntry[]
): { committedNetCzk: number; reservedNetCzk: number } {
  let committedNetCzk = 0;
  let reservedNetCzk = 0;

  for (const entry of entries) {
    if (entry.projectId !== projectId || entry.type !== 'expense') continue;
    if (entry.status === 'rejected' || entry.status === 'reversed') continue;

    if (entry.status === 'approved' || entry.status === 'paid') {
      committedNetCzk += entry.amountNetCzk;
    } else {
      reservedNetCzk += entry.amountNetCzk;
    }
  }

  return { committedNetCzk, reservedNetCzk };
}

export function computeEmployeeWorkloadNetCzk(
  entries: FinanceEntry[]
): Record<string, { userName: string; allocatedNetCzk: number; entriesCount: number }> {
  const map: Record<string, { userName: string; allocatedNetCzk: number; entriesCount: number }> = {};

  for (const entry of entries) {
    if (entry.type !== 'expense') continue;
    if (entry.status === 'rejected' || entry.status === 'reversed') continue;

    for (const alloc of entry.allocations) {
      const shareAmount = (entry.amountNetCzk * alloc.sharePercent) / 100;
      const current = map[alloc.userId] ?? {
        userName: alloc.userName,
        allocatedNetCzk: 0,
        entriesCount: 0
      };
      current.allocatedNetCzk += shareAmount;
      current.entriesCount += 1;
      map[alloc.userId] = current;
    }
  }

  return map;
}

export function computeFinanceSummary(
  entries: FinanceEntry[],
  projects: ProjectBudget[],
  referenceDateIso = new Date().toISOString().slice(0, 10)
): FinanceSummary {
  let paidIncomeGrossCzk = 0;
  let paidExpenseGrossCzk = 0;
  let approvedCommitmentsNetCzk = 0;
  let reservedPendingNetCzk = 0;
  let outputVatCzk = 0;
  let inputVatCzk = 0;
  let pendingExecutiveCount = 0;
  let overdueCount = 0;

  for (const entry of entries) {
    const gross = calculateGrossCzk(entry.amountNetCzk, entry.vatRate);
    const vat = calculateVatCzk(entry.amountNetCzk, entry.vatRate);

    if (entry.status === 'pending_executive') {
      pendingExecutiveCount += 1;
    }

    if (
      entry.status !== 'paid' &&
      entry.status !== 'reversed' &&
      entry.status !== 'rejected' &&
      entry.date < referenceDateIso
    ) {
      overdueCount += 1;
    }

    if (entry.status === 'paid') {
      if (entry.type === 'income') {
        paidIncomeGrossCzk += gross;
        outputVatCzk += vat;
      } else {
        paidExpenseGrossCzk += gross;
        inputVatCzk += vat;
      }
    } else if (entry.status === 'approved') {
      if (entry.type === 'expense') {
        approvedCommitmentsNetCzk += entry.amountNetCzk;
      }
      if (entry.type === 'income') {
        outputVatCzk += vat;
      } else {
        inputVatCzk += vat;
      }
    } else if (entry.status !== 'rejected' && entry.status !== 'reversed') {
      if (entry.type === 'expense') {
        reservedPendingNetCzk += entry.amountNetCzk;
      }
    }
  }

  const totalBudgetNetCzk = projects
    .filter((p) => p.approvedByExecutive && p.status !== 'closed')
    .reduce((sum, p) => sum + p.budgetNetCzk + p.contingencyNetCzk, 0);

  const budgetConsumedNetCzk = projects
    .filter((p) => p.approvedByExecutive && p.status !== 'closed')
    .reduce((sum, p) => sum + computeProjectConsumptionNetCzk(p.id, entries).committedNetCzk, 0);

  return {
    realizedCashflowCzk: paidIncomeGrossCzk - paidExpenseGrossCzk,
    paidIncomeGrossCzk,
    paidExpenseGrossCzk,
    approvedCommitmentsNetCzk,
    reservedPendingNetCzk,
    totalBudgetNetCzk,
    budgetConsumedNetCzk,
    budgetUtilizationRatio: totalBudgetNetCzk > 0 ? budgetConsumedNetCzk / totalBudgetNetCzk : null,
    estimatedVatBalanceCzk: outputVatCzk - inputVatCzk,
    pendingExecutiveCount,
    overdueCount
  };
}

export function createAuditEvent(params: {
  actor: string;
  role: FinanceRole;
  action: AuditAction;
  targetType: AuditEvent['targetType'];
  targetId: string;
  note: string;
  beforeSummary?: string;
  afterSummary?: string;
}): AuditEvent {
  return {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    actor: params.actor,
    role: params.role,
    action: params.action,
    targetType: params.targetType,
    targetId: params.targetId,
    note: params.note,
    beforeSummary: params.beforeSummary,
    afterSummary: params.afterSummary
  };
}

export function buildReversalEntry(
  original: FinanceEntry,
  actor: string,
  reason: string
): FinanceEntry {
  const now = new Date().toISOString();
  const reversalId = `rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  return {
    ...original,
    id: reversalId,
    title: `Storno: ${original.title}`,
    type: original.type === 'income' ? 'expense' : 'income',
    status: 'reversed',
    reversalOfId: original.id,
    rejectionReason: reason,
    createdBy: actor,
    createdAt: now,
    updatedAt: now
  };
}
