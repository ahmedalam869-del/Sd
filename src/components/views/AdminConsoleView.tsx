import React, { useMemo, useState } from 'react';
import {
  ShieldAlert,
  HandCoins,
  FileCheck2,
  Headphones,
  RefreshCw,
  CheckCircle2,
  XCircle,
  MessageSquareReply,
  Clock,
  BarChart3,
  CheckSquare,
  Square,
  Users,
  TrendingUp,
  Coins,
  Gem,
  Snowflake,
  ShieldCheck,
  Search,
  DollarSign,
  UserCog,
} from 'lucide-react';
import {
  AccountStatus,
  AdminMemberMetrics,
  AdminSupportTicket,
  AdminWithdrawalRecord,
  KycSubmission,
} from '../../types/dashboard';
import { getEffectiveVipPerks } from '../../utils/vipMilestones';

interface AdminConsoleViewProps {
  adminOwnerUid: string;
  withdrawals: AdminWithdrawalRecord[];
  kycSubmissions: KycSubmission[];
  tickets: AdminSupportTicket[];
  members: AdminMemberMetrics[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onDecideWithdrawal: (
    item: AdminWithdrawalRecord,
    decision: 'Completed' | 'Rejected',
    note: string
  ) => Promise<void>;
  onBulkDecideWithdrawals: (
    items: AdminWithdrawalRecord[],
    decision: 'Completed' | 'Rejected',
    note: string
  ) => Promise<void>;
  onDecideKyc: (
    item: KycSubmission,
    decision: 'Approved' | 'Rejected',
    note: string
  ) => Promise<void>;
  onBulkDecideKyc: (
    items: KycSubmission[],
    decision: 'Approved' | 'Rejected',
    note: string
  ) => Promise<void>;
  onRespondTicket: (
    item: AdminSupportTicket,
    nextStatus: AdminSupportTicket['status'],
    reply: string
  ) => Promise<void>;
  onUpdateMemberControl: (
    member: AdminMemberMetrics,
    patch: {
      isFrozen: boolean;
      frozenReason: string;
      roleLabel: string;
      accountStatus: AccountStatus;
    }
  ) => Promise<void>;
  onAdjustMemberBalance: (
    member: AdminMemberMetrics,
    wallet: 'activationWallet' | 'incomeWallet' | 'slvBalance',
    direction: 'credit' | 'debit',
    amount: number,
    note: string
  ) => Promise<void>;
}

const formatUsd = (amount: number) =>
  `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const AdminConsoleView: React.FC<AdminConsoleViewProps> = ({
  adminOwnerUid,
  withdrawals,
  kycSubmissions,
  tickets,
  members,
  loading,
  onRefresh,
  onDecideWithdrawal,
  onBulkDecideWithdrawals,
  onDecideKyc,
  onBulkDecideKyc,
  onRespondTicket,
  onUpdateMemberControl,
  onAdjustMemberBalance,
}) => {
  const [activeTab, setActiveTab] = useState<
    'withdrawals' | 'kyc' | 'tickets' | 'analytics' | 'members'
  >('withdrawals');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedWdIds, setSelectedWdIds] = useState<string[]>([]);
  const [selectedKycIds, setSelectedKycIds] = useState<string[]>([]);
  const [bulkWdNote, setBulkWdNote] = useState('');
  const [bulkKycNote, setBulkKycNote] = useState('');
  const [bulkBusy, setBulkBusy] = useState<'wd' | 'kyc' | null>(null);

  const [memberSearch, setMemberSearch] = useState('');
  const [memberStatusFilter, setMemberStatusFilter] = useState<'all' | 'frozen' | 'active'>('all');
  const [selectedMemberUid, setSelectedMemberUid] = useState<string | null>(null);
  const [freezeReasonDraft, setFreezeReasonDraft] = useState('');
  const [roleDraft, setRoleDraft] = useState('Solis Vault Member');
  const [accountStatusDraft, setAccountStatusDraft] = useState<AccountStatus>('Inactive');
  const [adjWallet, setAdjWallet] = useState<'activationWallet' | 'incomeWallet' | 'slvBalance'>(
    'activationWallet'
  );
  const [adjDirection, setAdjDirection] = useState<'credit' | 'debit'>('credit');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjNote, setAdjNote] = useState('');

  const pendingWithdrawals = useMemo(
    () => withdrawals.filter((w) => w.status === 'Processing' || w.status === 'Pending'),
    [withdrawals]
  );
  const pendingKyc = useMemo(
    () => kycSubmissions.filter((k) => k.status === 'Pending'),
    [kycSubmissions]
  );
  const openTickets = useMemo(
    () => tickets.filter((t) => t.status !== 'Resolved'),
    [tickets]
  );

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return members.filter((m) => {
      if (memberStatusFilter === 'frozen' && !m.isFrozen) return false;
      if (memberStatusFilter === 'active' && m.accountStatus !== 'Active') return false;
      if (!q) return true;
      return (
        m.fullName.toLowerCase().includes(q) ||
        m.memberId.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.roleLabel.toLowerCase().includes(q)
      );
    });
  }, [members, memberSearch, memberStatusFilter]);

  const inspectedMember = useMemo(
    () => members.find((m) => m.uid === selectedMemberUid) || filteredMembers[0] || null,
    [members, filteredMembers, selectedMemberUid]
  );

  const selectMemberForControl = (m: AdminMemberMetrics) => {
    setSelectedMemberUid(m.uid);
    setFreezeReasonDraft(m.frozenReason || '');
    setRoleDraft(m.roleLabel || 'Solis Vault Member');
    setAccountStatusDraft(m.accountStatus);
  };

  const pendingWdUsd = pendingWithdrawals.reduce((s, w) => s + Number(w.amount || 0), 0);

  const analytics = useMemo(() => {
    const totalMembers = members.length;
    const activeMembers = members.filter((m) => m.accountStatus === 'Active').length;
    const kycApprovedMembers = members.filter((m) => m.kycStatus === 'Approved').length;
    const totalStakedTvl = members.reduce((s, m) => s + Number(m.totalStaked || 0), 0);
    const totalIncomeLiabilities = members.reduce((s, m) => s + Number(m.incomeWallet || 0), 0);
    const totalActivationBalance = members.reduce(
      (s, m) => s + Number(m.activationWallet || 0),
      0
    );
    const totalEarningsPaid = members.reduce((s, m) => s + Number(m.totalEarning || 0), 0);
    const totalSlvIssued = members.reduce((s, m) => s + Number(m.slvBalance || 0), 0);

    const completedWithdrawals = withdrawals.filter((w) => w.status === 'Completed');
    const completedWdVolume = completedWithdrawals.reduce((s, w) => s + Number(w.amount || 0), 0);

    const ownerVolumeMap = new Map<string, number>();
    members.forEach((m) => ownerVolumeMap.set(m.uid, m.totalStaked));
    const estWithdrawalFeeRevenue = completedWithdrawals.reduce((sum, wd) => {
      const staked = ownerVolumeMap.get(wd.ownerId) || 0;
      const perks = getEffectiveVipPerks(staked);
      return sum + Number(wd.amount || 0) * (perks.withdrawalFeePercent / 100);
    }, 0);

    const networkTotals = new Map<string, { count: number; volume: number }>();
    withdrawals.forEach((wd) => {
      const prev = networkTotals.get(wd.network) || { count: 0, volume: 0 };
      networkTotals.set(wd.network, {
        count: prev.count + 1,
        volume: prev.volume + Number(wd.amount || 0),
      });
    });

    const tierCounts = {
      Diamond: 0,
      Gold: 0,
      Silver: 0,
      Bronze: 0,
      Standard: 0,
    };
    members.forEach((m) => {
      const perks = getEffectiveVipPerks(m.totalStaked);
      tierCounts[perks.tierLabel] += 1;
    });

    return {
      totalMembers,
      activeMembers,
      kycApprovedMembers,
      totalStakedTvl,
      totalIncomeLiabilities,
      totalActivationBalance,
      totalEarningsPaid,
      totalSlvIssued,
      completedWdCount: completedWithdrawals.length,
      completedWdVolume,
      estWithdrawalFeeRevenue,
      netVaultRetention: Math.max(0, totalStakedTvl - completedWdVolume),
      networkBreakdown: Array.from(networkTotals.entries()).map(([network, stats]) => ({
        network,
        ...stats,
      })),
      tierCounts,
    };
  }, [members, withdrawals]);

  const runAction = async (id: string, fn: () => Promise<void>) => {
    setBusyId(id);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  };

  const toggleWdSelect = (id: string) => {
    setSelectedWdIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleKycSelect = (id: string) => {
    setSelectedKycIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectedWithdrawals = pendingWithdrawals.filter((w) => selectedWdIds.includes(w.id));
  const selectedKycs = pendingKyc.filter((k) => selectedKycIds.includes(k.id));

  const runBulkWithdrawals = async (decision: 'Completed' | 'Rejected') => {
    if (selectedWithdrawals.length === 0 || bulkBusy) return;
    setBulkBusy('wd');
    try {
      await onBulkDecideWithdrawals(selectedWithdrawals, decision, bulkWdNote);
      setSelectedWdIds([]);
      setBulkWdNote('');
    } finally {
      setBulkBusy(null);
    }
  };

  const runBulkKyc = async (decision: 'Approved' | 'Rejected') => {
    if (selectedKycs.length === 0 || bulkBusy) return;
    setBulkBusy('kyc');
    try {
      await onBulkDecideKyc(selectedKycs, decision, bulkKycNote);
      setSelectedKycIds([]);
      setBulkKycNote('');
    } finally {
      setBulkBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--sv-accent-soft)] border border-[var(--sv-accent-border)] flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5 text-[var(--sv-accent-text)]" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[var(--sv-text-primary)]">
              Owner Admin Operations Console
            </h2>
            <p className="text-xs text-[var(--sv-text-muted)] mt-0.5">
              Restricted to verified owner administrator. Audit revenue analytics, bulk-approve
              payouts &amp; KYC packets, and resolve support tickets.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[var(--sv-accent-text)] ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Syncing...' : 'Refresh Queues'}</span>
        </button>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sv-text-muted)]">
            PLATFORM STAKED TVL
          </div>
          <div className="text-xl font-bold font-mono-tabular text-emerald-700 dark:text-emerald-400 mt-1">
            {formatUsd(analytics.totalStakedTvl)}
          </div>
          <div className="text-[11px] text-[var(--sv-text-subtle)] mt-1">
            {analytics.activeMembers}/{analytics.totalMembers} active members
          </div>
        </div>
        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sv-text-muted)]">
            PENDING WITHDRAWALS
          </div>
          <div className="text-xl font-bold font-mono-tabular text-[var(--sv-text-primary)] mt-1">
            {pendingWithdrawals.length} · {formatUsd(pendingWdUsd)}
          </div>
          <div className="text-[11px] text-[var(--sv-text-subtle)] mt-1">
            Est. Fee Revenue: {formatUsd(analytics.estWithdrawalFeeRevenue)}
          </div>
        </div>
        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sv-text-muted)]">
            PENDING KYC REVIEWS
          </div>
          <div className="text-xl font-bold font-mono-tabular text-[var(--sv-accent-text)] mt-1">
            {pendingKyc.length} awaiting approval
          </div>
          <div className="text-[11px] text-[var(--sv-text-subtle)] mt-1">
            {analytics.kycApprovedMembers} verified members
          </div>
        </div>
        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sv-text-muted)]">
            ACTIVE SUPPORT TICKETS
          </div>
          <div className="text-xl font-bold font-mono-tabular text-sky-700 dark:text-sky-400 mt-1">
            {openTickets.length} open / in review
          </div>
          <div className="text-[11px] text-[var(--sv-text-subtle)] mt-1">
            {tickets.length} total tickets logged
          </div>
        </div>
      </div>

      {/* Queue & Analytics Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[var(--sv-surface)] border border-[var(--sv-border)] w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('withdrawals')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'withdrawals'
              ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)] font-bold'
              : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
          }`}
        >
          <HandCoins className="w-3.5 h-3.5" />
          <span>Withdrawals ({pendingWithdrawals.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('kyc')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'kyc'
              ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)] font-bold'
              : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
          }`}
        >
          <FileCheck2 className="w-3.5 h-3.5" />
          <span>KYC Queue ({pendingKyc.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('tickets')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'tickets'
              ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)] font-bold'
              : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
          }`}
        >
          <Headphones className="w-3.5 h-3.5" />
          <span>Support Tickets ({openTickets.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('analytics')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'analytics'
              ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)] font-bold'
              : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>Revenue &amp; Analytics</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('members');
            if (!selectedMemberUid && members[0]) {
              selectMemberForControl(members[0]);
            }
          }}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'members'
              ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)] font-bold'
              : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
          }`}
        >
          <UserCog className="w-3.5 h-3.5" />
          <span>Members &amp; Controls ({members.length})</span>
        </button>
      </div>

      {/* Tab 1: Withdrawals (with Bulk Approval Controls) */}
      {activeTab === 'withdrawals' && (
        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl overflow-hidden">
          {pendingWithdrawals.length > 0 && (
            <div className="p-4 border-b border-[var(--sv-border-subtle)] bg-[var(--sv-surface-elevated)]/50 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedWdIds(
                      selectedWithdrawals.length === pendingWithdrawals.length
                        ? []
                        : pendingWithdrawals.map((w) => w.id)
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--sv-surface)] border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] cursor-pointer"
                >
                  {selectedWithdrawals.length === pendingWithdrawals.length ? (
                    <CheckSquare className="w-3.5 h-3.5 text-[var(--sv-accent-text)]" />
                  ) : (
                    <Square className="w-3.5 h-3.5 text-[var(--sv-text-muted)]" />
                  )}
                  <span>
                    {selectedWithdrawals.length === pendingWithdrawals.length
                      ? 'Deselect All'
                      : `Select All Pending (${pendingWithdrawals.length})`}
                  </span>
                </button>
                <span className="text-xs font-mono-tabular text-[var(--sv-text-muted)]">
                  {selectedWithdrawals.length} selected ·{' '}
                  {formatUsd(
                    selectedWithdrawals.reduce((s, w) => s + Number(w.amount || 0), 0)
                  )}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  placeholder="Batch payout note / TxHash..."
                  value={bulkWdNote}
                  onChange={(e) => setBulkWdNote(e.target.value)}
                  className="bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg px-3 py-1.5 text-xs text-[var(--sv-text-primary)] outline-hidden sm:w-52"
                />
                <button
                  type="button"
                  disabled={selectedWithdrawals.length === 0 || bulkBusy === 'wd'}
                  onClick={() => void runBulkWithdrawals('Completed')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {bulkBusy === 'wd'
                      ? 'Processing...'
                      : `Bulk Approve (${selectedWithdrawals.length})`}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={selectedWithdrawals.length === 0 || bulkBusy === 'wd'}
                  onClick={() => void runBulkWithdrawals('Rejected')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-red-600/15 hover:bg-red-600/25 border border-red-500/30 disabled:opacity-40 text-red-700 dark:text-red-300 text-xs font-bold cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Bulk Reject</span>
                </button>
              </div>
            </div>
          )}

          {withdrawals.length === 0 ? (
            <div className="p-12 text-center text-xs text-[var(--sv-text-muted)]">
              No member withdrawal requests in the queue yet.
            </div>
          ) : (
            <div className="divide-y divide-[var(--sv-border-subtle)]">
              {withdrawals.map((wd) => {
                const isPending = wd.status === 'Processing' || wd.status === 'Pending';
                const noteVal = notes[wd.id] ?? wd.reviewerNote ?? '';
                const isSelected = selectedWdIds.includes(wd.id);
                return (
                  <div key={wd.id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-start gap-3 min-w-0">
                      {isPending && (
                        <button
                          type="button"
                          onClick={() => toggleWdSelect(wd.id)}
                          aria-label={`Select withdrawal ${wd.id}`}
                          className="mt-0.5 text-[var(--sv-accent-text)] cursor-pointer shrink-0"
                        >
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4" />
                          ) : (
                            <Square className="w-4 h-4 text-[var(--sv-text-muted)]" />
                          )}
                        </button>
                      )}
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold font-mono-tabular text-[var(--sv-text-primary)]">
                            {formatUsd(wd.amount)}
                          </span>
                          <span className="text-xs font-semibold text-[var(--sv-accent-text)]">
                            {wd.memberName} ({wd.memberId})
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                              wd.status === 'Completed'
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25'
                                : wd.status === 'Rejected'
                                ? 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/25'
                                : 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25'
                            }`}
                          >
                            {wd.status}
                          </span>
                        </div>
                        <div className="text-xs text-[var(--sv-text-muted)]">
                          {wd.memberEmail} · {wd.network} · {wd.date}
                        </div>
                        <code className="block text-[11px] font-mono-tabular text-[var(--sv-text-secondary)] break-all">
                          To: {wd.address}
                        </code>
                      </div>
                    </div>

                    {isPending ? (
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                        <input
                          type="text"
                          placeholder="Optional reviewer note / TxHash"
                          value={noteVal}
                          onChange={(e) => setNotes((p) => ({ ...p, [wd.id]: e.target.value }))}
                          className="bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg px-3 py-2 text-xs text-[var(--sv-text-primary)] outline-hidden sm:w-52"
                        />
                        <button
                          type="button"
                          disabled={busyId === wd.id || bulkBusy === 'wd'}
                          onClick={() =>
                            runAction(wd.id, () => onDecideWithdrawal(wd, 'Completed', noteVal))
                          }
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === wd.id || bulkBusy === 'wd'}
                          onClick={() =>
                            runAction(wd.id, () => onDecideWithdrawal(wd, 'Rejected', noteVal))
                          }
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600/15 hover:bg-red-600/25 border border-red-500/30 text-red-700 dark:text-red-300 text-xs font-bold disabled:opacity-50 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject &amp; Refund</span>
                        </button>
                      </div>
                    ) : (
                      wd.reviewerNote && (
                        <div className="text-xs text-[var(--sv-text-muted)] font-mono-tabular">
                          Note: {wd.reviewerNote}
                        </div>
                      )
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: KYC Queue (with Bulk Approval Controls) */}
      {activeTab === 'kyc' && (
        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl overflow-hidden">
          {pendingKyc.length > 0 && (
            <div className="p-4 border-b border-[var(--sv-border-subtle)] bg-[var(--sv-surface-elevated)]/50 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedKycIds(
                      selectedKycs.length === pendingKyc.length
                        ? []
                        : pendingKyc.map((k) => k.id)
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--sv-surface)] border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] cursor-pointer"
                >
                  {selectedKycs.length === pendingKyc.length ? (
                    <CheckSquare className="w-3.5 h-3.5 text-[var(--sv-accent-text)]" />
                  ) : (
                    <Square className="w-3.5 h-3.5 text-[var(--sv-text-muted)]" />
                  )}
                  <span>
                    {selectedKycs.length === pendingKyc.length
                      ? 'Deselect All'
                      : `Select All Pending (${pendingKyc.length})`}
                  </span>
                </button>
                <span className="text-xs font-mono-tabular text-[var(--sv-text-muted)]">
                  {selectedKycs.length} KYC packet(s) selected
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  placeholder="Batch compliance note..."
                  value={bulkKycNote}
                  onChange={(e) => setBulkKycNote(e.target.value)}
                  className="bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg px-3 py-1.5 text-xs text-[var(--sv-text-primary)] outline-hidden sm:w-52"
                />
                <button
                  type="button"
                  disabled={selectedKycs.length === 0 || bulkBusy === 'kyc'}
                  onClick={() => void runBulkKyc('Approved')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {bulkBusy === 'kyc'
                      ? 'Processing...'
                      : `Bulk Approve KYC (${selectedKycs.length})`}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={selectedKycs.length === 0 || bulkBusy === 'kyc'}
                  onClick={() => void runBulkKyc('Rejected')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-red-600/15 hover:bg-red-600/25 border border-red-500/30 disabled:opacity-40 text-red-700 dark:text-red-300 text-xs font-bold cursor-pointer"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Bulk Reject</span>
                </button>
              </div>
            </div>
          )}

          {kycSubmissions.length === 0 ? (
            <div className="p-12 text-center text-xs text-[var(--sv-text-muted)]">
              No member KYC submissions received yet.
            </div>
          ) : (
            <div className="divide-y divide-[var(--sv-border-subtle)]">
              {kycSubmissions.map((item) => {
                const noteVal = notes[item.id] ?? item.reviewerNote ?? '';
                const isPending = item.status === 'Pending';
                const isSelected = selectedKycIds.includes(item.id);
                return (
                  <div key={item.id} className="p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        {isPending && (
                          <button
                            type="button"
                            onClick={() => toggleKycSelect(item.id)}
                            aria-label={`Select KYC ${item.memberId}`}
                            className="mt-0.5 text-[var(--sv-accent-text)] cursor-pointer shrink-0"
                          >
                            {isSelected ? (
                              <CheckSquare className="w-4 h-4" />
                            ) : (
                              <Square className="w-4 h-4 text-[var(--sv-text-muted)]" />
                            )}
                          </button>
                        )}
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-[var(--sv-text-primary)]">
                              {item.legalName}
                            </span>
                            <span className="text-xs font-mono-tabular text-[var(--sv-accent-text)]">
                              {item.memberId}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                                item.status === 'Approved'
                                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25'
                                  : item.status === 'Rejected'
                                  ? 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/25'
                                  : 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25'
                              }`}
                            >
                              {item.status === 'Pending' && <Clock className="w-3 h-3" />}
                              {item.status}
                            </span>
                          </div>
                          <div className="text-xs text-[var(--sv-text-muted)]">
                            {item.email} · {item.country} · DOB {item.dateOfBirth}
                          </div>
                        </div>
                      </div>

                      <div className="text-right text-[11px] font-mono-tabular text-[var(--sv-text-muted)] space-y-1">
                        <div>
                          {item.documentType} (*{item.documentLast4})
                          {item.taxId ? ` · TIN: ${item.taxId}` : ''}
                        </div>
                        {(item.aadhaarMasked || item.panNumber) && (
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {item.aadhaarMasked && (
                              <span
                                className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${
                                  item.aadhaarApiVerified
                                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25'
                                    : 'bg-[var(--sv-input)] border-[var(--sv-border)]'
                                }`}
                              >
                                Aadhaar: {item.aadhaarMasked}
                                {item.aadhaarApiVerified ? ' ✓ API' : ''}
                              </span>
                            )}
                            {item.panNumber && (
                              <span
                                className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${
                                  item.panApiVerified
                                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25'
                                    : 'bg-[var(--sv-input)] border-[var(--sv-border)]'
                                }`}
                              >
                                PAN: {item.panNumber}
                                {item.panApiVerified ? ' ✓ API' : ''}
                              </span>
                            )}
                          </div>
                        )}
                        <div className="text-[10px] text-[var(--sv-text-subtle)]">
                          {item.documentFileName} ({item.documentFileSizeKb} KB) · SHA:{' '}
                          {item.documentChecksum}
                          {item.aadhaarRefId ? ` · Ref: ${item.aadhaarRefId}` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                      <input
                        type="text"
                        placeholder="Reviewer compliance note or rejection reason..."
                        value={noteVal}
                        onChange={(e) => setNotes((p) => ({ ...p, [item.id]: e.target.value }))}
                        className="flex-1 bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg px-3 py-2 text-xs text-[var(--sv-text-primary)] outline-hidden"
                      />
                      <button
                        type="button"
                        disabled={busyId === item.id || bulkBusy === 'kyc' || item.status === 'Approved'}
                        onClick={() => runAction(item.id, () => onDecideKyc(item, 'Approved', noteVal))}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Approve KYC</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === item.id || bulkBusy === 'kyc' || item.status === 'Rejected'}
                        onClick={() => runAction(item.id, () => onDecideKyc(item, 'Rejected', noteVal))}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600/15 hover:bg-red-600/25 border border-red-500/30 text-red-700 dark:text-red-300 text-xs font-bold disabled:opacity-40 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Support Tickets */}
      {activeTab === 'tickets' && (
        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl overflow-hidden">
          {tickets.length === 0 ? (
            <div className="p-12 text-center text-xs text-[var(--sv-text-muted)]">
              No support tickets submitted yet.
            </div>
          ) : (
            <div className="divide-y divide-[var(--sv-border-subtle)]">
              {tickets.map((tk) => {
                const replyVal = notes[tk.id] ?? tk.reply ?? '';
                return (
                  <div key={tk.id} className="p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-[var(--sv-text-primary)]">
                          {tk.subject}
                        </div>
                        <div className="text-[11px] text-[var(--sv-text-muted)] mt-0.5">
                          {tk.memberName} ({tk.memberId}) · {tk.memberEmail} · {tk.category} ·{' '}
                          {tk.priority} · {tk.createdAt}
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold border ${
                          tk.status === 'Resolved'
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25'
                            : 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25'
                        }`}
                      >
                        {tk.status}
                      </span>
                    </div>

                    <p className="text-xs text-[var(--sv-text-secondary)] bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg p-3">
                      {tk.message}
                    </p>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <input
                        type="text"
                        placeholder="Write official support desk reply..."
                        value={replyVal}
                        onChange={(e) => setNotes((p) => ({ ...p, [tk.id]: e.target.value }))}
                        className="flex-1 bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg px-3 py-2 text-xs text-[var(--sv-text-primary)] outline-hidden"
                      />
                      <button
                        type="button"
                        disabled={busyId === tk.id || !replyVal.trim()}
                        onClick={() =>
                          runAction(tk.id, () => onRespondTicket(tk, 'In Review', replyVal.trim()))
                        }
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] disabled:opacity-40 cursor-pointer"
                      >
                        <MessageSquareReply className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                        <span>Send Reply</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === tk.id}
                        onClick={() =>
                          runAction(tk.id, () =>
                            onRespondTicket(
                              tk,
                              'Resolved',
                              replyVal.trim() || 'Resolved by Solis Vault Compliance Desk.'
                            )
                          )
                        }
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] text-[var(--sv-accent-ink)] text-xs font-bold disabled:opacity-40 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark Resolved</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Revenue & Vault Analytics */}
      {activeTab === 'analytics' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-1.5">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--sv-text-muted)]">
                <TrendingUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Net Vault Retention</span>
              </div>
              <div className="text-2xl font-bold font-mono-tabular text-[var(--sv-text-primary)]">
                {formatUsd(analytics.netVaultRetention)}
              </div>
              <div className="text-[11px] text-[var(--sv-text-muted)]">
                Staked TVL minus completed payouts
              </div>
            </div>

            <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-1.5">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--sv-text-muted)]">
                <Coins className="w-3.5 h-3.5 text-[var(--sv-accent-text)]" />
                <span>Withdrawal Fee Revenue</span>
              </div>
              <div className="text-2xl font-bold font-mono-tabular text-[var(--sv-accent-text)]">
                {formatUsd(analytics.estWithdrawalFeeRevenue)}
              </div>
              <div className="text-[11px] text-[var(--sv-text-muted)]">
                Across {analytics.completedWdCount} completed payouts ({formatUsd(analytics.completedWdVolume)})
              </div>
            </div>

            <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-1.5">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--sv-text-muted)]">
                <Users className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span>Income Wallet Liabilities</span>
              </div>
              <div className="text-2xl font-bold font-mono-tabular text-sky-700 dark:text-sky-400">
                {formatUsd(analytics.totalIncomeLiabilities)}
              </div>
              <div className="text-[11px] text-[var(--sv-text-muted)]">
                Activation Reserves: {formatUsd(analytics.totalActivationBalance)}
              </div>
            </div>

            <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-1.5">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--sv-text-muted)]">
                <Gem className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                <span>Circulating SLV Supply</span>
              </div>
              <div className="text-2xl font-bold font-mono-tabular text-[var(--sv-text-primary)]">
                {analytics.totalSlvIssued.toFixed(4)} SLV
              </div>
              <div className="text-[11px] text-[var(--sv-text-muted)]">
                Member Earnings Paid: {formatUsd(analytics.totalEarningsPaid)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* VIP Tier Member Distribution */}
            <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[var(--sv-text-primary)]">
                  VIP Tier Distribution
                </h3>
                <span className="text-xs font-mono-tabular text-[var(--sv-text-muted)]">
                  {analytics.totalMembers} total members
                </span>
              </div>

              <div className="space-y-3">
                {(
                  [
                    { label: 'Diamond', color: 'bg-sky-500', count: analytics.tierCounts.Diamond },
                    { label: 'Gold', color: 'bg-yellow-500', count: analytics.tierCounts.Gold },
                    { label: 'Silver', color: 'bg-slate-400', count: analytics.tierCounts.Silver },
                    { label: 'Bronze', color: 'bg-amber-600', count: analytics.tierCounts.Bronze },
                    { label: 'Standard', color: 'bg-[var(--sv-border-strong)]', count: analytics.tierCounts.Standard },
                  ] as const
                ).map((row) => {
                  const pct =
                    analytics.totalMembers > 0
                      ? Math.round((row.count / analytics.totalMembers) * 100)
                      : 0;
                  return (
                    <div key={row.label} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-[var(--sv-text-primary)]">
                          {row.label}
                        </span>
                        <span className="font-mono-tabular text-[var(--sv-text-muted)]">
                          {row.count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[var(--sv-input)] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${row.color}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Payout Volume by Network */}
            <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[var(--sv-text-primary)]">
                  Withdrawal Requests by Network
                </h3>
                <span className="text-xs font-mono-tabular text-[var(--sv-text-muted)]">
                  {withdrawals.length} request(s)
                </span>
              </div>

              {analytics.networkBreakdown.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--sv-text-muted)]">
                  No withdrawal history recorded yet.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {analytics.networkBreakdown.map((item) => (
                    <div
                      key={item.network}
                      className="flex items-center justify-between p-3 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)] text-xs"
                    >
                      <div>
                        <div className="font-semibold text-[var(--sv-text-primary)]">
                          {item.network}
                        </div>
                        <div className="text-[11px] text-[var(--sv-text-muted)]">
                          {item.count} payout request(s)
                        </div>
                      </div>
                      <span className="font-mono-tabular font-bold text-[var(--sv-accent-text)]">
                        {formatUsd(item.volume)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tab 5: Members & Controls (Freeze, Balance Adjustment, Role Tools) */}
      {activeTab === 'members' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          {/* Member Directory */}
          <div className="xl:col-span-7 bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl overflow-hidden flex flex-col">
            <div className="p-4 border-b border-[var(--sv-border-subtle)] flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-[var(--sv-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search member name, ID, email, or role..."
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg pl-8 pr-3 py-2 text-xs text-[var(--sv-text-primary)] outline-hidden"
                />
              </div>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)]">
                {(['all', 'active', 'frozen'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setMemberStatusFilter(f)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize cursor-pointer ${
                      memberStatusFilter === f
                        ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)]'
                        : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--sv-border-subtle)] bg-[var(--sv-table-head)]">
                    <th className="px-4 py-2.5 text-[10px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
                      MEMBER
                    </th>
                    <th className="px-4 py-2.5 text-[10px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
                      ROLE / STATUS
                    </th>
                    <th className="px-4 py-2.5 text-[10px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase text-right">
                      STAKED / INCOME
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMembers.length === 0 ? (
                    <tr>
                      <td
                        colSpan={3}
                        className="px-4 py-10 text-center text-xs text-[var(--sv-text-muted)]"
                      >
                        No member accounts match this filter.
                      </td>
                    </tr>
                  ) : (
                    filteredMembers.map((m) => {
                      const selected = inspectedMember?.uid === m.uid;
                      return (
                        <tr
                          key={m.uid}
                          onClick={() => selectMemberForControl(m)}
                          className={`border-b border-[var(--sv-border-subtle)] last:border-b-0 cursor-pointer transition-colors ${
                            selected
                              ? 'bg-[var(--sv-accent-soft)]'
                              : 'hover:bg-[var(--sv-surface-elevated)]/60'
                          }`}
                        >
                          <td className="px-4 py-3 text-xs">
                            <div className="font-semibold text-[var(--sv-text-primary)] flex items-center gap-2">
                              <span>{m.fullName}</span>
                              {m.isFrozen && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-red-500/15 border border-red-500/30 text-[10px] font-semibold text-red-700 dark:text-red-300">
                                  <Snowflake className="w-2.5 h-2.5" />
                                  Frozen
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] font-mono-tabular text-[var(--sv-accent-text)]">
                              {m.memberId} · {m.email}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <div className="text-[var(--sv-text-primary)] font-medium">
                              {m.roleLabel}
                            </div>
                            <div className="text-[10px] text-[var(--sv-text-muted)]">
                              {m.accountStatus} · KYC: {m.kycStatus}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs font-mono-tabular text-right whitespace-nowrap">
                            <div className="font-semibold text-[var(--sv-text-primary)]">
                              {formatUsd(m.totalStaked)}
                            </div>
                            <div className="text-[10px] text-emerald-700 dark:text-emerald-400">
                              Inc: {formatUsd(m.incomeWallet)} · {m.slvBalance.toFixed(2)} SLV
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Selected Member Controls */}
          <div className="xl:col-span-5 space-y-4">
            {!inspectedMember ? (
              <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-8 text-center text-xs text-[var(--sv-text-muted)]">
                Select a member account to manage freeze controls, balances, and role labels.
              </div>
            ) : (
              <>
                {/* Account Header + Freeze & Role Controls */}
                <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-[var(--sv-text-primary)]">
                        {inspectedMember.fullName}
                      </div>
                      <div className="text-[11px] font-mono-tabular text-[var(--sv-text-muted)]">
                        {inspectedMember.memberId} · {inspectedMember.email}
                        {inspectedMember.referredBy ? ` · Sponsor: ${inspectedMember.referredBy}` : ''}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                        inspectedMember.isFrozen
                          ? 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30'
                          : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25'
                      }`}
                    >
                      {inspectedMember.isFrozen ? 'Account Frozen' : 'Standing Good'}
                    </span>
                  </div>

                  {/* Balances Snapshot */}
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="p-2.5 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)]">
                      <div className="text-[10px] text-[var(--sv-text-muted)] uppercase">Activation</div>
                      <div className="font-mono-tabular font-bold text-[var(--sv-text-primary)] mt-0.5">
                        {formatUsd(inspectedMember.activationWallet)}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)]">
                      <div className="text-[10px] text-[var(--sv-text-muted)] uppercase">Income</div>
                      <div className="font-mono-tabular font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                        {formatUsd(inspectedMember.incomeWallet)}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)]">
                      <div className="text-[10px] text-[var(--sv-text-muted)] uppercase">SLV</div>
                      <div className="font-mono-tabular font-bold text-[var(--sv-accent-text)] mt-0.5">
                        {inspectedMember.slvBalance.toFixed(4)}
                      </div>
                    </div>
                  </div>

                  {/* Role & Account Status Controls */}
                  <div className="space-y-3 pt-2 border-t border-[var(--sv-border-subtle)]">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label
                          htmlFor="admin-role-label"
                          className="block text-[11px] text-[var(--sv-text-muted)] mb-1"
                        >
                          Role Label
                        </label>
                        <input
                          id="admin-role-label"
                          type="text"
                          maxLength={60}
                          value={roleDraft}
                          onChange={(e) => setRoleDraft(e.target.value)}
                          className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3 py-2 text-xs text-[var(--sv-text-primary)] outline-hidden"
                        />
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {['Solis Vault Member', 'Regional Partner', 'VIP Desk', 'Compliance Officer'].map(
                            (preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => setRoleDraft(preset)}
                                className="px-2 py-0.5 rounded bg-[var(--sv-input)] border border-[var(--sv-border)] text-[10px] text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)] cursor-pointer"
                              >
                                {preset}
                              </button>
                            )
                          )}
                        </div>
                      </div>

                      <div>
                        <label
                          htmlFor="admin-acc-status"
                          className="block text-[11px] text-[var(--sv-text-muted)] mb-1"
                        >
                          Account Activation Status
                        </label>
                        <select
                          id="admin-acc-status"
                          value={accountStatusDraft}
                          onChange={(e) => setAccountStatusDraft(e.target.value as AccountStatus)}
                          className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3 py-2 text-xs text-[var(--sv-text-primary)] outline-hidden"
                        >
                          <option value="Active">Active</option>
                          <option value="Inactive">Inactive</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="admin-freeze-reason"
                        className="block text-[11px] text-[var(--sv-text-muted)] mb-1"
                      >
                        Freeze / Compliance Note (shown to member if frozen)
                      </label>
                      <input
                        id="admin-freeze-reason"
                        type="text"
                        maxLength={240}
                        placeholder="e.g. Compliance audit in progress"
                        value={freezeReasonDraft}
                        onChange={(e) => setFreezeReasonDraft(e.target.value)}
                        className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3 py-2 text-xs text-[var(--sv-text-primary)] outline-hidden"
                      />
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={busyId === `ctrl-${inspectedMember.uid}`}
                        onClick={() =>
                          runAction(`ctrl-${inspectedMember.uid}`, () =>
                            onUpdateMemberControl(inspectedMember, {
                              isFrozen: Boolean(inspectedMember.isFrozen),
                              frozenReason: freezeReasonDraft.trim(),
                              roleLabel: roleDraft.trim() || 'Solis Vault Member',
                              accountStatus: accountStatusDraft,
                            })
                          )
                        }
                        className="px-3.5 py-2 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] disabled:opacity-45 text-[var(--sv-accent-ink)] text-xs font-bold cursor-pointer"
                      >
                        Save Role &amp; Status
                      </button>

                      <button
                        type="button"
                        disabled={
                          busyId === `ctrl-${inspectedMember.uid}` ||
                          inspectedMember.uid === adminOwnerUid
                        }
                        onClick={() =>
                          runAction(`ctrl-${inspectedMember.uid}`, () =>
                            onUpdateMemberControl(inspectedMember, {
                              isFrozen: !inspectedMember.isFrozen,
                              frozenReason: !inspectedMember.isFrozen
                                ? freezeReasonDraft.trim() || 'Account frozen by Compliance Admin.'
                                : '',
                              roleLabel: roleDraft.trim() || inspectedMember.roleLabel,
                              accountStatus: accountStatusDraft,
                            })
                          )
                        }
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold disabled:opacity-40 cursor-pointer ${
                          inspectedMember.isFrozen
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            : 'bg-red-600/15 hover:bg-red-600/25 border border-red-500/30 text-red-700 dark:text-red-300'
                        }`}
                      >
                        {inspectedMember.isFrozen ? (
                          <>
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Unfreeze Account</span>
                          </>
                        ) : (
                          <>
                            <Snowflake className="w-3.5 h-3.5" />
                            <span>Freeze Account</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Balance Adjustment Form */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const parsed = parseFloat(adjAmount) || 0;
                    if (parsed <= 0 || !adjNote.trim()) return;
                    void runAction(`bal-${inspectedMember.uid}`, async () => {
                      await onAdjustMemberBalance(
                        inspectedMember,
                        adjWallet,
                        adjDirection,
                        parsed,
                        adjNote.trim()
                      );
                      setAdjAmount('');
                      setAdjNote('');
                    });
                  }}
                  className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-3"
                >
                  <div className="flex items-center gap-2">
                    <DollarSign className="w-4 h-4 text-[var(--sv-accent-text)]" />
                    <h3 className="text-sm font-semibold text-[var(--sv-text-primary)]">
                      Manual Wallet Balance Adjustment
                    </h3>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label htmlFor="adj-wallet" className="block text-[11px] text-[var(--sv-text-muted)] mb-1">
                        Target Wallet
                      </label>
                      <select
                        id="adj-wallet"
                        value={adjWallet}
                        onChange={(e) =>
                          setAdjWallet(
                            e.target.value as 'activationWallet' | 'incomeWallet' | 'slvBalance'
                          )
                        }
                        className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg px-3 py-2 text-xs text-[var(--sv-text-primary)] outline-hidden"
                      >
                        <option value="activationWallet">Activation Wallet (USD)</option>
                        <option value="incomeWallet">Income Wallet (USD)</option>
                        <option value="slvBalance">SLV Balance (SLV)</option>
                      </select>
                    </div>

                    <div>
                      <label htmlFor="adj-dir" className="block text-[11px] text-[var(--sv-text-muted)] mb-1">
                        Action
                      </label>
                      <select
                        id="adj-dir"
                        value={adjDirection}
                        onChange={(e) => setAdjDirection(e.target.value as 'credit' | 'debit')}
                        className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg px-3 py-2 text-xs text-[var(--sv-text-primary)] outline-hidden"
                      >
                        <option value="credit">Credit (+ Add)</option>
                        <option value="debit">Debit (- Deduct)</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="adj-amt" className="block text-[11px] text-[var(--sv-text-muted)] mb-1">
                      Amount ({adjWallet === 'slvBalance' ? 'SLV' : 'USD'})
                    </label>
                    <input
                      id="adj-amt"
                      type="number"
                      min="0.0001"
                      step={adjWallet === 'slvBalance' ? '0.0001' : '0.01'}
                      placeholder={adjWallet === 'slvBalance' ? 'e.g. 5.0000' : 'e.g. 250.00'}
                      value={adjAmount}
                      onChange={(e) => setAdjAmount(e.target.value)}
                      className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3 py-2 text-xs font-mono-tabular text-[var(--sv-text-primary)] outline-hidden"
                    />
                  </div>

                  <div>
                    <label htmlFor="adj-note" className="block text-[11px] text-[var(--sv-text-muted)] mb-1">
                      Mandatory Ledger Audit Note
                    </label>
                    <input
                      id="adj-note"
                      type="text"
                      maxLength={180}
                      placeholder="e.g. Wire reconciliation deposit #4821"
                      value={adjNote}
                      onChange={(e) => setAdjNote(e.target.value)}
                      className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3 py-2 text-xs text-[var(--sv-text-primary)] outline-hidden"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={
                      busyId === `bal-${inspectedMember.uid}` ||
                      (parseFloat(adjAmount) || 0) <= 0 ||
                      !adjNote.trim()
                    }
                    className="w-full py-2.5 px-4 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] disabled:opacity-45 text-[var(--sv-accent-ink)] text-xs font-bold cursor-pointer"
                  >
                    {busyId === `bal-${inspectedMember.uid}`
                      ? 'Applying Ledger Entry...'
                      : 'Apply Balance Adjustment'}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
