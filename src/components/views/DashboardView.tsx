import React, { useEffect, useState } from 'react';
import {
  Zap,
  Wallet,
  TrendingUp,
  Coins,
  Layers,
  Gem,
  Share2,
  Copy,
  Check,
  HandCoins,
  Headphones,
  XCircle,
  CheckCircle2,
  Receipt,
  FileCheck2,
  Clock,
  QrCode,
} from 'lucide-react';
import { MemberState, NavSectionId } from '../../types/dashboard';
import { useCurrency } from '../../currency/CurrencyContext';
import { PortfolioGrowthChart } from '../PortfolioGrowthChart';
import { LiveStockStrip } from '../LiveStockMarketPanel';
import { VipMilestoneBadge } from '../VipMilestoneBadge';
import { AnimatedMoney, AnimatedSlv } from '../AnimatedNumber';
import { getNextVipMilestone, getVipMilestone } from '../../utils/vipMilestones';

interface DashboardViewProps {
  state: MemberState;
  onNavigate: (section: NavSectionId) => void;
  onOpenActivateModal: () => void;
  onOpenQuickDepositModal: () => void;
  onCopyText: (text: string, label: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  state,
  onNavigate,
  onOpenActivateModal,
  onOpenQuickDepositModal,
  onCopyText,
}) => {
  const { formatMoney: formatUsd, formatWholeMoney } = useCurrency();
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const referralUrl = `https://solisvault.site/register?ref=${state.profile.memberId}`;
  const isInactive = state.accountStatus === 'Inactive';
  const currentVip = getVipMilestone(state.totalStaked);
  const nextVip = getNextVipMilestone(state.totalStaked);

  const tierStart = currentVip ? currentVip.minVolume : 0;
  const tierTarget = nextVip ? nextVip.minVolume : currentVip?.minVolume ?? 500;
  const tierSpan = Math.max(1, tierTarget - tierStart);
  const vipProgressPct = nextVip
    ? Math.max(0, Math.min(100, ((state.totalStaked - tierStart) / tierSpan) * 100))
    : 100;
  const vipRemainingUsd = nextVip ? Math.max(0, nextVip.minVolume - state.totalStaked) : 0;
  const [animatedVipPct, setAnimatedVipPct] = useState(0);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      setAnimatedVipPct(vipProgressPct);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [vipProgressPct]);

  const vipBarGradient = !currentVip
    ? 'from-amber-600 via-amber-500 to-amber-300'
    : currentVip.id === 'bronze'
    ? 'from-slate-500 via-slate-400 to-slate-200'
    : currentVip.id === 'silver'
    ? 'from-amber-500 via-yellow-400 to-yellow-200'
    : currentVip.id === 'gold'
    ? 'from-sky-500 via-sky-400 to-cyan-200'
    : 'from-sky-400 via-cyan-300 to-emerald-300';

  const handleCopyUrl = () => {
    onCopyText(referralUrl, 'Referral link');
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleCopyCode = () => {
    onCopyText(state.profile.memberId, 'Member code');
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const kpiCards = [
    {
      label: 'INCOME WALLET',
      value: <AnimatedMoney usdAmount={state.incomeWallet} />,
      subtitle: 'Available to withdraw',
      icon: Wallet,
      iconClasses:
        'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/25 group-hover:shadow-[0_0_16px_rgba(16,185,129,0.28)]',
      hoverClasses:
        'hover:border-emerald-500/45 hover:shadow-[0_10px_28px_-10px_rgba(16,185,129,0.28),0_0_0_1px_rgba(16,185,129,0.12)]',
      glowBg: 'bg-emerald-500/10',
      target: 'withdrawals' as NavSectionId,
    },
    {
      label: 'ACTIVATION WALLET',
      value: <AnimatedMoney usdAmount={state.activationWallet} />,
      subtitle: 'Deposits & staking only',
      icon: Zap,
      iconClasses:
        'bg-sky-500/15 text-sky-700 dark:text-sky-400 border-sky-500/25 group-hover:shadow-[0_0_16px_rgba(14,165,233,0.28)]',
      hoverClasses:
        'hover:border-sky-500/45 hover:shadow-[0_10px_28px_-10px_rgba(14,165,233,0.28),0_0_0_1px_rgba(14,165,233,0.12)]',
      glowBg: 'bg-sky-500/10',
      target: 'deposit' as NavSectionId,
    },
    {
      label: 'TOTAL EARNING',
      value: <AnimatedMoney usdAmount={state.totalEarning} />,
      subtitle: 'Total earnings to date',
      icon: TrendingUp,
      iconClasses:
        'bg-[var(--sv-accent-soft)] text-[var(--sv-accent-text)] border-[var(--sv-accent-border)] group-hover:shadow-[0_0_16px_var(--sv-accent-soft)]',
      hoverClasses:
        'hover:border-[var(--sv-accent-border)] hover:shadow-[0_10px_28px_-10px_rgba(245,196,81,0.28),0_0_0_1px_var(--sv-accent-soft)]',
      glowBg: 'bg-[var(--sv-accent-soft)]',
      target: 'transactions' as NavSectionId,
    },
    {
      label: 'TOTAL STAKED',
      value: <AnimatedMoney usdAmount={state.totalStaked} />,
      subtitle: currentVip
        ? nextVip
          ? `${currentVip.label} VIP · Next: ${nextVip.label} (${formatWholeMoney(nextVip.minVolume)})`
          : `${currentVip.label} VIP · Top Tier Unlocked`
        : `Bronze VIP unlocks at ${formatWholeMoney(500)} staked`,
      icon: Coins,
      iconClasses:
        'bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/25 group-hover:shadow-[0_0_16px_rgba(59,130,246,0.28)]',
      hoverClasses:
        'hover:border-blue-500/45 hover:shadow-[0_10px_28px_-10px_rgba(59,130,246,0.28),0_0_0_1px_rgba(59,130,246,0.12)]',
      glowBg: 'bg-blue-500/10',
      target: 'staking' as NavSectionId,
    },
    {
      label: 'LEVEL EARNING',
      value: <AnimatedMoney usdAmount={state.levelEarning} />,
      subtitle: 'Network level earnings',
      icon: Layers,
      iconClasses:
        'bg-purple-500/15 text-purple-700 dark:text-purple-400 border-purple-500/25 group-hover:shadow-[0_0_16px_rgba(168,85,247,0.28)]',
      hoverClasses:
        'hover:border-purple-500/45 hover:shadow-[0_10px_28px_-10px_rgba(168,85,247,0.28),0_0_0_1px_rgba(168,85,247,0.12)]',
      glowBg: 'bg-purple-500/10',
      target: 'level-earnings' as NavSectionId,
    },
    {
      label: 'AVAILABLE SLV BALANCE',
      value: <AnimatedSlv amount={state.slvBalance} />,
      subtitle: '0.02% auto-credit on staking',
      icon: Gem,
      iconClasses:
        'bg-[var(--sv-accent-soft)] text-[var(--sv-accent-text)] border-[var(--sv-accent-border)] group-hover:shadow-[0_0_16px_var(--sv-accent-soft)]',
      hoverClasses:
        'hover:border-[var(--sv-accent-border)] hover:shadow-[0_10px_28px_-10px_rgba(245,196,81,0.28),0_0_0_1px_var(--sv-accent-soft)]',
      glowBg: 'bg-[var(--sv-accent-soft)]',
      target: 'staking' as NavSectionId,
    },
  ];

  const recentPayouts = state.payouts.slice(0, 5);
  const recentWithdrawals = state.withdrawals.slice(0, 5);

  return (
    <div className="space-y-4">
      {/* Member ID & Account Status Bar */}
      <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 text-xs sm:text-[13px]">
          <div className="flex items-center gap-2">
            <span className="font-bold text-[var(--sv-text-primary)] tracking-tight">
              {state.profile.fullName}
            </span>
            <VipMilestoneBadge totalStaked={state.totalStaked} size="xs" showNextHint />
          </div>

          <span className="text-[var(--sv-border-strong)] hidden sm:inline" aria-hidden="true">
            |
          </span>

          <div className="flex items-center gap-1.5">
            <span className="text-[var(--sv-text-muted)]">Member ID:</span>
            <span className="font-mono-tabular font-bold text-[var(--sv-accent-text)]">
              {state.profile.memberId}
            </span>
          </div>

          <span className="text-[var(--sv-border-strong)] hidden sm:inline" aria-hidden="true">
            |
          </span>

          <div className="flex items-center gap-2">
            <span className="text-[var(--sv-text-muted)]">Account Status:</span>
            {isInactive ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-400">
                <XCircle className="w-3 h-3" />
                Inactive
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-3 h-3" />
                Active
              </span>
            )}
          </div>

          <span className="text-[var(--sv-border-strong)] hidden sm:inline" aria-hidden="true">
            |
          </span>

          <button
            type="button"
            onClick={() => onNavigate('kyc')}
            className="flex items-center gap-2 cursor-pointer hover:opacity-85 transition-opacity"
          >
            <span className="text-[var(--sv-text-muted)]">KYC:</span>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                state.kycStatus === 'Approved'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                  : state.kycStatus === 'Pending'
                  ? 'bg-sky-500/10 border-sky-500/30 text-sky-700 dark:text-sky-300'
                  : state.kycStatus === 'Rejected'
                  ? 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-400'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300'
              }`}
            >
              {state.kycStatus === 'Approved' ? (
                <CheckCircle2 className="w-3 h-3" />
              ) : state.kycStatus === 'Pending' ? (
                <Clock className="w-3 h-3" />
              ) : (
                <FileCheck2 className="w-3 h-3" />
              )}
              <span>{state.kycStatus}</span>
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenQuickDepositModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-700 dark:text-sky-300 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>Quick Deposit</span>
          </button>

          {isInactive ? (
            <button
              type="button"
              onClick={onOpenActivateModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] active:scale-[0.99] text-[var(--sv-accent-ink)] text-xs font-bold transition-all whitespace-nowrap cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5 fill-current" />
              <span>Activate ID</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('staking')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-600/30 text-emerald-800 dark:text-emerald-300 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Start Staking</span>
            </button>
          )}
        </div>
      </div>

      {/* Live Stock Market API Strip */}
      <LiveStockStrip onOpenFullMarket={() => onNavigate('live-markets')} />

      {/* 6 KPI Stat Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          const isVipCard = card.label === 'TOTAL STAKED';
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => onNavigate(card.target)}
              className={`relative overflow-hidden text-left bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 flex flex-col justify-center gap-3 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:scale-[1.018] active:scale-[0.995] motion-reduce:hover:transform-none focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-[var(--sv-accent)] group cursor-pointer ${card.hoverClasses}`}
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute -right-8 -top-8 w-28 h-28 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-300 ${card.glowBg}`}
              />
              <div className="relative z-10 w-full flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold tracking-[0.06em] text-[var(--sv-text-muted)] uppercase">
                    {card.label}
                  </div>
                  <div className="text-[26px] font-bold text-[var(--sv-text-primary)] font-mono-tabular mt-1.5 leading-none tracking-tight">
                    {card.value}
                  </div>
                  <div className="text-xs text-[var(--sv-text-subtle)] mt-2 truncate">
                    {card.subtitle}
                  </div>
                </div>
                <div
                  className={`relative z-10 w-11 h-11 rounded-lg border flex items-center justify-center shrink-0 transition-all duration-200 ease-out group-hover:scale-110 motion-reduce:group-hover:scale-100 ${card.iconClasses}`}
                >
                  <Icon className="w-5 h-5" />
                </div>
              </div>

              {isVipCard && (
                <div className="relative z-10 w-full pt-2.5 border-t border-[var(--sv-border-subtle)] space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular">
                    <span className="font-semibold text-[var(--sv-text-secondary)]">
                      {Math.round(vipProgressPct)}%{' '}
                      <span className="font-sans font-normal text-[var(--sv-text-muted)]">
                        {nextVip ? `to ${nextVip.label} VIP` : '· Max VIP Rank'}
                      </span>
                    </span>
                    <span className="text-[var(--sv-text-subtle)] whitespace-nowrap">
                      {nextVip
                        ? `${formatWholeMoney(vipRemainingUsd)} left`
                        : 'Unlocked'}
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-valuenow={Math.round(vipProgressPct)}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={
                      nextVip
                        ? `Progress toward ${nextVip.label} VIP tier`
                        : 'Maximum Diamond VIP tier unlocked'
                    }
                    className="relative h-2 w-full rounded-full bg-[var(--sv-input)] border border-[var(--sv-border-subtle)] overflow-hidden"
                  >
                    <div
                      className={`relative h-full rounded-full bg-gradient-to-r ${vipBarGradient} transition-[width] duration-700 ease-out motion-reduce:transition-none overflow-hidden`}
                      style={{ width: `${animatedVipPct}%` }}
                    >
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/40 to-transparent sv-progress-shimmer"
                      />
                    </div>
                  </div>
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Personal Referral Link Card */}
      <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Share2 className="w-4 h-4 text-[var(--sv-accent-text)]" />
            <h2 className="text-sm font-semibold text-[var(--sv-text-primary)]">
              Your Personal Referral Link
            </h2>
          </div>

          <button
            type="button"
            onClick={handleCopyCode}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[var(--sv-accent-soft)] border border-[var(--sv-accent-border)] text-[var(--sv-accent-text)] text-xs font-mono-tabular font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Code: {state.profile.memberId}</span>
            {copiedCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
          </button>
        </div>

        <div className="mt-4 flex flex-col xl:flex-row items-stretch xl:items-center gap-2.5">
          <div className="flex-1 bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg px-4 py-2.5 text-[13px] text-[var(--sv-text-secondary)] font-mono-tabular truncate select-all">
            {referralUrl}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyUrl}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] text-[var(--sv-accent-ink)] text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'Copied!' : 'Copy Link'}</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('withdrawals')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-[var(--sv-text-primary)] text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
            >
              <HandCoins className="w-3.5 h-3.5 text-[var(--sv-text-muted)]" />
              <span>Request Withdrawal</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('support-tickets')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-[var(--sv-text-primary)] text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
            >
              <Headphones className="w-3.5 h-3.5 text-[var(--sv-text-muted)]" />
              <span>Get Support</span>
            </button>
          </div>
        </div>
      </div>

      {/* Portfolio & Staking Growth Chart */}
      <PortfolioGrowthChart state={state} />

      {/* Bottom Recent Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Recent Payouts (7 cols) */}
        <div className="lg:col-span-7 bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Receipt className="w-4 h-4 text-[var(--sv-accent-text)]" />
              <h2 className="text-sm font-semibold text-[var(--sv-text-primary)]">
                Recent Payouts
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="px-3 py-1 rounded-md bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-xs font-medium text-[var(--sv-text-secondary)] transition-colors whitespace-nowrap cursor-pointer"
            >
              View All
            </button>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-y border-[var(--sv-border-subtle)] bg-[var(--sv-table-head)]">
                  <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
                    TYPE
                  </th>
                  <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
                    AMOUNT
                  </th>
                  <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
                    STATUS
                  </th>
                  <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase text-right">
                    DATE
                  </th>
                </tr>
              </thead>
              <tbody>
                {recentPayouts.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-5 py-10 text-center text-xs text-[var(--sv-text-muted)]"
                    >
                      No payouts received yet.
                    </td>
                  </tr>
                ) : (
                  recentPayouts.map((payout) => (
                    <tr
                      key={payout.id}
                      className="border-b border-[var(--sv-border-subtle)] last:border-b-0 hover:bg-[var(--sv-surface-elevated)]"
                    >
                      <td className="px-5 py-3 text-xs font-medium text-[var(--sv-text-primary)] whitespace-nowrap">
                        {payout.type}
                      </td>
                      <td className="px-5 py-3 text-xs font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                        +{formatUsd(payout.amount)}
                      </td>
                      <td className="px-5 py-3 text-xs whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25">
                          {payout.status}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-xs font-mono-tabular text-[var(--sv-text-muted)] text-right whitespace-nowrap">
                        {payout.date}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent Withdrawals (5 cols) */}
        <div className="lg:col-span-5 bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <HandCoins className="w-4 h-4 text-[var(--sv-accent-text)]" />
              <h2 className="text-sm font-semibold text-[var(--sv-text-primary)]">
                Recent Withdrawals
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('withdrawals')}
              className="px-3 py-1 rounded-md bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-xs font-medium text-[var(--sv-text-secondary)] transition-colors whitespace-nowrap cursor-pointer"
            >
              View All
            </button>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-y border-[var(--sv-border-subtle)] bg-[var(--sv-table-head)]">
                  <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
                    AMOUNT
                  </th>
                  <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
                    STATUS
                  </th>
                  <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase text-right">
                    DATE
                  </th>
                </tr>
              </thead>
              <tbody>
                {recentWithdrawals.length === 0 ? (
                  <tr>
                    <td
                      colSpan={3}
                      className="px-5 py-10 text-center text-xs text-[var(--sv-text-muted)]"
                    >
                      No withdrawal requests yet.
                    </td>
                  </tr>
                ) : (
                  recentWithdrawals.map((wd) => (
                    <tr
                      key={wd.id}
                      className="border-b border-[var(--sv-border-subtle)] last:border-b-0 hover:bg-[var(--sv-surface-elevated)]"
                    >
                      <td className="px-5 py-3 text-xs font-mono-tabular font-semibold text-[var(--sv-text-primary)] whitespace-nowrap">
                        {formatUsd(wd.amount)}
                      </td>
                      <td className="px-5 py-3 text-xs whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                            wd.status === 'Completed'
                              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25'
                              : 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25'
                          }`}
                        >
                          {wd.status}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-xs font-mono-tabular text-[var(--sv-text-muted)] text-right whitespace-nowrap">
                        {wd.date}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
