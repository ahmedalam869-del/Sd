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
  ArrowDownCircle,
  Mail,
  ExternalLink,
  Download,
  X,
} from 'lucide-react';
import {
  AccountStatus,
  AdminDepositRecord,
  AdminMemberMetrics,
  AdminSupportTicket,
  AdminWithdrawalRecord,
  KycSubmission,
  PublicInquiryRecord,
} from '../../types/dashboard';
import { useCurrency } from '../../currency/CurrencyContext';
import { getEffectiveVipPerks } from '../../utils/vipMilestones';

function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function downloadCsvFile(filename: string, headers: string[], rows: unknown[][]): void {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

interface AdminConsoleViewProps {
  adminOwnerUid: string;
  withdrawals: AdminWithdrawalRecord[];
  kycSubmissions: KycSubmission[];
  tickets: AdminSupportTicket[];
  deposits?: AdminDepositRecord[];
  inquiries?: PublicInquiryRecord[];
  members: AdminMemberMetrics[];
  counts?: {
    pendingWithdrawals: number;
    pendingDeposits?: number;
    pendingKyc: number;
    openTickets: number;
    newInquiries?: number;
    totalMembers: number;
  };
  hasMore?: {
    withdrawals: boolean;
    deposits?: boolean;
    kyc: boolean;
    tickets: boolean;
    inquiries?: boolean;
    members: boolean;
  };
  loadingMore?: {
    withdrawals: boolean;
    deposits?: boolean;
    kyc: boolean;
    tickets: boolean;
    inquiries?: boolean;
    members: boolean;
  };
  onLoadMore?: (
    queue: 'withdrawals' | 'deposits' | 'kyc' | 'tickets' | 'inquiries' | 'members'
  ) => Promise<void>;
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
  onDecideDeposit?: (
    item: AdminDepositRecord,
    decision: 'Completed' | 'Rejected',
    note: string,
    onChainMeta?: { verified: boolean; blockNumber: number | null }
  ) => Promise<void>;
  onUpdateInquiry?: (
    item: PublicInquiryRecord,
    status: PublicInquiryRecord['status'],
    note: string
  ) => Promise<void>;
}

export const AdminConsoleView: React.FC<AdminConsoleViewProps> = ({
  adminOwnerUid,
  withdrawals,
  kycSubmissions,
  tickets,
  deposits = [],
  inquiries = [],
  members,
  counts,
  hasMore,
  loadingMore,
  onLoadMore,
  loading,
  onRefresh,
  onDecideWithdrawal,
  onBulkDecideWithdrawals,
  onDecideKyc,
  onBulkDecideKyc,
  onRespondTicket,
  onUpdateMemberControl,
  onAdjustMemberBalance,
  onDecideDeposit,
  onUpdateInquiry,
}) => {
  const { formatMoney: formatUsd } = useCurrency();
  const [activeTab, setActiveTab] = useState<
    'withdrawals' | 'deposits' | 'kyc' | 'tickets' | 'inquiries' | 'analytics' | 'members'
  >('withdrawals');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [txCheckMap, setTxCheckMap] = useState<
    Record<string, { verified: boolean; message: string; blockNumber?: number | null; explorerUrl?: string }>
  >({});
  const [selectedWdIds, setSelectedWdIds] = useState<string[]>([]);
  const [selectedKycIds, setSelectedKycIds] = useState<string[]>([]);
  const [bulkWdNote, setBulkWdNote] = useState('');
  const [bulkKycNote, setBulkKycNote] = useState('');
  const [bulkBusy, setBulkBusy] = useState<'wd' | 'kyc' | null>(null);

  const [wdSearch, setWdSearch] = useState('');
  const [wdStatusFilter, setWdStatusFilter] = useState<'all' | 'pending' | 'completed' | 'rejected'>('all');
  const [depSearch, setDepSearch] = useState('');
  const [depStatusFilter, setDepStatusFilter] = useState<'all' | 'pending' | 'completed' | 'rejected'>('all');
  const [depVerifiedOnly, setDepVerifiedOnly] = useState(false);
  const [kycSearch, setKycSearch] = useState('');
  const [kycStatusFilter, setKycStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [tkSearch, setTkSearch] = useState('');
  const [tkStatusFilter, setTkStatusFilter] = useState<'all' | 'open' | 'in-review' | 'resolved'>('all');
  const [inqSearch, setInqSearch] = useState('');
  const [inqStatusFilter, setInqStatusFilter] = useState<'all' | 'new' | 'reviewed' | 'resolved'>('all');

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
  const pendingDeposits = useMemo(
    () => deposits.filter((d) => d.status === 'Pending'),
    [deposits]
  );
  const newInquiries = useMemo(
    () => inquiries.filter((i) => i.status === 'New'),
    [inquiries]
  );

  const filteredWithdrawals = useMemo(() => {
    const q = wdSearch.trim().toLowerCase();
    return withdrawals.filter((w) => {
      if (wdStatusFilter === 'pending' && w.status !== 'Pending' && w.status !== 'Processing') return false;
      if (wdStatusFilter === 'completed' && w.status !== 'Completed') return false;
      if (wdStatusFilter === 'rejected' && w.status !== 'Rejected') return false;
      if (!q) return true;
      return (
        w.memberName.toLowerCase().includes(q) ||
        w.memberId.toLowerCase().includes(q) ||
        w.memberEmail.toLowerCase().includes(q) ||
        w.network.toLowerCase().includes(q) ||
        w.address.toLowerCase().includes(q) ||
        (w.reviewerNote || '').toLowerCase().includes(q)
      );
    });
  }, [withdrawals, wdSearch, wdStatusFilter]);

  const filteredPendingWithdrawals = useMemo(
    () => filteredWithdrawals.filter((w) => w.status === 'Processing' || w.status === 'Pending'),
    [filteredWithdrawals]
  );

  const filteredDeposits = useMemo(() => {
    const q = depSearch.trim().toLowerCase();
    return deposits.filter((d) => {
      if (depStatusFilter === 'pending' && d.status !== 'Pending') return false;
      if (depStatusFilter === 'completed' && d.status !== 'Completed') return false;
      if (depStatusFilter === 'rejected' && d.status !== 'Rejected') return false;
      if (depVerifiedOnly && !d.onChainVerified) return false;
      if (!q) return true;
      return (
        d.memberName.toLowerCase().includes(q) ||
        d.memberId.toLowerCase().includes(q) ||
        d.memberEmail.toLowerCase().includes(q) ||
        d.network.toLowerCase().includes(q) ||
        d.txHash.toLowerCase().includes(q) ||
        (d.invoiceId || '').toLowerCase().includes(q) ||
        (d.reviewerNote || '').toLowerCase().includes(q)
      );
    });
  }, [deposits, depSearch, depStatusFilter, depVerifiedOnly]);

  const filteredKyc = useMemo(() => {
    const q = kycSearch.trim().toLowerCase();
    return kycSubmissions.filter((k) => {
      if (kycStatusFilter === 'pending' && k.status !== 'Pending') return false;
      if (kycStatusFilter === 'approved' && k.status !== 'Approved') return false;
      if (kycStatusFilter === 'rejected' && k.status !== 'Rejected') return false;
      if (!q) return true;
      return (
        k.legalName.toLowerCase().includes(q) ||
        k.memberId.toLowerCase().includes(q) ||
        k.email.toLowerCase().includes(q) ||
        k.country.toLowerCase().includes(q) ||
        k.documentType.toLowerCase().includes(q) ||
        (k.aadhaarMasked || '').toLowerCase().includes(q) ||
        (k.panNumber || '').toLowerCase().includes(q)
      );
    });
  }, [kycSubmissions, kycSearch, kycStatusFilter]);

  const filteredPendingKyc = useMemo(
    () => filteredKyc.filter((k) => k.status === 'Pending'),
    [filteredKyc]
  );

  const filteredTickets = useMemo(() => {
    const q = tkSearch.trim().toLowerCase();
    return tickets.filter((t) => {
      if (tkStatusFilter === 'open' && t.status !== 'Open') return false;
      if (tkStatusFilter === 'in-review' && t.status !== 'In Review') return false;
      if (tkStatusFilter === 'resolved' && t.status !== 'Resolved') return false;
      if (!q) return true;
      return (
        t.subject.toLowerCase().includes(q) ||
        t.memberName.toLowerCase().includes(q) ||
        t.memberId.toLowerCase().includes(q) ||
        t.memberEmail.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.message.toLowerCase().includes(q)
      );
    });
  }, [tickets, tkSearch, tkStatusFilter]);

  const filteredInquiries = useMemo(() => {
    const q = inqSearch.trim().toLowerCase();
    return inquiries.filter((i) => {
      if (inqStatusFilter === 'new' && i.status !== 'New') return false;
      if (inqStatusFilter === 'reviewed' && i.status !== 'Reviewed') return false;
      if (inqStatusFilter === 'resolved' && i.status !== 'Resolved') return false;
      if (!q) return true;
      return (
        i.name.toLowerCase().includes(q) ||
        i.email.toLowerCase().includes(q) ||
        i.source.toLowerCase().includes(q) ||
        i.message.toLowerCase().includes(q) ||
        (i.adminNote || '').toLowerCase().includes(q)
      );
    });
  }, [inquiries, inqSearch, inqStatusFilter]);

  const dateStamp = new Date().toISOString().slice(0, 10);

  const exportWithdrawalsCsv = () => {
    downloadCsvFile(
      `solis-vault-withdrawals-${dateStamp}.csv`,
      ['ID', 'Member ID', 'Member Name', 'Email', 'Amount USD', 'Network', 'Address', 'Status', 'Date', 'Reviewer Note'],
      filteredWithdrawals.map((w) => [
        w.id,
        w.memberId,
        w.memberName,
        w.memberEmail,
        w.amount.toFixed(2),
        w.network,
        w.address,
        w.status,
        w.date,
        w.reviewerNote || '',
      ])
    );
  };

  const exportDepositsCsv = () => {
    downloadCsvFile(
      `solis-vault-deposits-${dateStamp}.csv`,
      ['ID', 'Member ID', 'Member Name', 'Email', 'Amount USD', 'Network', 'TX Hash', 'Invoice ID', 'On-Chain Verified', 'Block', 'Status', 'Date', 'Reviewer Note'],
      filteredDeposits.map((d) => [
        d.id,
        d.memberId,
        d.memberName,
        d.memberEmail,
        d.amount.toFixed(2),
        d.network,
        d.txHash,
        d.invoiceId || '',
        d.onChainVerified ? 'Yes' : 'No',
        d.onChainBlock ?? '',
        d.status,
        d.date,
        d.reviewerNote || '',
      ])
    );
  };

  const exportKycCsv = () => {
    downloadCsvFile(
      `solis-vault-kyc-${dateStamp}.csv`,
      ['ID', 'Member ID', 'Legal Name', 'Email', 'Country', 'DOB', 'Document Type', 'Doc Last4', 'Aadhaar Masked', 'PAN', 'Status', 'Submitted At', 'Reviewer Note'],
      filteredKyc.map((k) => [
        k.id,
        k.memberId,
        k.legalName,
        k.email,
        k.country,
        k.dateOfBirth,
        k.documentType,
        k.documentLast4,
        k.aadhaarMasked || '',
        k.panNumber || '',
        k.status,
        k.submittedAt,
        k.reviewerNote || '',
      ])
    );
  };

  const exportTicketsCsv = () => {
    downloadCsvFile(
      `solis-vault-tickets-${dateStamp}.csv`,
      ['ID', 'Member ID', 'Member Name', 'Email', 'Subject', 'Category', 'Priority', 'Status', 'Created At', 'Message', 'Reply'],
      filteredTickets.map((t) => [
        t.id,
        t.memberId,
        t.memberName,
        t.memberEmail,
        t.subject,
        t.category,
        t.priority,
        t.status,
        t.createdAt,
        t.message,
        t.reply || '',
      ])
    );
  };

  const exportInquiriesCsv = () => {
    downloadCsvFile(
      `solis-vault-inquiries-${dateStamp}.csv`,
      ['ID', 'Name', 'Email', 'Source', 'Status', 'Submitted At', 'Message', 'Admin Note'],
      filteredInquiries.map((i) => [
        i.id,
        i.name,
        i.email,
        i.source,
        i.status,
        i.createdAtLabel,
        i.message,
        i.adminNote || '',
      ])
    );
  };

  const exportMembersCsv = () => {
    downloadCsvFile(
      `solis-vault-members-${dateStamp}.csv`,
      ['UID', 'Member ID', 'Full Name', 'Email', 'Role', 'Account Status', 'KYC Status', 'Frozen', 'Total Staked USD', 'Activation Wallet USD', 'Income Wallet USD', 'Total Earning USD', 'SLV Balance'],
      filteredMembers.map((m) => [
        m.uid,
        m.memberId,
        m.fullName,
        m.email,
        m.roleLabel,
        m.accountStatus,
        m.kycStatus,
        m.isFrozen ? 'Yes' : 'No',
        m.totalStaked.toFixed(2),
        m.activationWallet.toFixed(2),
        m.incomeWallet.toFixed(2),
        m.totalEarning.toFixed(2),
        m.slvBalance.toFixed(4),
      ])
    );
  };

  const handleCheckDepositOnChain = async (dep: AdminDepositRecord) => {
    setBusyId(`chk-${dep.id}`);
    try {
      const res = await fetch(
        `/api/verify-tx?network=${encodeURIComponent(dep.network)}&txHash=${encodeURIComponent(dep.txHash)}`
      );
      const data = await res.json();
      setTxCheckMap((prev) => ({ ...prev, [dep.id]: data }));
    } catch {
      setTxCheckMap((prev) => ({
        ...prev,
        [dep.id]: { verified: false, message: 'Blockchain API unavailable.' },
      }));
    } finally {
      setBusyId(null);
    }
  };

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

  const selectedWithdrawals = filteredPendingWithdrawals.filter((w) =>
    selectedWdIds.includes(w.id)
  );
  const selectedKycs = filteredPendingKyc.filter((k) => selectedKycIds.includes(k.id));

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
            {analytics.activeMembers}/{counts?.totalMembers ?? analytics.totalMembers} active members
          </div>
        </div>
        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sv-text-muted)]">
            PENDING WITHDRAWALS
          </div>
          <div className="text-xl font-bold font-mono-tabular text-[var(--sv-text-primary)] mt-1">
            {counts?.pendingWithdrawals ?? pendingWithdrawals.length} · {formatUsd(pendingWdUsd)}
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
            {counts?.pendingKyc ?? pendingKyc.length} awaiting approval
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
            {counts?.openTickets ?? openTickets.length} open / in review
          </div>
          <div className="text-[11px] text-[var(--sv-text-subtle)] mt-1">
            {tickets.length} loaded tickets
          </div>
        </div>
      </div>

      {/* Queue & Analytics Tabs */}
      <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[var(--sv-surface)] border border-[var(--sv-border)] w-full max-w-full overflow-x-auto">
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
          <span>Withdrawals ({counts?.pendingWithdrawals ?? pendingWithdrawals.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('deposits')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'deposits'
              ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)] font-bold'
              : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
          }`}
        >
          <ArrowDownCircle className="w-3.5 h-3.5" />
          <span>Deposits ({counts?.pendingDeposits ?? pendingDeposits.length})</span>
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
          <span>KYC Queue ({counts?.pendingKyc ?? pendingKyc.length})</span>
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
          <span>Support Tickets ({counts?.openTickets ?? openTickets.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('inquiries')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'inquiries'
              ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)] font-bold'
              : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
          }`}
        >
          <Mail className="w-3.5 h-3.5" />
          <span>Inquiries ({counts?.newInquiries ?? newInquiries.length})</span>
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
          <span>Members &amp; Controls ({counts?.totalMembers ?? members.length})</span>
        </button>
      </div>

      {/* Tab 1: Withdrawals (with Search, Filters, CSV Export & Bulk Approval) */}
      {activeTab === 'withdrawals' && (
        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl overflow-hidden">
          <div className="p-4 border-b border-[var(--sv-border-subtle)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-3.5 h-3.5 text-[var(--sv-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search member, email, network, address..."
                  value={wdSearch}
                  onChange={(e) => setWdSearch(e.target.value)}
                  className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg pl-8 pr-7 py-2 text-xs text-[var(--sv-text-primary)] outline-hidden"
                />
                {wdSearch && (
                  <button
                    type="button"
                    aria-label="Clear withdrawal search"
                    onClick={() => setWdSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--sv-text-subtle)] hover:text-[var(--sv-text-primary)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)]">
                {(['all', 'pending', 'completed', 'rejected'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setWdStatusFilter(f)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize cursor-pointer ${
                      wdStatusFilter === f
                        ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)]'
                        : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] font-mono-tabular text-[var(--sv-text-subtle)]">
                {filteredWithdrawals.length}/{withdrawals.length}
              </span>
              <button
                type="button"
                disabled={filteredWithdrawals.length === 0}
                onClick={exportWithdrawalsCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] disabled:opacity-40 border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[var(--sv-accent-text)]" />
                <span>CSV</span>
              </button>
            </div>
          </div>

          {filteredPendingWithdrawals.length > 0 && (
            <div className="p-4 border-b border-[var(--sv-border-subtle)] bg-[var(--sv-surface-elevated)]/50 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedWdIds(
                      selectedWithdrawals.length === filteredPendingWithdrawals.length
                        ? []
                        : filteredPendingWithdrawals.map((w) => w.id)
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--sv-surface)] border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] cursor-pointer"
                >
                  {selectedWithdrawals.length === filteredPendingWithdrawals.length ? (
                    <CheckSquare className="w-3.5 h-3.5 text-[var(--sv-accent-text)]" />
                  ) : (
                    <Square className="w-3.5 h-3.5 text-[var(--sv-text-muted)]" />
                  )}
                  <span>
                    {selectedWithdrawals.length === filteredPendingWithdrawals.length
                      ? 'Deselect All'
                      : `Select Visible Pending (${filteredPendingWithdrawals.length})`}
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

          {filteredWithdrawals.length === 0 ? (
            <div className="p-12 text-center space-y-2 text-xs text-[var(--sv-text-muted)]">
              <p>
                {withdrawals.length === 0
                  ? 'No member withdrawal requests in the queue yet.'
                  : 'No withdrawal requests match your search or status filter.'}
              </p>
              {(wdSearch || wdStatusFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setWdSearch('');
                    setWdStatusFilter('all');
                  }}
                  className="text-[var(--sv-accent-text)] font-semibold hover:underline cursor-pointer"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-[var(--sv-border-subtle)]">
              {filteredWithdrawals.map((wd) => {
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
          {hasMore?.withdrawals && onLoadMore && (
            <div className="px-5 py-3 border-t border-[var(--sv-border-subtle)] bg-[var(--sv-table-head)] flex items-center justify-between gap-3">
              <span className="text-[11px] text-[var(--sv-text-muted)]">
                Showing {withdrawals.length} loaded withdrawal request(s)
              </span>
              <button
                type="button"
                onClick={() => void onLoadMore('withdrawals')}
                disabled={loadingMore?.withdrawals}
                className="px-3.5 py-1.5 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] disabled:opacity-50 border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] cursor-pointer"
              >
                {loadingMore?.withdrawals ? 'Loading...' : 'Load More Withdrawals'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: KYC Queue (with Search, Filters, CSV Export & Bulk Approval) */}
      {activeTab === 'kyc' && (
        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl overflow-hidden">
          <div className="p-4 border-b border-[var(--sv-border-subtle)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-3.5 h-3.5 text-[var(--sv-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search legal name, ID, email, country, doc..."
                  value={kycSearch}
                  onChange={(e) => setKycSearch(e.target.value)}
                  className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg pl-8 pr-7 py-2 text-xs text-[var(--sv-text-primary)] outline-hidden"
                />
                {kycSearch && (
                  <button
                    type="button"
                    aria-label="Clear KYC search"
                    onClick={() => setKycSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--sv-text-subtle)] hover:text-[var(--sv-text-primary)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)]">
                {(['all', 'pending', 'approved', 'rejected'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setKycStatusFilter(f)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize cursor-pointer ${
                      kycStatusFilter === f
                        ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)]'
                        : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] font-mono-tabular text-[var(--sv-text-subtle)]">
                {filteredKyc.length}/{kycSubmissions.length}
              </span>
              <button
                type="button"
                disabled={filteredKyc.length === 0}
                onClick={exportKycCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] disabled:opacity-40 border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[var(--sv-accent-text)]" />
                <span>CSV</span>
              </button>
            </div>
          </div>

          {filteredPendingKyc.length > 0 && (
            <div className="p-4 border-b border-[var(--sv-border-subtle)] bg-[var(--sv-surface-elevated)]/50 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setSelectedKycIds(
                      selectedKycs.length === filteredPendingKyc.length
                        ? []
                        : filteredPendingKyc.map((k) => k.id)
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--sv-surface)] border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] cursor-pointer"
                >
                  {selectedKycs.length === filteredPendingKyc.length ? (
                    <CheckSquare className="w-3.5 h-3.5 text-[var(--sv-accent-text)]" />
                  ) : (
                    <Square className="w-3.5 h-3.5 text-[var(--sv-text-muted)]" />
                  )}
                  <span>
                    {selectedKycs.length === filteredPendingKyc.length
                      ? 'Deselect All'
                      : `Select Visible Pending (${filteredPendingKyc.length})`}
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

          {filteredKyc.length === 0 ? (
            <div className="p-12 text-center space-y-2 text-xs text-[var(--sv-text-muted)]">
              <p>
                {kycSubmissions.length === 0
                  ? 'No member KYC submissions received yet.'
                  : 'No KYC submissions match your search or status filter.'}
              </p>
              {(kycSearch || kycStatusFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setKycSearch('');
                    setKycStatusFilter('all');
                  }}
                  className="text-[var(--sv-accent-text)] font-semibold hover:underline cursor-pointer"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-[var(--sv-border-subtle)]">
              {filteredKyc.map((item) => {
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
          {hasMore?.kyc && onLoadMore && (
            <div className="px-5 py-3 border-t border-[var(--sv-border-subtle)] bg-[var(--sv-table-head)] flex items-center justify-between gap-3">
              <span className="text-[11px] text-[var(--sv-text-muted)]">
                Showing {kycSubmissions.length} loaded KYC packet(s)
              </span>
              <button
                type="button"
                onClick={() => void onLoadMore('kyc')}
                disabled={loadingMore?.kyc}
                className="px-3.5 py-1.5 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] disabled:opacity-50 border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] cursor-pointer"
              >
                {loadingMore?.kyc ? 'Loading...' : 'Load More KYC'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Support Tickets (with Search, Filters & CSV Export) */}
      {activeTab === 'tickets' && (
        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl overflow-hidden">
          <div className="p-4 border-b border-[var(--sv-border-subtle)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-3.5 h-3.5 text-[var(--sv-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search subject, member, category, message..."
                  value={tkSearch}
                  onChange={(e) => setTkSearch(e.target.value)}
                  className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg pl-8 pr-7 py-2 text-xs text-[var(--sv-text-primary)] outline-hidden"
                />
                {tkSearch && (
                  <button
                    type="button"
                    aria-label="Clear ticket search"
                    onClick={() => setTkSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--sv-text-subtle)] hover:text-[var(--sv-text-primary)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)]">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'open', label: 'Open' },
                    { id: 'in-review', label: 'In Review' },
                    { id: 'resolved', label: 'Resolved' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setTkStatusFilter(f.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                      tkStatusFilter === f.id
                        ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)]'
                        : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] font-mono-tabular text-[var(--sv-text-subtle)]">
                {filteredTickets.length}/{tickets.length}
              </span>
              <button
                type="button"
                disabled={filteredTickets.length === 0}
                onClick={exportTicketsCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] disabled:opacity-40 border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[var(--sv-accent-text)]" />
                <span>CSV</span>
              </button>
            </div>
          </div>

          {filteredTickets.length === 0 ? (
            <div className="p-12 text-center space-y-2 text-xs text-[var(--sv-text-muted)]">
              <p>
                {tickets.length === 0
                  ? 'No support tickets submitted yet.'
                  : 'No support tickets match your search or status filter.'}
              </p>
              {(tkSearch || tkStatusFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setTkSearch('');
                    setTkStatusFilter('all');
                  }}
                  className="text-[var(--sv-accent-text)] font-semibold hover:underline cursor-pointer"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-[var(--sv-border-subtle)]">
              {filteredTickets.map((tk) => {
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
          {hasMore?.tickets && onLoadMore && (
            <div className="px-5 py-3 border-t border-[var(--sv-border-subtle)] bg-[var(--sv-table-head)] flex items-center justify-between gap-3">
              <span className="text-[11px] text-[var(--sv-text-muted)]">
                Showing {tickets.length} loaded ticket(s)
              </span>
              <button
                type="button"
                onClick={() => void onLoadMore('tickets')}
                disabled={loadingMore?.tickets}
                className="px-3.5 py-1.5 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] disabled:opacity-50 border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] cursor-pointer"
              >
                {loadingMore?.tickets ? 'Loading...' : 'Load More Tickets'}
              </button>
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
                  className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg pl-8 pr-7 py-2 text-xs text-[var(--sv-text-primary)] outline-hidden"
                />
                {memberSearch && (
                  <button
                    type="button"
                    aria-label="Clear member search"
                    onClick={() => setMemberSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--sv-text-subtle)] hover:text-[var(--sv-text-primary)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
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
                <button
                  type="button"
                  disabled={filteredMembers.length === 0}
                  onClick={exportMembersCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] disabled:opacity-40 border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[var(--sv-accent-text)]" />
                  <span>CSV</span>
                </button>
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
            {hasMore?.members && onLoadMore && (
              <div className="px-5 py-3 border-t border-[var(--sv-border-subtle)] bg-[var(--sv-table-head)] flex items-center justify-between gap-3">
                <span className="text-[11px] text-[var(--sv-text-muted)]">
                  Showing {members.length} of {counts?.totalMembers ?? members.length} member(s)
                </span>
                <button
                  type="button"
                  onClick={() => void onLoadMore('members')}
                  disabled={loadingMore?.members}
                  className="px-3.5 py-1.5 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] disabled:opacity-50 border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] cursor-pointer"
                >
                  {loadingMore?.members ? 'Loading...' : 'Load More Members'}
                </button>
              </div>
            )}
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

      {/* Tab: Deposits Approval Queue */}
      {activeTab === 'deposits' && (
        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl overflow-hidden">
          <div className="p-4 border-b border-[var(--sv-border-subtle)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-3.5 h-3.5 text-[var(--sv-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search member, TX hash, invoice ID, network..."
                  value={depSearch}
                  onChange={(e) => setDepSearch(e.target.value)}
                  className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg pl-8 pr-7 py-2 text-xs text-[var(--sv-text-primary)] outline-hidden"
                />
                {depSearch && (
                  <button
                    type="button"
                    aria-label="Clear deposit search"
                    onClick={() => setDepSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--sv-text-subtle)] hover:text-[var(--sv-text-primary)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)]">
                {(['all', 'pending', 'completed', 'rejected'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setDepStatusFilter(f)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize cursor-pointer ${
                      depStatusFilter === f
                        ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)]'
                        : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setDepVerifiedOnly((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                  depVerifiedOnly
                    ? 'bg-sky-500/15 border-sky-500/40 text-sky-700 dark:text-sky-300'
                    : 'bg-[var(--sv-input)] border-[var(--sv-border)] text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>On-Chain Verified</span>
              </button>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] font-mono-tabular text-[var(--sv-text-subtle)]">
                {filteredDeposits.length}/{deposits.length}
              </span>
              <button
                type="button"
                disabled={filteredDeposits.length === 0}
                onClick={exportDepositsCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] disabled:opacity-40 border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[var(--sv-accent-text)]" />
                <span>CSV</span>
              </button>
            </div>
          </div>

          {filteredDeposits.length === 0 ? (
            <div className="p-10 text-center space-y-2 text-xs text-[var(--sv-text-muted)]">
              <p>
                {deposits.length === 0
                  ? 'No deposit verification requests submitted yet.'
                  : 'No deposit requests match your search or filters.'}
              </p>
              {(depSearch || depStatusFilter !== 'all' || depVerifiedOnly) && (
                <button
                  type="button"
                  onClick={() => {
                    setDepSearch('');
                    setDepStatusFilter('all');
                    setDepVerifiedOnly(false);
                  }}
                  className="text-[var(--sv-accent-text)] font-semibold hover:underline cursor-pointer"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-[var(--sv-border-subtle)]">
              {filteredDeposits.map((dep) => {
                const check = txCheckMap[dep.id];
                const draftNote = notes[`dep-${dep.id}`] ?? dep.reviewerNote ?? '';
                const isPending = dep.status === 'Pending';
                return (
                  <div key={dep.id} className="p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[var(--sv-text-primary)]">
                            {dep.memberName}
                          </span>
                          <span className="text-[11px] font-mono-tabular text-[var(--sv-accent-text)]">
                            {dep.memberId}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                              dep.status === 'Completed'
                                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-400'
                                : dep.status === 'Rejected'
                                ? 'bg-red-500/10 border-red-500/25 text-red-700 dark:text-red-400'
                                : 'bg-amber-500/10 border-amber-500/25 text-amber-800 dark:text-amber-300'
                            }`}
                          >
                            {dep.status}
                          </span>
                          {dep.onChainVerified && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-sky-500/10 border border-sky-500/25 text-sky-700 dark:text-sky-400">
                              On-Chain Confirmed{dep.onChainBlock ? ` #${dep.onChainBlock}` : ''}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[var(--sv-text-muted)]">
                          {dep.memberEmail} · {dep.network} · {dep.date}
                          {dep.invoiceId ? ` · Invoice ${dep.invoiceId}` : ''}
                        </div>
                        <div className="text-[11px] font-mono-tabular text-[var(--sv-text-secondary)] break-all">
                          TX: {dep.txHash}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-base font-bold font-mono-tabular text-emerald-700 dark:text-emerald-400">
                          +{formatUsd(dep.amount)}
                        </div>
                        <button
                          type="button"
                          disabled={busyId === `chk-${dep.id}`}
                          onClick={() => handleCheckDepositOnChain(dep)}
                          className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                        >
                          <RefreshCw
                            className={`w-3 h-3 ${busyId === `chk-${dep.id}` ? 'animate-spin' : ''}`}
                          />
                          <span>{busyId === `chk-${dep.id}` ? 'Checking...' : 'Check On-Chain'}</span>
                        </button>
                      </div>
                    </div>

                    {check && (
                      <div
                        className={`p-2.5 rounded-lg border text-[11px] flex flex-wrap items-center justify-between gap-2 ${
                          check.verified
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        <span>{check.message}</span>
                        {check.explorerUrl && (
                          <a
                            href={check.explorerUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 underline font-semibold"
                          >
                            <span>Explorer</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    )}

                    {isPending && onDecideDeposit && (
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          placeholder="Reviewer note (optional)..."
                          value={draftNote}
                          onChange={(e) =>
                            setNotes((prev) => ({ ...prev, [`dep-${dep.id}`]: e.target.value }))
                          }
                          className="flex-1 bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg px-3 py-2 text-xs text-[var(--sv-text-primary)] outline-hidden"
                        />
                        <button
                          type="button"
                          disabled={busyId === `dep-${dep.id}`}
                          onClick={async () => {
                            setBusyId(`dep-${dep.id}`);
                            try {
                              await onDecideDeposit(
                                dep,
                                'Completed',
                                draftNote,
                                check
                                  ? {
                                      verified: check.verified,
                                      blockNumber: check.blockNumber ?? null,
                                    }
                                  : undefined
                              );
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve &amp; Credit</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === `dep-${dep.id}`}
                          onClick={async () => {
                            setBusyId(`dep-${dep.id}`);
                            try {
                              await onDecideDeposit(dep, 'Rejected', draftNote);
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {hasMore?.deposits && onLoadMore && (
            <div className="px-5 py-3 border-t border-[var(--sv-border-subtle)] bg-[var(--sv-table-head)] flex items-center justify-between gap-3">
              <span className="text-[11px] text-[var(--sv-text-muted)]">
                Showing {deposits.length} loaded deposit request(s)
              </span>
              <button
                type="button"
                onClick={() => void onLoadMore('deposits')}
                disabled={loadingMore?.deposits}
                className="px-3.5 py-1.5 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] disabled:opacity-50 border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] cursor-pointer"
              >
                {loadingMore?.deposits ? 'Loading...' : 'Load More Deposits'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Tab: Public Contact Us Inquiries */}
      {activeTab === 'inquiries' && (
        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl overflow-hidden">
          <div className="p-4 border-b border-[var(--sv-border-subtle)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-3.5 h-3.5 text-[var(--sv-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search name, email, source, message..."
                  value={inqSearch}
                  onChange={(e) => setInqSearch(e.target.value)}
                  className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg pl-8 pr-7 py-2 text-xs text-[var(--sv-text-primary)] outline-hidden"
                />
                {inqSearch && (
                  <button
                    type="button"
                    aria-label="Clear inquiry search"
                    onClick={() => setInqSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--sv-text-subtle)] hover:text-[var(--sv-text-primary)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)]">
                {(['all', 'new', 'reviewed', 'resolved'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setInqStatusFilter(f)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize cursor-pointer ${
                      inqStatusFilter === f
                        ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)]'
                        : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] font-mono-tabular text-[var(--sv-text-subtle)]">
                {filteredInquiries.length}/{inquiries.length}
              </span>
              <button
                type="button"
                disabled={filteredInquiries.length === 0}
                onClick={exportInquiriesCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] disabled:opacity-40 border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[var(--sv-accent-text)]" />
                <span>CSV</span>
              </button>
            </div>
          </div>

          {filteredInquiries.length === 0 ? (
            <div className="p-10 text-center space-y-2 text-xs text-[var(--sv-text-muted)]">
              <p>
                {inquiries.length === 0
                  ? 'No public Contact Us inquiries submitted yet.'
                  : 'No public inquiries match your search or status filter.'}
              </p>
              {(inqSearch || inqStatusFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setInqSearch('');
                    setInqStatusFilter('all');
                  }}
                  className="text-[var(--sv-accent-text)] font-semibold hover:underline cursor-pointer"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-[var(--sv-border-subtle)]">
              {filteredInquiries.map((inq) => {
                const draftNote = notes[`inq-${inq.id}`] ?? inq.adminNote ?? '';
                return (
                  <div key={inq.id} className="p-4 sm:p-5 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[var(--sv-text-primary)]">
                            {inq.name}
                          </span>
                          <span className="text-xs text-[var(--sv-accent-text)]">{inq.email}</span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                              inq.status === 'Resolved'
                                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-400'
                                : inq.status === 'Reviewed'
                                ? 'bg-sky-500/10 border-sky-500/25 text-sky-700 dark:text-sky-400'
                                : 'bg-amber-500/10 border-amber-500/25 text-amber-800 dark:text-amber-300'
                            }`}
                          >
                            {inq.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--sv-text-subtle)] mt-0.5">
                          {inq.source} · {inq.createdAtLabel}
                        </div>
                      </div>
                    </div>
                    <p className="text-xs text-[var(--sv-text-secondary)] whitespace-pre-wrap bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg p-3">
                      {inq.message}
                    </p>
                    {onUpdateInquiry && (
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          placeholder="Internal follow-up note..."
                          value={draftNote}
                          onChange={(e) =>
                            setNotes((prev) => ({ ...prev, [`inq-${inq.id}`]: e.target.value }))
                          }
                          className="flex-1 bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg px-3 py-2 text-xs text-[var(--sv-text-primary)] outline-hidden"
                        />
                        <button
                          type="button"
                          disabled={busyId === `inq-${inq.id}`}
                          onClick={async () => {
                            setBusyId(`inq-${inq.id}`);
                            try {
                              await onUpdateInquiry(inq, 'Reviewed', draftNote);
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                        >
                          Mark Reviewed
                        </button>
                        <button
                          type="button"
                          disabled={busyId === `inq-${inq.id}`}
                          onClick={async () => {
                            setBusyId(`inq-${inq.id}`);
                            try {
                              await onUpdateInquiry(inq, 'Resolved', draftNote);
                            } finally {
                              setBusyId(null);
                            }
                          }}
                          className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                        >
                          Mark Resolved
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {hasMore?.inquiries && onLoadMore && (
            <div className="px-5 py-3 border-t border-[var(--sv-border-subtle)] bg-[var(--sv-table-head)] flex items-center justify-between gap-3">
              <span className="text-[11px] text-[var(--sv-text-muted)]">
                Showing {inquiries.length} loaded inquiry item(s)
              </span>
              <button
                type="button"
                onClick={() => void onLoadMore('inquiries')}
                disabled={loadingMore?.inquiries}
                className="px-3.5 py-1.5 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] disabled:opacity-50 border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] cursor-pointer"
              >
                {loadingMore?.inquiries ? 'Loading...' : 'Load More Inquiries'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
