export type FinanceRole = 'manager' | 'accounting' | 'executive' | 'none';

export type FinanceEntryType = 'income' | 'expense';

export type FinanceCategory =
  | 'tržby'
  | 'mzdy'
  | 'software'
  | 'dodavatelé'
  | 'daně'
  | 'provoz'
  | 'ostatní';

export type VatRate = 0 | 12 | 21;

export type EntryStatus =
  | 'draft'
  | 'pending_manager'
  | 'pending_accounting'
  | 'pending_executive'
  | 'approved'
  | 'paid'
  | 'rejected'
  | 'reversed';

export type ProjectStatus = 'planned' | 'active' | 'on_hold' | 'closed';

export type AuditAction =
  | 'create'
  | 'update'
  | 'submit'
  | 'approve'
  | 'reject'
  | 'mark_paid'
  | 'reverse'
  | 'delete_draft'
  | 'request_budget_increase'
  | 'approve_budget_increase'
  | 'lock_period'
  | 'unlock_period'
  | 'import_snapshot';

export interface EmployeeAllocation {
  userId: string;
  userName: string;
  sharePercent: number; // součet alokací u výdaje má být 100 %
}

export interface BudgetIncreaseRequest {
  id: string;
  requestedNetCzk: number;
  reason: string;
  requestedBy: string;
  requestedAt: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface ProjectBudget {
  id: string;
  code: string;
  name: string;
  period: string; // např. 2027-Q1
  managerId: string;
  managerName: string;
  budgetNetCzk: number;
  contingencyNetCzk: number;
  status: ProjectStatus;
  approvedByExecutive: boolean;
  increaseRequests: BudgetIncreaseRequest[];
}

export interface FinanceEntry {
  id: string;
  period: string; // YYYY-MM
  date: string; // YYYY-MM-DD
  title: string;
  counterparty?: string;
  type: FinanceEntryType;
  category: FinanceCategory;
  projectId?: string;
  allocations: EmployeeAllocation[];
  amountNetCzk: number;
  vatRate: VatRate;
  status: EntryStatus;
  reversalOfId?: string;
  reversedById?: string;
  rejectionReason?: string;
  recurringTemplate?: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  actor: string;
  role: FinanceRole;
  action: AuditAction;
  targetType: 'entry' | 'project' | 'period' | 'snapshot';
  targetId: string;
  note: string;
  beforeSummary?: string;
  afterSummary?: string;
}

export interface FinanceSnapshotV1 {
  schemaVersion: 1;
  exportedAt: string;
  currency: 'CZK';
  executiveThresholdNetCzk: number;
  lockedPeriods: string[];
  projects: ProjectBudget[];
  entries: FinanceEntry[];
  auditLog: AuditEvent[];
}

export interface FinanceSummary {
  realizedCashflowCzk: number;
  paidIncomeGrossCzk: number;
  paidExpenseGrossCzk: number;
  approvedCommitmentsNetCzk: number;
  reservedPendingNetCzk: number;
  totalBudgetNetCzk: number;
  budgetConsumedNetCzk: number;
  budgetUtilizationRatio: number | null; // null pokud není schválený rozpočet
  estimatedVatBalanceCzk: number; // DPH na výstupu - DPH na vstupu (z uhrazených/schválených)
  pendingExecutiveCount: number;
  overdueCount: number;
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

export const EXECUTIVE_THRESHOLD_NET_CZK = 50_000;

export function resolveFinanceRole(rankId: string, department?: string): FinanceRole {
  const rank = rankId.trim().toLowerCase();
  const dept = (department ?? '').trim().toLowerCase();

  if (
    ['admin', 'ceo', 'vedeni', 'management', 'executive'].includes(rank) ||
    dept.includes('veden')
  ) {
    return 'executive';
  }
  if (
    ['accounting', 'ucetni', 'finance'].includes(rank) ||
    dept.includes('účet') ||
    dept.includes('ucet')
  ) {
    return 'accounting';
  }
  if (
    ['manager', 'managers', 'magery'].includes(rank) ||
    dept.includes('manaž') ||
    dept.includes('manaz')
  ) {
    return 'manager';
  }
  return 'none';
}

export function canAccessFinanceModule(role: FinanceRole): boolean {
  return role !== 'none';
}

export function canHardDeleteDraft(role: FinanceRole, isPeriodLocked: boolean): boolean {
  if (isPeriodLocked) return role === 'executive';
  return role === 'manager' || role === 'accounting' || role === 'executive';
}

export function canReverseEntry(role: FinanceRole, status: EntryStatus): boolean {
  if (status !== 'approved' && status !== 'paid') return false;
  return role === 'accounting' || role === 'executive';
}

export function canApproveEntryAtStage(
  role: FinanceRole,
  status: EntryStatus,
  amountNetCzk: number,
  thresholdNetCzk = EXECUTIVE_THRESHOLD_NET_CZK
): boolean {
  if (status === 'pending_manager') {
    return role === 'manager' || role === 'accounting' || role === 'executive';
  }
  if (status === 'pending_accounting') {
    return role === 'accounting' || role === 'executive';
  }
  if (status === 'pending_executive') {
    return role === 'executive';
  }
  if (status === 'approved' && amountNetCzk > thresholdNetCzk) {
    return role === 'executive';
  }
  return false;
}

export function canMarkPaid(role: FinanceRole, entry: FinanceEntry, thresholdNetCzk = EXECUTIVE_THRESHOLD_NET_CZK): boolean {
  if (entry.status !== 'approved') return false;
  if (entry.amountNetCzk > thresholdNetCzk) return role === 'executive';
  return role === 'accounting' || role === 'executive';
}

export function canManageProjectBudget(role: FinanceRole): boolean {
  return role === 'manager' || role === 'accounting' || role === 'executive';
}

export function canApproveProjectBudget(role: FinanceRole): boolean {
  return role === 'executive';
}

export function canLockPeriod(role: FinanceRole, action: 'lock' | 'unlock'): boolean {
  if (action === 'unlock') return role === 'executive';
  return role === 'accounting' || role === 'executive';
}
