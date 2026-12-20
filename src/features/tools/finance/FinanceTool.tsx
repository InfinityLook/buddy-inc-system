import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FolderKanban,
  History,
  Landmark,
  Lock,
  Plus,
  Repeat,
  RotateCcw,
  ShieldCheck,
  Trash2,
  TrendingDown,
  TrendingUp,
  Unlock,
  Upload,
  Users,
  XCircle
} from 'lucide-react';
import { useAuth } from '../../../core/auth/AuthContext';
import { SpotlightCard } from '../../../design-system/surfaces/SpotlightCard';
import {
  buildReversalEntry,
  calculateGrossCzk,
  computeEmployeeWorkloadNetCzk,
  computeFinanceSummary,
  computeProjectConsumptionNetCzk,
  createAuditEvent,
  findDuplicateEntries,
  getNextApprovalStatus,
  validateEntry
} from './financeEngine';
import { commitFinanceSnapshotToGitHub } from './financeGithubSync';
import {
  buildEntriesCsvWithBom,
  loadFinanceSnapshot,
  parseSnapshotJson,
  saveFinanceSnapshot,
  serializeSnapshotJson
} from './financeStorage';
import {
  BudgetIncreaseRequest,
  canAccessFinanceModule,
  canApproveEntryAtStage,
  canApproveProjectBudget,
  canHardDeleteDraft,
  canLockPeriod,
  canManageProjectBudget,
  canMarkPaid,
  canReverseEntry,
  EmployeeAllocation,
  EntryStatus,
  EXECUTIVE_THRESHOLD_NET_CZK,
  FinanceCategory,
  FinanceEntry,
  FinanceEntryType,
  FinanceSnapshotV1,
  ProjectBudget,
  resolveFinanceRole,
  VatRate
} from './financeTypes';

type FinanceTab = 'overview' | 'projects' | 'ledger' | 'approvals' | 'audit';

function formatCzk(value: number): string {
  return new Intl.NumberFormat('cs-CZ', {
    style: 'currency',
    currency: 'CZK',
    maximumFractionDigits: 0
  }).format(value);
}

function shiftDateAndPeriodByMonth(dateStr: string, months = 1): { date: string; period: string } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) {
    const fallbackPeriod = dateStr.slice(0, 7) || '2027-01';
    return { date: `${fallbackPeriod}-01`, period: fallbackPeriod };
  }
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1 + months;
  const day = Number(match[3]);
  const target = new Date(Date.UTC(year, monthIndex, 1));
  const maxDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)
  ).getUTCDate();
  const clampedDay = Math.min(day, maxDay);
  const nextYear = target.getUTCFullYear();
  const nextMonth = String(target.getUTCMonth() + 1).padStart(2, '0');
  const nextDay = String(clampedDay).padStart(2, '0');
  return {
    date: `${nextYear}-${nextMonth}-${nextDay}`,
    period: `${nextYear}-${nextMonth}`
  };
}

const STATUS_LABELS: Record<EntryStatus, { label: string; className: string }> = {
  draft: { label: 'Koncept', className: 'bg-slate-500/20 text-slate-300' },
  pending_manager: { label: 'Čeká na manažera', className: 'bg-amber-500/15 text-amber-300' },
  pending_accounting: { label: 'Čeká na účetní', className: 'bg-indigo-500/20 text-indigo-200' },
  pending_executive: { label: 'Čeká na vedení', className: 'bg-fuchsia-500/20 text-fuchsia-200' },
  approved: { label: 'Schváleno', className: 'bg-cyan-500/20 text-cyan-200' },
  paid: { label: 'Uhrazeno', className: 'bg-emerald-500/15 text-emerald-300' },
  rejected: { label: 'Zamítnuto', className: 'bg-rose-500/15 text-rose-300' },
  reversed: { label: 'Stornováno', className: 'bg-orange-500/15 text-orange-300' }
};

export function FinanceTool() {
  const { user } = useAuth();
  const role = resolveFinanceRole(user.rankId, user.department);
  const hasAccess = canAccessFinanceModule(role);

  const [snapshot, setSnapshot] = useState<FinanceSnapshotV1>(() => loadFinanceSnapshot());
  const [activeTab, setActiveTab] = useState<FinanceTab>('overview');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err' | 'warn'; text: string } | null>(null);

  // Filtry v knize
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | EntryStatus>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');

  // Nová položka v knize
  const [entryDate, setEntryDate] = useState('2026-12-20');
  const [entryTitle, setEntryTitle] = useState('');
  const [entryCounterparty, setEntryCounterparty] = useState('');
  const [entryType, setEntryType] = useState<FinanceEntryType>('expense');
  const [entryCategory, setEntryCategory] = useState<FinanceCategory>('provoz');
  const [entryProjectId, setEntryProjectId] = useState<string>('');
  const [entryAmountNet, setEntryAmountNet] = useState('');
  const [entryVatRate, setEntryVatRate] = useState<VatRate>(21);
  const [entryAllocText, setEntryAllocText] = useState('');
  const [entryRecurring, setEntryRecurring] = useState(false);

  // Nový projekt
  const [prjCode, setPrjCode] = useState('');
  const [prjName, setPrjName] = useState('');
  const [prjPeriod, setPrjPeriod] = useState('2027-Q1');
  const [prjBudget, setPrjBudget] = useState('');
  const [prjContingency, setPrjContingency] = useState('');

  // Žádost o navýšení rozpočtu (per projekt)
  const [openIncreaseProjectId, setOpenIncreaseProjectId] = useState<string | null>(null);
  const [increaseAmount, setIncreaseAmount] = useState('');
  const [increaseReason, setIncreaseReason] = useState('');

  // GitHub commit snapshotu (token jen v paměti komponenty)
  const [ghOwner, setGhOwner] = useState('infinitylook');
  const [ghRepo, setGhRepo] = useState('buddy-inc-system');
  const [ghBranch, setGhBranch] = useState('finance-snapshots');
  const [ghToken, setGhToken] = useState('');
  const [ghCommitting, setGhCommitting] = useState(false);

  useEffect(() => {
    saveFinanceSnapshot(snapshot);
  }, [snapshot]);

  const lockedSet = useMemo(() => new Set(snapshot.lockedPeriods), [snapshot.lockedPeriods]);

  const summary = useMemo(
    () => computeFinanceSummary(snapshot.entries, snapshot.projects),
    [snapshot.entries, snapshot.projects]
  );

  const employeeWorkload = useMemo(
    () => computeEmployeeWorkloadNetCzk(snapshot.entries),
    [snapshot.entries]
  );

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return snapshot.entries.filter((entry) => {
      if (statusFilter !== 'all' && entry.status !== statusFilter) return false;
      if (projectFilter !== 'all' && (entry.projectId ?? '') !== projectFilter) return false;
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        (entry.counterparty ?? '').toLowerCase().includes(q) ||
        entry.category.toLowerCase().includes(q) ||
        entry.allocations.some((a) => a.userName.toLowerCase().includes(q))
      );
    });
  }, [snapshot.entries, searchQuery, statusFilter, projectFilter]);

  const approvalQueue = useMemo(() => {
    return snapshot.entries.filter((e) =>
      canApproveEntryAtStage(role, e.status, e.amountNetCzk, snapshot.executiveThresholdNetCzk)
    );
  }, [snapshot.entries, role, snapshot.executiveThresholdNetCzk]);

  if (!hasAccess) {
    return (
      <SpotlightCard className="flex flex-col items-center justify-center gap-2 p-8 text-center">
        <Lock className="h-8 w-8 text-amber-300" />
        <h3 className="text-base font-semibold text-white">Přístup odepřen</h3>
        <p className="max-w-md text-xs text-slate-400">
          Modul Ekonomika firmy je vyhrazen pro účetní oddělení, vedení a manažery. Aktuální rank:{' '}
          <strong className="text-slate-200">{user.rankId}</strong>.
        </p>
      </SpotlightCard>
    );
  }

  const pushAudit = (
    prev: FinanceSnapshotV1,
    action: Parameters<typeof createAuditEvent>[0]['action'],
    targetType: Parameters<typeof createAuditEvent>[0]['targetType'],
    targetId: string,
    note: string
  ) => [
    createAuditEvent({ actor: user.fullName, role, action, targetType, targetId, note }),
    ...prev.auditLog
  ];

  const parseAllocations = (raw: string): EmployeeAllocation[] => {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    const parts = trimmed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const items: EmployeeAllocation[] = [];
    for (const part of parts) {
      const [nameRaw, shareRaw] = part.split(':').map((s) => s.trim());
      if (!nameRaw) continue;
      const share = shareRaw ? Number(shareRaw.replace('%', '').replace(',', '.')) : NaN;
      items.push({
        userId: nameRaw.toLowerCase().replace(/\s+/g, '-'),
        userName: nameRaw,
        sharePercent: Number.isFinite(share) ? share : Math.round((100 / parts.length) * 100) / 100
      });
    }
    return items;
  };

  const handleAddEntry = (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);

    const amountNet = Number(entryAmountNet.replace(',', '.'));
    const period = entryDate.slice(0, 7);
    const allocations = entryType === 'expense' ? parseAllocations(entryAllocText) : [];
    const now = new Date().toISOString();

    const candidate: FinanceEntry = {
      id: `fin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      period,
      date: entryDate,
      title: entryTitle.trim(),
      counterparty: entryCounterparty.trim() || undefined,
      type: entryType,
      category: entryCategory,
      projectId: entryProjectId || undefined,
      allocations,
      amountNetCzk: amountNet,
      vatRate: entryVatRate,
      status: 'draft',
      recurringTemplate: entryRecurring || undefined,
      createdBy: user.fullName,
      createdAt: now,
      updatedAt: now
    };

    const validation = validateEntry(candidate, snapshot.projects, lockedSet, role, true);
    if (!validation.ok) {
      setNotice({ type: 'err', text: validation.errors.join(' ') });
      return;
    }

    const dupes = findDuplicateEntries(candidate, snapshot.entries);
    setSnapshot((prev) => ({
      ...prev,
      entries: [candidate, ...prev.entries],
      auditLog: pushAudit(
        prev,
        'create',
        'entry',
        candidate.id,
        `Vytvořen koncept${candidate.recurringTemplate ? ' (opakující se)' : ''}: ${candidate.title} (${formatCzk(candidate.amountNetCzk)} bez DPH)`
      )
    }));

    setEntryTitle('');
    setEntryCounterparty('');
    setEntryAmountNet('');
    setEntryAllocText('');
    setEntryRecurring(false);

    if (dupes.length > 0) {
      setNotice({
        type: 'warn',
        text: `Položka uložena jako koncept, ale nalezena možná duplicita (${dupes.length}× shodné datum, protistrana a částka).`
      });
    } else if (validation.warnings.length > 0) {
      setNotice({ type: 'warn', text: `Koncept uložen. Upozornění: ${validation.warnings.join(' ')}` });
    } else {
      setNotice({ type: 'ok', text: 'Koncept byl uložen do účetní knihy.' });
    }
  };

  const handleRepeatNextPeriod = (entry: FinanceEntry) => {
    setNotice(null);
    const next = shiftDateAndPeriodByMonth(entry.date, 1);
    const now = new Date().toISOString();

    const cloned: FinanceEntry = {
      ...entry,
      id: `fin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: next.date,
      period: next.period,
      status: 'draft',
      reversalOfId: undefined,
      reversedById: undefined,
      rejectionReason: undefined,
      recurringTemplate: true,
      createdBy: user.fullName,
      createdAt: now,
      updatedAt: now
    };

    const dupes = findDuplicateEntries(cloned, snapshot.entries);
    setSnapshot((prev) => ({
      ...prev,
      entries: [cloned, ...prev.entries],
      auditLog: pushAudit(
        prev,
        'create',
        'entry',
        cloned.id,
        `Opakování položky do období ${next.period}: ${cloned.title} (${formatCzk(cloned.amountNetCzk)} bez DPH)`
      )
    }));

    setNotice({
      type: dupes.length > 0 ? 'warn' : 'ok',
      text:
        dupes.length > 0
          ? `Vytvořen koncept pro ${next.period}, ale v tomto období už existuje podobná položka.`
          : `Vytvořen nový koncept pro období ${next.period} (${cloned.title}).`
    });
  };

  const handleAdvanceStatus = (entry: FinanceEntry) => {
    const nextStatus = getNextApprovalStatus(
      entry.status,
      entry.amountNetCzk,
      snapshot.executiveThresholdNetCzk
    );
    if (nextStatus === entry.status) return;

    const action = entry.status === 'draft' ? 'submit' : 'approve';
    setSnapshot((prev) => ({
      ...prev,
      entries: prev.entries.map((item) =>
        item.id === entry.id
          ? { ...item, status: nextStatus, updatedAt: new Date().toISOString() }
          : item
      ),
      auditLog: pushAudit(
        prev,
        action,
        'entry',
        entry.id,
        `Posun stavu ${entry.status} → ${nextStatus} (${entry.title})`
      )
    }));
  };

  const handleRejectEntry = (entry: FinanceEntry) => {
    const reason = window.prompt('Zadej důvod zamítnutí:');
    if (!reason || !reason.trim()) return;

    setSnapshot((prev) => ({
      ...prev,
      entries: prev.entries.map((item) =>
        item.id === entry.id
          ? {
              ...item,
              status: 'rejected',
              rejectionReason: reason.trim(),
              updatedAt: new Date().toISOString()
            }
          : item
      ),
      auditLog: pushAudit(prev, 'reject', 'entry', entry.id, `Zamítnuto: ${reason.trim()}`)
    }));
  };

  const handleMarkPaid = (entry: FinanceEntry) => {
    if (!canMarkPaid(role, entry, snapshot.executiveThresholdNetCzk)) return;
    setSnapshot((prev) => ({
      ...prev,
      entries: prev.entries.map((item) =>
        item.id === entry.id
          ? { ...item, status: 'paid', updatedAt: new Date().toISOString() }
          : item
      ),
      auditLog: pushAudit(prev, 'mark_paid', 'entry', entry.id, `Označeno jako uhrazené: ${entry.title}`)
    }));
  };

  const handleReverse = (entry: FinanceEntry) => {
    if (!canReverseEntry(role, entry.status)) return;
    const reason = window.prompt('Zadej důvod storna / dobropisu:');
    if (!reason || !reason.trim()) return;

    const reversal = buildReversalEntry(entry, user.fullName, reason.trim());
    setSnapshot((prev) => ({
      ...prev,
      entries: [
        reversal,
        ...prev.entries.map((item) =>
          item.id === entry.id
            ? {
                ...item,
                status: 'reversed' as const,
                reversedById: reversal.id,
                updatedAt: new Date().toISOString()
              }
            : item
        )
      ],
      auditLog: pushAudit(
        prev,
        'reverse',
        'entry',
        entry.id,
        `Storno položky ${entry.title}: ${reason.trim()}`
      )
    }));
  };

  const handleDeleteDraft = (entry: FinanceEntry) => {
    if (entry.status !== 'draft') return;
    if (!canHardDeleteDraft(role, lockedSet.has(entry.period))) return;

    setSnapshot((prev) => ({
      ...prev,
      entries: prev.entries.filter((item) => item.id !== entry.id),
      auditLog: pushAudit(prev, 'delete_draft', 'entry', entry.id, `Smazán koncept: ${entry.title}`)
    }));
  };

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageProjectBudget(role)) return;
    const budget = Number(prjBudget.replace(',', '.'));
    const contingency = Number((prjContingency || '0').replace(',', '.'));
    if (!prjCode.trim() || !prjName.trim() || !Number.isFinite(budget) || budget <= 0) {
      setNotice({ type: 'err', text: 'Vyplň kód, název a kladný rozpočet projektu.' });
      return;
    }

    const project: ProjectBudget = {
      id: `prj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      code: prjCode.trim().toUpperCase(),
      name: prjName.trim(),
      period: prjPeriod.trim() || '2027-Q1',
      managerId: user.id,
      managerName: user.fullName,
      budgetNetCzk: budget,
      contingencyNetCzk: Number.isFinite(contingency) && contingency >= 0 ? contingency : 0,
      status: role === 'executive' ? 'active' : 'planned',
      approvedByExecutive: role === 'executive',
      increaseRequests: []
    };

    setSnapshot((prev) => ({
      ...prev,
      projects: [project, ...prev.projects],
      auditLog: pushAudit(
        prev,
        'create',
        'project',
        project.id,
        `Založen rozpočet projektu ${project.code}: ${formatCzk(project.budgetNetCzk)} bez DPH`
      )
    }));

    setPrjCode('');
    setPrjName('');
    setPrjBudget('');
    setPrjContingency('');
    setNotice({
      type: 'ok',
      text: project.approvedByExecutive
        ? 'Projektový rozpočet byl založen a schválen vedením.'
        : 'Projektový rozpočet byl založen a čeká na schválení vedením.'
    });
  };

  const handleApproveProject = (project: ProjectBudget) => {
    if (!canApproveProjectBudget(role)) return;
    setSnapshot((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === project.id ? { ...p, approvedByExecutive: true, status: 'active' } : p
      ),
      auditLog: pushAudit(prev, 'approve', 'project', project.id, `Schválen rozpočet ${project.code}`)
    }));
  };

  const handleSubmitIncreaseRequest = (e: React.FormEvent, project: ProjectBudget) => {
    e.preventDefault();
    setNotice(null);
    if (!canManageProjectBudget(role)) return;

    const amount = Number(increaseAmount.replace(',', '.'));
    if (!Number.isFinite(amount) || amount <= 0 || !increaseReason.trim()) {
      setNotice({ type: 'err', text: 'U žádosti o navýšení vyplň kladnou částku i zdůvodnění.' });
      return;
    }

    const req: BudgetIncreaseRequest = {
      id: `inc-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      requestedNetCzk: amount,
      reason: increaseReason.trim(),
      requestedBy: user.fullName,
      requestedAt: new Date().toISOString(),
      status: 'pending'
    };

    setSnapshot((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === project.id ? { ...p, increaseRequests: [req, ...p.increaseRequests] } : p
      ),
      auditLog: pushAudit(
        prev,
        'request_budget_increase',
        'project',
        project.id,
        `Žádost o navýšení ${project.code} o ${formatCzk(amount)} bez DPH: ${req.reason}`
      )
    }));

    setIncreaseAmount('');
    setIncreaseReason('');
    setOpenIncreaseProjectId(null);
    setNotice({ type: 'ok', text: `Žádost o navýšení rozpočtu ${project.code} odeslána vedení.` });
  };

  const handleReviewIncreaseRequest = (
    project: ProjectBudget,
    requestId: string,
    decision: 'approved' | 'rejected'
  ) => {
    if (!canApproveProjectBudget(role)) return;
    const now = new Date().toISOString();
    const targetReq = project.increaseRequests.find((r) => r.id === requestId);
    if (!targetReq) return;

    setSnapshot((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => {
        if (p.id !== project.id) return p;
        const nextBudget =
          decision === 'approved' ? p.budgetNetCzk + targetReq.requestedNetCzk : p.budgetNetCzk;
        return {
          ...p,
          budgetNetCzk: nextBudget,
          increaseRequests: p.increaseRequests.map((r) =>
            r.id === requestId
              ? { ...r, status: decision, reviewedBy: user.fullName, reviewedAt: now }
              : r
          )
        };
      }),
      auditLog: pushAudit(
        prev,
        decision === 'approved' ? 'approve_budget_increase' : 'reject',
        'project',
        project.id,
        decision === 'approved'
          ? `Schváleno navýšení ${project.code} o ${formatCzk(targetReq.requestedNetCzk)} bez DPH`
          : `Zamítnuto navýšení ${project.code} (${formatCzk(targetReq.requestedNetCzk)})`
      )
    }));
  };

  const handleToggleLockPeriod = (period: string) => {
    const isLocked = lockedSet.has(period);
    const action = isLocked ? 'unlock' : 'lock';
    if (!canLockPeriod(role, action)) return;

    setSnapshot((prev) => ({
      ...prev,
      lockedPeriods: isLocked
        ? prev.lockedPeriods.filter((p) => p !== period)
        : [...prev.lockedPeriods, period].sort(),
      auditLog: pushAudit(
        prev,
        isLocked ? 'unlock_period' : 'lock_period',
        'period',
        period,
        isLocked ? `Odemčeno období ${period}` : `Uzamčeno období ${period}`
      )
    }));
  };

  const downloadFile = (content: string, filename: string, mimeType: string) => {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseSnapshotJson(text);
      setSnapshot({
        ...parsed,
        auditLog: pushAudit(
          parsed,
          'import_snapshot',
          'snapshot',
          file.name,
          `Import snapshotu z ${file.name}`
        )
      });
      setNotice({ type: 'ok', text: `Snapshot ${file.name} byl úspěšně načten.` });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Chyba při importu JSON snapshotu.'
      });
    } finally {
      e.target.value = '';
    }
  };

  const canCommitFinanceSnapshot = role === 'accounting' || role === 'executive';

  const handleCommitSnapshotToGitHub = async () => {
    if (!canCommitFinanceSnapshot) {
      setNotice({
        type: 'err',
        text: 'Commit snapshotů na GitHub má povolený jen účetní nebo vedení.'
      });
      return;
    }

    setGhCommitting(true);
    setNotice(null);
    try {
      const result = await commitFinanceSnapshotToGitHub(
        snapshot,
        {
          owner: ghOwner,
          repo: ghRepo,
          branch: ghBranch,
          pathPrefix: 'snapshots',
          token: ghToken
        },
        user.fullName
      );

      setSnapshot((prev) => ({
        ...prev,
        auditLog: pushAudit(
          prev,
          'import_snapshot',
          'snapshot',
          result.path,
          `GitHub commit ${result.path}${result.commitSha ? ` (${result.commitSha.slice(0, 7)})` : ''}`
        )
      }));

      setNotice({
        type: 'ok',
        text: `Snapshot uložen na GitHub: ${result.path}${result.commitSha ? ` · commit ${result.commitSha.slice(0, 7)}` : ''}.`
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Commit na GitHub se nezdařil.'
      });
    } finally {
      setGhCommitting(false);
    }
  };

  const tabs: Array<{ id: FinanceTab; label: string; icon: typeof Landmark; badge?: number }> = [
    { id: 'overview', label: 'Přehled', icon: Landmark },
    { id: 'projects', label: 'Projekty & rozpočty', icon: FolderKanban },
    { id: 'ledger', label: 'Kniha & zaměstnanci', icon: FileSpreadsheet },
    { id: 'approvals', label: 'Schvalování', icon: ShieldCheck, badge: approvalQueue.length },
    { id: 'audit', label: 'Audit & export', icon: History }
  ];

  const currentPeriod = '2026-12';
  const currentPeriodLocked = lockedSet.has(currentPeriod);

  return (
    <div className="space-y-4">
      {/* Horní stavový pruh */}
      <SpotlightCard className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
            <Landmark className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-semibold text-white">Ekonomika firmy</div>
            <div className="text-[11px] text-slate-400">
              Role: <strong className="text-cyan-200">{role}</strong> · Limit vedení:{' '}
              {formatCzk(snapshot.executiveThresholdNetCzk)} bez DPH
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleToggleLockPeriod(currentPeriod)}
            disabled={!canLockPeriod(role, currentPeriodLocked ? 'unlock' : 'lock')}
            className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {currentPeriodLocked ? (
              <>
                <Unlock className="h-3.5 w-3.5 text-amber-300" />
                Odemknout {currentPeriod}
              </>
            ) : (
              <>
                <Lock className="h-3.5 w-3.5 text-slate-300" />
                Uzamknout {currentPeriod}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              downloadFile(
                buildEntriesCsvWithBom(snapshot.entries),
                `buddy-finance-${new Date().toISOString().slice(0, 10)}.csv`,
                'text/csv;charset=utf-8'
              )
            }
            className="flex items-center gap-1.5 rounded-xl border border-cyan-400/30 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </SpotlightCard>

      {/* Záložky */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition ${
                active
                  ? 'border-cyan-400/60 bg-cyan-500/20 text-white'
                  : 'border-white/10 bg-[#111520] text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
              {typeof tab.badge === 'number' && tab.badge > 0 && (
                <span className="rounded-full bg-fuchsia-500/25 px-1.5 py-0.5 text-[10px] text-fuchsia-200">
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {notice && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
            notice.type === 'err'
              ? 'border-rose-400/30 bg-rose-500/15 text-rose-200'
              : notice.type === 'warn'
                ? 'border-amber-400/30 bg-amber-500/15 text-amber-200'
                : 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200'
          }`}
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{notice.text}</span>
        </div>
      )}

      {/* ZÁLOŽKA 1: PŘEHLED */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <SpotlightCard className="p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Realizovaný cashflow (paid)</span>
                <TrendingUp className="h-4 w-4 text-emerald-400" />
              </div>
              <div
                className={`mt-1.5 text-lg font-semibold ${
                  summary.realizedCashflowCzk >= 0 ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {formatCzk(summary.realizedCashflowCzk)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Příjmy: {formatCzk(summary.paidIncomeGrossCzk)} · Výdaje:{' '}
                {formatCzk(summary.paidExpenseGrossCzk)}
              </div>
            </SpotlightCard>

            <SpotlightCard className="p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>Schválené závazky / Rezervace</span>
                <TrendingDown className="h-4 w-4 text-amber-400" />
              </div>
              <div className="mt-1.5 text-lg font-semibold text-cyan-200">
                {formatCzk(summary.approvedCommitmentsNetCzk)}
              </div>
              <div className="mt-1 text-[11px] text-amber-300">
                Ve schvalování: {formatCzk(summary.reservedPendingNetCzk)}
              </div>
            </SpotlightCard>

            <SpotlightCard className="p-4">
              <div className="text-xs text-slate-400">Čerpání schválených rozpočtů</div>
              <div className="mt-1.5 text-lg font-semibold text-indigo-200">
                {summary.budgetUtilizationRatio === null
                  ? '—'
                  : `${(summary.budgetUtilizationRatio * 100).toFixed(1)} %`}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                {formatCzk(summary.budgetConsumedNetCzk)} z {formatCzk(summary.totalBudgetNetCzk)}
              </div>
            </SpotlightCard>

            <SpotlightCard className="p-4">
              <div className="text-xs text-slate-400">Odhad DPH bilance (orientační)</div>
              <div className="mt-1.5 text-lg font-semibold text-white">
                {formatCzk(summary.estimatedVatBalanceCzk)}
              </div>
              <div className="mt-1 text-[11px] text-fuchsia-300">
                Čeká na vedení: {summary.pendingExecutiveCount} · Po splatnosti:{' '}
                {summary.overdueCount}
              </div>
            </SpotlightCard>
          </div>

          <SpotlightCard className="p-4">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
              <Users className="h-4 w-4 text-cyan-300" />
              <span>Rozpad výdajů na zaměstnance</span>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries(employeeWorkload).length === 0 ? (
                <div className="text-xs text-slate-500">Zatím žádné alokované výdaje.</div>
              ) : (
                Object.entries(employeeWorkload).map(([id, data]) => (
                  <div
                    key={id}
                    className="rounded-xl border border-white/10 bg-[#0A0D14]/80 p-3 text-xs"
                  >
                    <div className="font-medium text-white">{data.userName}</div>
                    <div className="mt-1 font-mono text-cyan-300">
                      {formatCzk(data.allocatedNetCzk)} bez DPH
                    </div>
                    <div className="text-[10px] text-slate-500">Položek: {data.entriesCount}</div>
                  </div>
                ))
              )}
            </div>
          </SpotlightCard>
        </div>
      )}

      {/* ZÁLOŽKA 2: PROJEKTY & ROZPOČTY */}
      {activeTab === 'projects' && (
        <div className="space-y-4">
          {canManageProjectBudget(role) && (
            <SpotlightCard className="p-4">
              <div className="mb-3 text-sm font-semibold text-white">
                Založit rozpočet budoucího projektu
              </div>
              <form onSubmit={handleCreateProject} className="grid gap-2.5 sm:grid-cols-6">
                <input
                  type="text"
                  value={prjCode}
                  onChange={(e) => setPrjCode(e.target.value)}
                  placeholder="Kód (PRJ-27-02)"
                  className="rounded-xl border border-white/10 bg-[#0A0D14] px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
                />
                <input
                  type="text"
                  value={prjName}
                  onChange={(e) => setPrjName(e.target.value)}
                  placeholder="Název projektu..."
                  className="rounded-xl border border-white/10 bg-[#0A0D14] px-3 py-2 text-xs text-white outline-none focus:border-cyan-400 sm:col-span-2"
                />
                <input
                  type="text"
                  value={prjPeriod}
                  onChange={(e) => setPrjPeriod(e.target.value)}
                  placeholder="Období (2027-Q1)"
                  className="rounded-xl border border-white/10 bg-[#0A0D14] px-3 py-2 text-xs text-white outline-none"
                />
                <input
                  type="number"
                  value={prjBudget}
                  onChange={(e) => setPrjBudget(e.target.value)}
                  placeholder="Rozpočet CZK"
                  className="rounded-xl border border-white/10 bg-[#0A0D14] px-3 py-2 text-xs text-white outline-none"
                />
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    value={prjContingency}
                    onChange={(e) => setPrjContingency(e.target.value)}
                    placeholder="Rezerva"
                    className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#0A0D14] px-2.5 py-2 text-xs text-white outline-none"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-cyan-500/20 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/30"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </form>
            </SpotlightCard>
          )}

          <div className="grid gap-3 md:grid-cols-2">
            {snapshot.projects.map((project) => {
              const { committedNetCzk, reservedNetCzk } = computeProjectConsumptionNetCzk(
                project.id,
                snapshot.entries
              );
              const totalLimit = project.budgetNetCzk + project.contingencyNetCzk;
              const pct =
                totalLimit > 0 ? ((committedNetCzk + reservedNetCzk) / totalLimit) * 100 : 0;
              const isIncreaseOpen = openIncreaseProjectId === project.id;

              return (
                <SpotlightCard key={project.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono text-[11px] text-cyan-300">
                        {project.code} · {project.period}
                      </div>
                      <div className="text-sm font-semibold text-white">{project.name}</div>
                      <div className="text-[11px] text-slate-400">
                        Správce: {project.managerName}
                      </div>
                    </div>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-medium ${
                        project.approvedByExecutive
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      {project.approvedByExecutive ? 'Schváleno vedením' : 'Čeká na vedení'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <div className="text-[10px] text-slate-500">Limit + rezerva</div>
                      <div className="font-mono text-white">{formatCzk(totalLimit)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Schváleno/paid</div>
                      <div className="font-mono text-emerald-300">{formatCzk(committedNetCzk)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-500">Rezervace</div>
                      <div className="font-mono text-amber-300">{formatCzk(reservedNetCzk)}</div>
                    </div>
                  </div>

                  <div className="h-2 overflow-hidden rounded-full bg-white/10">
                    <div
                      className={`h-full rounded-full ${
                        pct > 100 ? 'bg-rose-500' : pct > 80 ? 'bg-amber-400' : 'bg-cyan-400'
                      }`}
                      style={{ width: `${Math.min(pct, 100)}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className={pct > 100 ? 'text-rose-300' : 'text-slate-400'}>
                      Využití: {pct.toFixed(1)} %
                    </span>
                    <div className="flex items-center gap-1.5">
                      {canManageProjectBudget(role) && (
                        <button
                          type="button"
                          onClick={() => {
                            setOpenIncreaseProjectId(isIncreaseOpen ? null : project.id);
                            setIncreaseAmount('');
                            setIncreaseReason('');
                          }}
                          className="rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-slate-200 hover:bg-white/10"
                        >
                          {isIncreaseOpen ? 'Zavřít žádost' : 'Žádost o navýšení'}
                        </button>
                      )}
                      {!project.approvedByExecutive && canApproveProjectBudget(role) && (
                        <button
                          type="button"
                          onClick={() => handleApproveProject(project)}
                          className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-emerald-200 hover:bg-emerald-500/30"
                        >
                          Schválit rozpočet
                        </button>
                      )}
                    </div>
                  </div>

                  {isIncreaseOpen && (
                    <form
                      onSubmit={(e) => handleSubmitIncreaseRequest(e, project)}
                      className="space-y-2 rounded-xl border border-white/10 bg-[#0A0D14]/85 p-3 text-xs"
                    >
                      <div className="font-medium text-cyan-200">
                        Nová žádost o navýšení rozpočtu (bez DPH)
                      </div>
                      <div className="grid gap-2 sm:grid-cols-3">
                        <input
                          type="number"
                          value={increaseAmount}
                          onChange={(e) => setIncreaseAmount(e.target.value)}
                          placeholder="Částka CZK"
                          className="rounded-lg border border-white/10 bg-[#111520] px-2.5 py-1.5 text-white outline-none"
                        />
                        <input
                          type="text"
                          value={increaseReason}
                          onChange={(e) => setIncreaseReason(e.target.value)}
                          placeholder="Důvod navýšení..."
                          className="rounded-lg border border-white/10 bg-[#111520] px-2.5 py-1.5 text-white outline-none sm:col-span-2"
                        />
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          className="rounded-lg bg-cyan-500/20 px-3 py-1.5 font-medium text-cyan-200 hover:bg-cyan-500/30"
                        >
                          Odeslat vedení
                        </button>
                      </div>
                    </form>
                  )}

                  {project.increaseRequests.length > 0 && (
                    <div className="space-y-1.5 border-t border-white/10 pt-2 text-[11px]">
                      {project.increaseRequests.map((req) => (
                        <div
                          key={req.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#0A0D14]/70 px-2.5 py-1.5"
                        >
                          <div>
                            <span className="font-mono text-cyan-200">
                              +{formatCzk(req.requestedNetCzk)}
                            </span>{' '}
                            <span className="text-slate-300">{req.reason}</span>{' '}
                            <span className="text-slate-500">({req.requestedBy})</span>
                          </div>
                          {req.status === 'pending' ? (
                            canApproveProjectBudget(role) ? (
                              <div className="flex gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleReviewIncreaseRequest(project, req.id, 'approved')
                                  }
                                  className="rounded bg-emerald-500/20 px-2 py-0.5 text-emerald-200 hover:bg-emerald-500/30"
                                >
                                  Schválit
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleReviewIncreaseRequest(project, req.id, 'rejected')
                                  }
                                  className="rounded bg-rose-500/20 px-2 py-0.5 text-rose-200 hover:bg-rose-500/30"
                                >
                                  Zamítnout
                                </button>
                              </div>
                            ) : (
                              <span className="text-amber-300">Čeká na vedení</span>
                            )
                          ) : (
                            <span
                              className={
                                req.status === 'approved' ? 'text-emerald-300' : 'text-rose-300'
                              }
                            >
                              {req.status === 'approved' ? 'Schváleno' : 'Zamítnuto'}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </SpotlightCard>
              );
            })}
          </div>
        </div>
      )}

      {/* ZÁLOŽKA 3: KNIHA & ZAMĚSTNANCI */}
      {activeTab === 'ledger' && (
        <div className="space-y-4">
          <SpotlightCard className="p-4">
            <div className="mb-3 text-sm font-semibold text-white">Nová účetní položka (koncept)</div>
            <form onSubmit={handleAddEntry} className="grid gap-2.5 sm:grid-cols-6">
              <input
                type="date"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className="rounded-xl border border-white/10 bg-[#0A0D14] px-3 py-2 text-xs text-white outline-none"
              />
              <input
                type="text"
                value={entryTitle}
                onChange={(e) => setEntryTitle(e.target.value)}
                placeholder="Název položky / faktury"
                className="rounded-xl border border-white/10 bg-[#0A0D14] px-3 py-2 text-xs text-white outline-none sm:col-span-2"
              />
              <input
                type="text"
                value={entryCounterparty}
                onChange={(e) => setEntryCounterparty(e.target.value)}
                placeholder="Protistrana / dodavatel"
                className="rounded-xl border border-white/10 bg-[#0A0D14] px-3 py-2 text-xs text-white outline-none"
              />
              <select
                value={entryType}
                onChange={(e) => setEntryType(e.target.value as FinanceEntryType)}
                className="rounded-xl border border-white/10 bg-[#0A0D14] px-3 py-2 text-xs text-white outline-none"
              >
                <option value="expense">Výdaj</option>
                <option value="income">Příjem</option>
              </select>
              <select
                value={entryCategory}
                onChange={(e) => setEntryCategory(e.target.value as FinanceCategory)}
                className="rounded-xl border border-white/10 bg-[#0A0D14] px-3 py-2 text-xs text-white outline-none"
              >
                <option value="provoz">Provoz</option>
                <option value="mzdy">Mzdy</option>
                <option value="software">Software</option>
                <option value="dodavatelé">Dodavatelé</option>
                <option value="daně">Daně</option>
                <option value="tržby">Tržby</option>
                <option value="ostatní">Ostatní</option>
              </select>

              <select
                value={entryProjectId}
                onChange={(e) => setEntryProjectId(e.target.value)}
                className="rounded-xl border border-white/10 bg-[#0A0D14] px-3 py-2 text-xs text-white outline-none sm:col-span-2"
              >
                <option value="">Bez projektu</option>
                {snapshot.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} – {p.name}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={entryAllocText}
                onChange={(e) => setEntryAllocText(e.target.value)}
                placeholder="Zaměstnanci: Jan:60, Eva:40"
                className="rounded-xl border border-white/10 bg-[#0A0D14] px-3 py-2 text-xs text-white outline-none sm:col-span-2"
              />

              <div className="flex flex-wrap items-center gap-1.5 sm:col-span-2">
                <input
                  type="number"
                  value={entryAmountNet}
                  onChange={(e) => setEntryAmountNet(e.target.value)}
                  placeholder="Základ bez DPH"
                  className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#0A0D14] px-2.5 py-2 text-xs text-white outline-none"
                />
                <select
                  value={entryVatRate}
                  onChange={(e) => setEntryVatRate(Number(e.target.value) as VatRate)}
                  className="rounded-xl border border-white/10 bg-[#0A0D14] px-2 py-2 text-xs text-white outline-none"
                >
                  <option value={21}>21%</option>
                  <option value={12}>12%</option>
                  <option value={0}>0%</option>
                </select>
                <label className="flex cursor-pointer items-center gap-1 rounded-xl border border-white/10 bg-[#0A0D14] px-2.5 py-2 text-[11px] text-slate-300">
                  <input
                    type="checkbox"
                    checked={entryRecurring}
                    onChange={(e) => setEntryRecurring(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  Opakovat
                </label>
                <button
                  type="submit"
                  className="flex items-center gap-1 rounded-xl bg-cyan-500/20 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/30"
                >
                  <Plus className="h-4 w-4" />
                  Uložit
                </button>
              </div>
            </form>
          </SpotlightCard>

          <SpotlightCard className="p-4">
            <div className="mb-3 flex flex-wrap gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Hledat položku, dodavatele, zaměstnance..."
                className="min-w-52 flex-1 rounded-xl border border-white/10 bg-[#0A0D14] px-3 py-1.5 text-xs text-white outline-none"
              />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | EntryStatus)}
                className="rounded-xl border border-white/10 bg-[#0A0D14] px-3 py-1.5 text-xs text-white outline-none"
              >
                <option value="all">Všechny stavy</option>
                {Object.entries(STATUS_LABELS).map(([key, cfg]) => (
                  <option key={key} value={key}>
                    {cfg.label}
                  </option>
                ))}
              </select>
              <select
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
                className="rounded-xl border border-white/10 bg-[#0A0D14] px-3 py-1.5 text-xs text-white outline-none"
              >
                <option value="all">Všechny projekty</option>
                {snapshot.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-slate-400">
                  <tr>
                    <th className="py-2 pr-3">Datum</th>
                    <th className="py-2 pr-3">Položka & alokace</th>
                    <th className="py-2 pr-3 text-right">Základ / S DPH</th>
                    <th className="py-2 pr-3">Stav</th>
                    <th className="py-2 text-right">Akce</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {filteredEntries.map((entry) => {
                    const gross = calculateGrossCzk(entry.amountNetCzk, entry.vatRate);
                    const statusCfg = STATUS_LABELS[entry.status];
                    const canAdvance =
                      entry.status === 'draft' ||
                      canApproveEntryAtStage(
                        role,
                        entry.status,
                        entry.amountNetCzk,
                        snapshot.executiveThresholdNetCzk
                      );

                    return (
                      <tr key={entry.id} className="text-slate-200">
                        <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-400">
                          {entry.date}
                        </td>
                        <td className="py-2.5 pr-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium text-white">{entry.title}</span>
                            {entry.recurringTemplate && (
                              <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] text-indigo-200">
                                opakující se
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {entry.category}
                            {entry.counterparty ? ` · ${entry.counterparty}` : ''}
                            {entry.allocations.length > 0
                              ? ` · ${entry.allocations
                                  .map((a) => `${a.userName} ${a.sharePercent}%`)
                                  .join(', ')}`
                              : ''}
                          </div>
                        </td>
                        <td
                          className={`py-2.5 pr-3 text-right font-mono ${
                            entry.type === 'income' ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          <div>
                            {entry.type === 'income' ? '+' : '-'}
                            {formatCzk(entry.amountNetCzk)}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            s DPH: {formatCzk(gross)}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-medium ${statusCfg.className}`}
                          >
                            {statusCfg.label}
                          </span>
                        </td>
                        <td className="py-2.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            {entry.recurringTemplate && (
                              <button
                                type="button"
                                onClick={() => handleRepeatNextPeriod(entry)}
                                title="Vytvořit koncept v dalším období"
                                className="rounded-lg bg-indigo-500/20 p-1 text-indigo-200 hover:bg-indigo-500/30"
                              >
                                <Repeat className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {canAdvance && (
                              <button
                                type="button"
                                onClick={() => handleAdvanceStatus(entry)}
                                title={
                                  entry.status === 'draft' ? 'Odeslat ke schválení' : 'Schválit'
                                }
                                className="rounded-lg bg-emerald-500/20 p-1 text-emerald-200 hover:bg-emerald-500/30"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {canMarkPaid(role, entry, snapshot.executiveThresholdNetCzk) && (
                              <button
                                type="button"
                                onClick={() => handleMarkPaid(entry)}
                                title="Označit jako uhrazené"
                                className="rounded-lg bg-cyan-500/20 px-1.5 py-1 text-[10px] text-cyan-200 hover:bg-cyan-500/30"
                              >
                                Paid
                              </button>
                            )}
                            {canReverseEntry(role, entry.status) && (
                              <button
                                type="button"
                                onClick={() => handleReverse(entry)}
                                title="Storno / dobropis"
                                className="rounded-lg bg-orange-500/20 p-1 text-orange-200 hover:bg-orange-500/30"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {entry.status === 'draft' &&
                              canHardDeleteDraft(role, lockedSet.has(entry.period)) && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteDraft(entry)}
                                  title="Smazat koncept"
                                  className="rounded-lg p-1 text-slate-500 hover:bg-white/10 hover:text-rose-400"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </SpotlightCard>
        </div>
      )}

      {/* ZÁLOŽKA 4: SCHVALOVACÍ FRONTA */}
      {activeTab === 'approvals' && (
        <SpotlightCard className="space-y-3 p-4">
          <div className="text-sm font-semibold text-white">
            Položky čekající na tvoje schválení ({approvalQueue.length})
          </div>
          {approvalQueue.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-slate-400">
              Ve frontě nejsou žádné položky pro roli <strong>{role}</strong>.
            </div>
          ) : (
            <div className="space-y-2">
              {approvalQueue.map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0A0D14]/80 p-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-white">{entry.title}</div>
                    <div className="text-[11px] text-slate-400">
                      {entry.date} · {formatCzk(entry.amountNetCzk)} bez DPH ·{' '}
                      {STATUS_LABELS[entry.status].label}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleAdvanceStatus(entry)}
                      className="flex items-center gap-1 rounded-xl bg-emerald-500/20 px-3 py-1.5 text-emerald-200 hover:bg-emerald-500/30"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Schválit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRejectEntry(entry)}
                      className="flex items-center gap-1 rounded-xl bg-rose-500/20 px-3 py-1.5 text-rose-200 hover:bg-rose-500/30"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Zamítnout
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SpotlightCard>
      )}

      {/* ZÁLOŽKA 5: AUDIT & EXPORT */}
      {activeTab === 'audit' && (
        <div className="space-y-4">
          <SpotlightCard className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="text-xs text-slate-300">
              Záloha a přenos kompletní ekonomiky firmy (kniha, projekty, audit log) jako JSON
              snapshot.
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  downloadFile(
                    serializeSnapshotJson(snapshot),
                    `buddy-finance-snapshot-${new Date().toISOString().slice(0, 10)}.json`,
                    'application/json'
                  )
                }
                className="flex items-center gap-1.5 rounded-xl bg-indigo-500/20 px-3 py-1.5 text-xs font-medium text-indigo-200 hover:bg-indigo-500/30"
              >
                <Download className="h-3.5 w-3.5" />
                Export JSON snapshot
              </button>

              <label className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/10">
                <Upload className="h-3.5 w-3.5" />
                Import JSON
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportJson}
                  className="hidden"
                />
              </label>
            </div>
          </SpotlightCard>

          <SpotlightCard className="space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-white">Přímý commit snapshotu na GitHub</div>
              <span className="text-[11px] text-slate-400">
                Token zůstává jen v paměti (necommitne se do JSONu)
              </span>
            </div>

            <div className="grid gap-2 sm:grid-cols-4">
              <input
                type="text"
                value={ghOwner}
                onChange={(e) => setGhOwner(e.target.value)}
                placeholder="Owner"
                className="rounded-xl border border-white/10 bg-[#0A0D14] px-3 py-1.5 text-xs text-white outline-none"
              />
              <input
                type="text"
                value={ghRepo}
                onChange={(e) => setGhRepo(e.target.value)}
                placeholder="Repo"
                className="rounded-xl border border-white/10 bg-[#0A0D14] px-3 py-1.5 text-xs text-white outline-none"
              />
              <input
                type="text"
                value={ghBranch}
                onChange={(e) => setGhBranch(e.target.value)}
                placeholder="Větev (např. finance-snapshots)"
                className="rounded-xl border border-white/10 bg-[#0A0D14] px-3 py-1.5 text-xs text-white outline-none"
              />
              <input
                type="password"
                value={ghToken}
                onChange={(e) => setGhToken(e.target.value)}
                placeholder="GitHub PAT (contents:write)"
                className="rounded-xl border border-white/10 bg-[#0A0D14] px-3 py-1.5 text-xs text-white outline-none"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={ghCommitting || !canCommitFinanceSnapshot || !ghToken.trim()}
                onClick={handleCommitSnapshotToGitHub}
                className="flex items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/20 px-3.5 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/30 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Upload className="h-3.5 w-3.5" />
                {ghCommitting ? 'Odesílám commit...' : 'Commit JSON na GitHub'}
              </button>
            </div>
          </SpotlightCard>

          <SpotlightCard className="p-4">
            <div className="mb-3 text-sm font-semibold text-white">Audit log</div>
            <div className="space-y-2">
              {snapshot.auditLog.slice(0, 50).map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-[#0A0D14]/70 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-medium text-white">{ev.actor}</span>{' '}
                    <span className="text-slate-500">({ev.role})</span> ·{' '}
                    <span className="text-cyan-200">{ev.note}</span>
                  </div>
                  <div className="font-mono text-[10px] text-slate-500">
                    {ev.timestamp.replace('T', ' ').slice(0, 19)}
                  </div>
                </div>
              ))}
            </div>
          </SpotlightCard>
        </div>
      )}

      <p className="text-[11px] text-slate-500">
        Limit schvalování vedením je {formatCzk(EXECUTIVE_THRESHOLD_NET_CZK)} bez DPH. Orientační
        odhad DPH a závěrek vždy potvrďte s účetním.
      </p>
    </div>
  );
}
