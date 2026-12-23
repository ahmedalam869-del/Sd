import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Copy,
  Check,
  FileCheck2,
  FileSpreadsheet,
  HandCoins,
  Headphones,
  Layers,
  Lock,
  MessageSquareText,
  QrCode,
  ReceiptText,
  Share2,
  ShieldCheck,
  TrendingUp,
  Users,
  Wallet,
  XCircle,
  Zap,
  AlertCircle,
  Gem,
} from 'lucide-react';
import {
  MemberState,
  NavSectionId,
  SecurityConfigState,
  SupportTicket,
} from '../../types/dashboard';
import { useCurrency } from '../../currency/CurrencyContext';
import { AnimatedMoney, AnimatedSlv } from '../AnimatedNumber';
import { VipMilestoneBadge } from '../VipMilestoneBadge';
import { getNextVipMilestone, getVipMilestone } from '../../utils/vipMilestones';
import { SdVaultsPortal } from './SdVaultsPortal';

interface CustomerPortalViewProps {
  state: MemberState;
  ownerUid?: string;
  securityConfig: SecurityConfigState;
  isAdmin?: boolean;
  onNavigate: (section: NavSectionId) => void;
  onOpenActivateModal: () => void;
  onOpenQuickDepositModal: () => void;
  onCreateTicket?: (
    subject: string,
    category: SupportTicket['category'],
    priority: SupportTicket['priority'],
    message: string
  ) => void;
  onSubmitDeposit?: (
    amount: number,
    networkLabel: string,
    txHash: string,
    onChainMeta?: { verified: boolean; blockNumber: number | null },
    invoiceId?: string
  ) => Promise<boolean> | void;
  onCopyText: (text: string, label: string) => void;
  onSignOut?: () => void;
}

type PortalTab = 'vaults' | 'withdrawals' | 'tickets' | 'statements';
type PortalMode = 'sd-portal' | 'member-hub';

export const CustomerPortalView: React.FC<CustomerPortalViewProps> = ({
  state,
  ownerUid,
  securityConfig,
  isAdmin = false,
  onNavigate,
  onOpenActivateModal,
  onOpenQuickDepositModal,
  onCreateTicket,
  onSubmitDeposit,
  onCopyText,
  onSignOut,
}) => {
  const { formatMoney, formatWholeMoney } = useCurrency();
  const [portalMode, setPortalMode] = useState<PortalMode>('sd-portal');
  const [activeTab, setActiveTab] = useState<PortalTab>('vaults');
  const [copiedId, setCopiedId] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const totalPortfolioUsd =
    state.incomeWallet + state.activationWallet + state.totalStaked;
  const runningStakes = useMemo(
    () => state.activeStakes.filter((s) => s.status === 'Running'),
    [state.activeStakes]
  );
  const openTickets = useMemo(
    () => state.supportTickets.filter((t) => t.status !== 'Resolved'),
    [state.supportTickets]
  );
  const pendingWithdrawals = useMemo(
    () =>
      state.withdrawals.filter(
        (w) => w.status === 'Pending' || w.status === 'Processing'
      ),
    [state.withdrawals]
  );
  const currentVip = getVipMilestone(state.totalStaked);
  const nextVip = getNextVipMilestone(state.totalStaked);
  const referralUrl = `https://solisvault.site/register?ref=${state.profile.memberId}`;

  const twoFactorReady =
    securityConfig.totpEnabled || state.profile.twoFactorEnabled;
  const securityReady = twoFactorReady && securityConfig.hasWithdrawalPin;

  const checklist = useMemo(
    () => [
      {
        id: 'activation',
        title: 'Member ID Activation',
        desc:
          state.accountStatus === 'Active'
            ? `Active under ID ${state.profile.memberId}`
            : 'Activate your ID to unlock full network perks',
        done: state.accountStatus === 'Active',
        statusLabel: state.accountStatus === 'Active' ? 'Active' : 'Action Needed',
        actionLabel: 'Activate ID',
        onClick: () =>
          state.accountStatus === 'Active'
            ? onNavigate('profile')
            : onOpenActivateModal(),
        icon: Zap,
      },
      {
        id: 'kyc',
        title: 'Identity & KYC',
        desc:
          state.kycStatus === 'Approved'
            ? state.kycTier || 'Verified member status active'
            : state.kycStatus === 'Pending'
            ? 'Submitted packet under compliance review'
            : state.kycStatus === 'Rejected'
            ? state.kycNote || 'Update documents and resubmit'
            : 'Required for staking and withdrawals',
        done: state.kycStatus === 'Approved',
        statusLabel: state.kycStatus,
        actionLabel:
          state.kycStatus === 'Pending' ? 'View Status' : 'Verify Identity',
        onClick: () => onNavigate('kyc'),
        icon: FileCheck2,
      },
      {
        id: 'security',
        title: '2FA & Withdrawal PIN',
        desc: securityReady
          ? 'TOTP Authenticator & 6-digit PIN enabled'
          : twoFactorReady
          ? 'Set a 6-digit Withdrawal PIN for payout protection'
          : securityConfig.hasWithdrawalPin
          ? 'Enable 2FA Authenticator for full account defense'
          : 'Enable 2FA and set a Withdrawal PIN',
        done: securityReady,
        statusLabel: securityReady ? 'Protected' : 'Incomplete',
        actionLabel: 'Manage Security',
        onClick: () => onNavigate('security'),
        icon: ShieldCheck,
      },
      {
        id: 'wallet',
        title: 'Saved Payout Wallet',
        desc:
          state.walletAddresses.length > 0
            ? `${state.walletAddresses.length} saved address(es) ready`
            : 'Add a verified TRC-20, BEP-20, or ERC-20 wallet',
        done: state.walletAddresses.length > 0,
        statusLabel: state.walletAddresses.length > 0 ? 'Ready' : 'Not Added',
        actionLabel: 'Add Wallet',
        onClick: () => onNavigate('wallet-address'),
        icon: Wallet,
      },
    ],
    [
      state.accountStatus,
      state.profile.memberId,
      state.kycStatus,
      state.kycTier,
      state.kycNote,
      state.walletAddresses.length,
      securityReady,
      twoFactorReady,
      securityConfig.hasWithdrawalPin,
      onNavigate,
      onOpenActivateModal,
    ]
  );

  const completedSteps = checklist.filter((c) => c.done).length;
  const completionPct = Math.round((completedSteps / checklist.length) * 100);

  const handleCopyMemberId = () => {
    onCopyText(state.profile.memberId, 'Member ID');
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  };

  const handleCopyReferral = () => {
    onCopyText(referralUrl, 'Referral link');
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const statusPillClass = (status: string) => {
    if (
      status === 'Completed' ||
      status === 'Approved' ||
      status === 'Running' ||
      status === 'Active' ||
      status === 'Resolved'
    ) {
      return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25';
    }
    if (status === 'Rejected') {
      return 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/25';
    }
    return 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25';
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 rounded-xl bg-[var(--sv-surface)] border border-[var(--sv-border)] gap-1">
          <button
            type="button"
            onClick={() => setPortalMode('sd-portal')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              portalMode === 'sd-portal'
                ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)] font-bold'
                : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
            }`}
          >
            Solis Vault Ecosystem
          </button>
          <button
            type="button"
            onClick={() => setPortalMode('member-hub')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              portalMode === 'member-hub'
                ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)] font-bold'
                : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
            }`}
          >
            Member Self-Service Hub
          </button>
        </div>
      </div>

      {portalMode === 'sd-portal' ? (
        <SdVaultsPortal
          state={state}
          ownerUid={ownerUid}
          isAdmin={isAdmin}
          onNavigate={onNavigate}
          onOpenActivateModal={onOpenActivateModal}
          onOpenQuickDepositModal={onOpenQuickDepositModal}
          onCreateTicket={onCreateTicket}
          onSubmitDeposit={onSubmitDeposit}
          onCopyText={onCopyText}
          onSignOut={onSignOut}
          embedded
        />
      ) : (
        <div className="space-y-5">
      {/* Welcome Hero Banner */}
      <section className="relative overflow-hidden bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-2xl p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 w-64 h-64 rounded-full bg-[var(--sv-accent-soft)] blur-3xl opacity-70"
        />
        <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-5">
          <div className="space-y-2.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--sv-accent-soft)] border border-[var(--sv-accent-border)] text-[var(--sv-accent-text)]">
                Self-Service Customer Portal
              </span>
              <VipMilestoneBadge totalStaked={state.totalStaked} size="xs" showNextHint />
            </div>

            <h2 className="text-xl sm:text-2xl font-bold text-[var(--sv-text-primary)] tracking-tight">
              Welcome back, {state.profile.fullName}
            </h2>

            <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--sv-text-muted)]">
              <button
                type="button"
                onClick={handleCopyMemberId}
                className="inline-flex items-center gap-1.5 font-mono-tabular font-semibold text-[var(--sv-text-primary)] hover:text-[var(--sv-accent-text)] transition-colors cursor-pointer"
              >
                <span>ID: {state.profile.memberId}</span>
                {copiedId ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-[var(--sv-text-subtle)]" />
                )}
              </button>

              <span aria-hidden="true" className="text-[var(--sv-border-strong)]">
                |
              </span>

              <span className="inline-flex items-center gap-1.5">
                {state.accountStatus === 'Active' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <XCircle className="w-3.5 h-3.5 text-red-500" />
                )}
                <span>Account {state.accountStatus}</span>
              </span>

              <span aria-hidden="true" className="text-[var(--sv-border-strong)]">
                |
              </span>

              <span className="inline-flex items-center gap-1.5">
                {state.kycStatus === 'Approved' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                ) : state.kycStatus === 'Pending' ? (
                  <Clock className="w-3.5 h-3.5 text-sky-500" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 text-amber-500" />
                )}
                <span>KYC: {state.kycStatus}</span>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenQuickDepositModal}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] text-[var(--sv-accent-ink)] text-xs font-bold transition-all cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>Deposit Funds</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('withdrawals')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] transition-colors cursor-pointer"
            >
              <HandCoins className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Withdraw</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('staking')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] transition-colors cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              <span>Stake</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--sv-accent-text)]" />
              <span>Tax Report</span>
            </button>
          </div>
        </div>
      </section>

      {/* Portfolio Snapshot Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className="relative overflow-hidden text-left bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 transition-all duration-200 hover:-translate-y-0.5 hover:scale-[1.015] hover:border-[var(--sv-accent-border)] hover:shadow-[0_10px_28px_-10px_rgba(245,196,81,0.22)] motion-reduce:hover:transform-none cursor-pointer group"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold tracking-wider text-[var(--sv-text-muted)] uppercase">
              Total Portfolio
            </span>
            <Wallet className="w-4 h-4 text-[var(--sv-accent-text)]" />
          </div>
          <div className="text-2xl font-bold font-mono-tabular mt-2 leading-none">
            <AnimatedMoney usdAmount={totalPortfolioUsd} />
          </div>
          <p className="text-[11px] text-[var(--sv-text-subtle)] mt-2">
            Wallets + active staked principal
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('withdrawals')}
          className="relative overflow-hidden text-left bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 transition-all duration-200 hover:-translate-y-0.5 hover:scale-[1.015] hover:border-emerald-500/45 hover:shadow-[0_10px_28px_-10px_rgba(16,185,129,0.24)] motion-reduce:hover:transform-none cursor-pointer group"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold tracking-wider text-[var(--sv-text-muted)] uppercase">
              Withdrawable Balance
            </span>
            <HandCoins className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-2xl font-bold font-mono-tabular mt-2 leading-none">
            <AnimatedMoney usdAmount={state.incomeWallet} />
          </div>
          <p className="text-[11px] text-[var(--sv-text-subtle)] mt-2">
            {pendingWithdrawals.length > 0
              ? `${pendingWithdrawals.length} withdrawal(s) processing`
              : 'Ready for instant payout request'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('staking')}
          className="relative overflow-hidden text-left bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 transition-all duration-200 hover:-translate-y-0.5 hover:scale-[1.015] hover:border-blue-500/45 hover:shadow-[0_10px_28px_-10px_rgba(59,130,246,0.24)] motion-reduce:hover:transform-none cursor-pointer group"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold tracking-wider text-[var(--sv-text-muted)] uppercase">
              Active Staked Capital
            </span>
            <TrendingUp className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="text-2xl font-bold font-mono-tabular mt-2 leading-none">
            <AnimatedMoney usdAmount={state.totalStaked} />
          </div>
          <p className="text-[11px] text-[var(--sv-text-subtle)] mt-2 truncate">
            {runningStakes.length} running vault(s)
            {currentVip && nextVip
              ? ` · Next: ${nextVip.label} (${formatWholeMoney(nextVip.minVolume)})`
              : ''}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('staking')}
          className="relative overflow-hidden text-left bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 transition-all duration-200 hover:-translate-y-0.5 hover:scale-[1.015] hover:border-[var(--sv-accent-border)] hover:shadow-[0_10px_28px_-10px_rgba(245,196,81,0.22)] motion-reduce:hover:transform-none cursor-pointer group"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold tracking-wider text-[var(--sv-text-muted)] uppercase">
              Total Earnings &amp; SLV
            </span>
            <Gem className="w-4 h-4 text-[var(--sv-accent-text)]" />
          </div>
          <div className="text-2xl font-bold font-mono-tabular mt-2 leading-none">
            <AnimatedMoney usdAmount={state.totalEarning} />
          </div>
          <p className="text-[11px] font-mono-tabular text-[var(--sv-text-subtle)] mt-2">
            <AnimatedSlv
              amount={state.slvBalance}
              flashColors={false}
              baseColorClass="text-[var(--sv-accent-text)]"
            />
          </p>
        </button>
      </section>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Action Center + Tabbed Self-Service Records */}
        <div className="xl:col-span-8 space-y-5 min-w-0">
          {/* Account Readiness Checklist */}
          <section className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-[var(--sv-text-primary)]">
                  Account Setup &amp; Compliance Checklist
                </h3>
                <p className="text-xs text-[var(--sv-text-muted)] mt-0.5">
                  Complete these steps to unlock full deposits, staking yields, and withdrawals.
                </p>
              </div>
              <div className="text-right">
                <div className="text-xs font-mono-tabular font-bold text-[var(--sv-accent-text)]">
                  {completedSteps}/{checklist.length} Complete
                </div>
                <div className="w-28 h-1.5 rounded-full bg-[var(--sv-input)] overflow-hidden mt-1">
                  <div
                    className="h-full rounded-full bg-[var(--sv-accent)] transition-all duration-500"
                    style={{ width: `${completionPct}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {checklist.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.id}
                    className="p-4 rounded-xl bg-[var(--sv-input)] border border-[var(--sv-border)] flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${
                            item.done
                              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                              : 'bg-[var(--sv-surface)] border-[var(--sv-border)] text-[var(--sv-text-muted)]'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--sv-text-primary)]">
                            {item.title}
                          </div>
                          <p className="text-[11px] text-[var(--sv-text-muted)] mt-0.5 leading-relaxed">
                            {item.desc}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border whitespace-nowrap shrink-0 ${
                          item.done
                            ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-400'
                            : 'bg-amber-500/10 border-amber-500/25 text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        {item.statusLabel}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={item.onClick}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--sv-accent-text)] hover:opacity-80 w-fit cursor-pointer"
                    >
                      <span>{item.done ? 'View Details' : item.actionLabel}</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Self-Service Records Hub */}
          <section className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl overflow-hidden">
            <div className="px-5 pt-4 pb-3 border-b border-[var(--sv-border-subtle)] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)]">
                {[
                  { id: 'vaults' as PortalTab, label: `Vaults (${runningStakes.length})` },
                  { id: 'withdrawals' as PortalTab, label: `Withdrawals (${state.withdrawals.length})` },
                  { id: 'tickets' as PortalTab, label: `Support (${openTickets.length} open)` },
                  { id: 'statements' as PortalTab, label: 'Statements' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      activeTab === tab.id
                        ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)] font-bold'
                        : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() =>
                  onNavigate(
                    activeTab === 'vaults'
                      ? 'staking'
                      : activeTab === 'withdrawals'
                      ? 'withdrawals'
                      : activeTab === 'tickets'
                      ? 'support-tickets'
                      : 'transactions'
                  )
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--sv-accent-text)] hover:opacity-80 cursor-pointer"
              >
                <span>Open Full View</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="p-5">
              {activeTab === 'vaults' && (
                state.activeStakes.length === 0 ? (
                  <div className="py-10 text-center space-y-2">
                    <p className="text-xs text-[var(--sv-text-muted)]">
                      You have no staking vaults open yet.
                    </p>
                    <button
                      type="button"
                      onClick={() => onNavigate('staking')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--sv-accent)] text-[var(--sv-accent-ink)] text-xs font-bold cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>Explore Staking Plans</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {state.activeStakes.slice(0, 5).map((stake) => (
                      <div
                        key={stake.id}
                        className="p-3.5 rounded-xl bg-[var(--sv-input)] border border-[var(--sv-border)] flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[var(--sv-text-primary)]">
                            {stake.planName}
                          </div>
                          <div className="text-[11px] text-[var(--sv-text-muted)] font-mono-tabular mt-0.5">
                            {stake.dailyRate.toFixed(2)}%/day · Started {stake.startDate}
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="text-right font-mono-tabular">
                            <div className="text-xs font-bold text-[var(--sv-text-primary)]">
                              {stake.planName.toUpperCase().includes('SLV')
                                ? `${stake.principal.toFixed(4)} SLV`
                                : formatMoney(stake.principal)}
                            </div>
                            <div className="text-[11px] text-emerald-700 dark:text-emerald-400">
                              +{stake.planName.toUpperCase().includes('SLV')
                                ? `${stake.accruedProfit.toFixed(4)} SLV`
                                : formatMoney(stake.accruedProfit)}
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${statusPillClass(
                              stake.status
                            )}`}
                          >
                            {stake.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              )}

              {activeTab === 'withdrawals' && (
                state.withdrawals.length === 0 ? (
                  <div className="py-10 text-center space-y-2">
                    <p className="text-xs text-[var(--sv-text-muted)]">
                      No withdrawal requests submitted yet.
                    </p>
                    <button
                      type="button"
                      onClick={() => onNavigate('withdrawals')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--sv-surface-elevated)] border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] cursor-pointer"
                    >
                      <HandCoins className="w-3.5 h-3.5" />
                      <span>Request Withdrawal</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {state.withdrawals.slice(0, 5).map((wd) => (
                      <div
                        key={wd.id}
                        className="p-3.5 rounded-xl bg-[var(--sv-input)] border border-[var(--sv-border)] space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="text-xs font-mono-tabular font-bold text-[var(--sv-text-primary)]">
                              {formatMoney(wd.amount)}
                            </span>
                            <span className="text-[11px] text-[var(--sv-text-muted)] ml-2">
                              {wd.network} · {wd.date}
                            </span>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${statusPillClass(
                              wd.status
                            )}`}
                          >
                            {wd.status}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono-tabular text-[var(--sv-text-subtle)] truncate">
                          To: {wd.address}
                        </div>
                        {wd.reviewerNote && (
                          <div className="text-[11px] text-[var(--sv-accent-text)]">
                            Note: {wd.reviewerNote}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )
              )}

              {activeTab === 'tickets' && (
                state.supportTickets.length === 0 ? (
                  <div className="py-10 text-center space-y-2">
                    <p className="text-xs text-[var(--sv-text-muted)]">
                      No support requests opened yet. Need help with your account?
                    </p>
                    <button
                      type="button"
                      onClick={() => onNavigate('support-tickets')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--sv-accent)] text-[var(--sv-accent-ink)] text-xs font-bold cursor-pointer"
                    >
                      <Headphones className="w-3.5 h-3.5" />
                      <span>Open Support Ticket</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {state.supportTickets.slice(0, 5).map((tk) => (
                      <div
                        key={tk.id}
                        className="p-3.5 rounded-xl bg-[var(--sv-input)] border border-[var(--sv-border)] space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[var(--sv-text-primary)] truncate">
                              {tk.subject}
                            </div>
                            <div className="text-[11px] text-[var(--sv-text-muted)]">
                              {tk.category} · {tk.priority} · {tk.createdAt}
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border shrink-0 ${statusPillClass(
                              tk.status
                            )}`}
                          >
                            {tk.status}
                          </span>
                        </div>
                        {tk.reply && (
                          <div className="p-2.5 rounded-lg bg-[var(--sv-surface)] border border-[var(--sv-border-subtle)] text-[11px] text-[var(--sv-text-secondary)]">
                            <strong className="text-[var(--sv-accent-text)]">Support Reply:</strong>{' '}
                            {tk.reply}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )
              )}

              {activeTab === 'statements' && (
                state.transactions.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[var(--sv-text-muted)]">
                    No transactions recorded yet.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {state.transactions.slice(0, 6).map((tx) => (
                      <div
                        key={tx.id}
                        className="p-3 rounded-xl bg-[var(--sv-input)] border border-[var(--sv-border)] flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="min-w-0 flex items-center gap-2.5">
                          <ReceiptText className="w-4 h-4 text-[var(--sv-text-muted)] shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[var(--sv-text-primary)] truncate">
                              {tx.description}
                            </div>
                            <div className="text-[11px] text-[var(--sv-text-muted)]">
                              {tx.type} · {tx.date}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className="text-xs font-mono-tabular font-bold text-[var(--sv-text-primary)]">
                            {tx.currency === 'SLV'
                              ? `${tx.amount.toFixed(4)} SLV`
                              : formatMoney(tx.amount)}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${statusPillClass(
                              tx.status
                            )}`}
                          >
                            {tx.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              )}
            </div>
          </section>
        </div>

        {/* Right Sidebar Rail: Help, Wallets, Tax & Referrals */}
        <aside className="xl:col-span-4 space-y-4">
          {/* Customer Support Card */}
          <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Headphones className="w-4 h-4 text-[var(--sv-accent-text)]" />
              <h3 className="text-sm font-semibold text-[var(--sv-text-primary)]">
                Help &amp; Concierge Desk
              </h3>
            </div>
            <p className="text-xs text-[var(--sv-text-muted)] leading-relaxed">
              {openTickets.length > 0
                ? `You have ${openTickets.length} active support ticket(s). Our compliance team responds directly inside your ticket thread.`
                : 'Need assistance with a deposit, withdrawal, KYC review, or staking vault? Reach us anytime.'}
            </p>
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => onNavigate('support-tickets')}
                className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] text-[var(--sv-accent-ink)] text-xs font-bold cursor-pointer"
              >
                <Headphones className="w-3.5 h-3.5" />
                <span>Create / View Support Tickets</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('ai-advisor')}
                className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] cursor-pointer"
              >
                <MessageSquareText className="w-3.5 h-3.5 text-[var(--sv-accent-text)]" />
                <span>Ask Gemini Advisor</span>
              </button>
            </div>
          </div>

          {/* Saved Payout Wallets */}
          <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-[var(--sv-accent-text)]" />
                <h3 className="text-sm font-semibold text-[var(--sv-text-primary)]">
                  Saved Payout Wallets
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('wallet-address')}
                className="text-[11px] font-semibold text-[var(--sv-accent-text)] hover:opacity-80 cursor-pointer"
              >
                Manage
              </button>
            </div>

            {state.walletAddresses.length === 0 ? (
              <p className="text-xs text-[var(--sv-text-muted)]">
                No payout wallet saved yet. Add one to speed up withdrawals.
              </p>
            ) : (
              <div className="space-y-2">
                {state.walletAddresses.slice(0, 3).map((w) => (
                  <div
                    key={w.id}
                    className="p-2.5 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--sv-text-primary)] truncate">
                        {w.label}
                        {w.isDefault ? ' · Default' : ''}
                      </div>
                      <div className="text-[10px] font-mono-tabular text-[var(--sv-text-muted)] truncate">
                        {w.network} · {w.address}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onCopyText(w.address, `${w.label} address`)}
                      className="p-1.5 rounded-md hover:bg-[var(--sv-surface-elevated)] text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)] cursor-pointer shrink-0"
                      aria-label={`Copy ${w.label} address`}
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Referral Share Snapshot */}
          <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Share2 className="w-4 h-4 text-[var(--sv-accent-text)]" />
                <h3 className="text-sm font-semibold text-[var(--sv-text-primary)]">
                  Invite &amp; Earn
                </h3>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-mono-tabular text-[var(--sv-text-muted)]">
                <Users className="w-3 h-3" />
                {state.referrals.length}
              </span>
            </div>
            <div className="bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg px-3 py-2 text-[11px] font-mono-tabular text-[var(--sv-text-secondary)] truncate">
              {referralUrl}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyReferral}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] cursor-pointer"
              >
                {copiedLink ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('direct-referrals')}
                className="px-3 py-2 rounded-lg bg-[var(--sv-accent-soft)] border border-[var(--sv-accent-border)] text-xs font-semibold text-[var(--sv-accent-text)] cursor-pointer"
              >
                View Team
              </button>
            </div>
          </div>

          {/* Statements & Compliance Exports */}
          <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-2.5">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-[var(--sv-accent-text)]" />
              <h3 className="text-sm font-semibold text-[var(--sv-text-primary)]">
                Statements &amp; Tax Reports
              </h3>
            </div>
            <p className="text-xs text-[var(--sv-text-muted)]">
              Download CSV or PDF compliance summaries covering capital gains, staking yield, and referral commissions.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] cursor-pointer"
            >
              <span>Open Tax &amp; Ledger Exports</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </aside>
      </div>
        </div>
      )}
    </div>
  );
};
