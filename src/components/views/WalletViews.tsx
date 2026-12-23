import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
  Layers,
  ArrowDownCircle,
  HandCoins,
  ArrowLeftRight,
  ReceiptText,
  Copy,
  Check,
  Search,
  Download,
  Zap,
  AlertCircle,
  Sparkles,
  Clock,
  Play,
  Square,
  RefreshCw,
  Gem,
  ShieldCheck,
  KeyRound,
  LogOut,
  Scale,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react';
import {
  ActiveStake,
  BulkYieldRunSummary,
  MemberState,
  NavSectionId,
  SlvStakingPlan,
  StakingPlan,
  TransactionType,
  WithdrawalVerificationInput,
} from '../../types/dashboard';
import {
  DEPOSIT_NETWORKS,
  SLV_STAKING_PLANS,
  STAKING_PLANS,
  isSlvStakePlan,
} from '../../data/initialState';
import { DepositQrCard } from '../DepositQrCard';
import { SlvStakingBreakdownChart } from '../SlvStakingBreakdownChart';
import { TaxExportPanel } from '../TaxExportPanel';
import { VipMilestoneBadge } from '../VipMilestoneBadge';
import { useCurrency } from '../../currency/CurrencyContext';
import {
  BASE_SLV_USD_RATE,
  getEffectiveVipPerks,
  getNextVipMilestone,
  VIP_MILESTONES,
} from '../../utils/vipMilestones';

/* -------------------------------------------------------------------------- */
/*                                STAKING VIEW                                */
/* -------------------------------------------------------------------------- */
interface StakingViewProps {
  state: MemberState;
  isAdmin: boolean;
  onStake: (plan: StakingPlan, amount: number) => void;
  onStakeSlv: (plan: SlvStakingPlan, slvAmount: number) => void;
  onCloseStake: (stake: ActiveStake) => Promise<void>;
  onSimulateDailyYield: () => void;
  onRunBulkYieldSimulation: () => Promise<BulkYieldRunSummary | null>;
  onNavigate: (section: NavSectionId) => void;
}

export const StakingView: React.FC<StakingViewProps> = ({
  state,
  isAdmin,
  onStake,
  onStakeSlv,
  onCloseStake,
  onSimulateDailyYield,
  onRunBulkYieldSimulation,
  onNavigate,
}) => {
  const { formatMoney: formatUsd, formatWholeMoney, currency } = useCurrency();
  const [vaultMode, setVaultMode] = useState<'usd' | 'slv'>('usd');
  const [selectedPlanId, setSelectedPlanId] = useState<string>(STAKING_PLANS[0].id);
  const [stakeAmount, setStakeAmount] = useState<string>('100');
  const [selectedSlvPlanId, setSelectedSlvPlanId] = useState<string>(SLV_STAKING_PLANS[0].id);
  const [slvStakeAmount, setSlvStakeAmount] = useState<string>(
    String(SLV_STAKING_PLANS[0].minSlv)
  );
  const [confirmCloseId, setConfirmCloseId] = useState<string | null>(null);
  const [closingStakeId, setClosingStakeId] = useState<string | null>(null);
  const [bulkRunning, setBulkRunning] = useState(false);
  const [scheduleEnabled, setScheduleEnabled] = useState(false);
  const [scheduleIntervalSec, setScheduleIntervalSec] = useState<number>(30);
  const [secondsLeft, setSecondsLeft] = useState<number>(30);
  const [lastBulkRun, setLastBulkRun] = useState<BulkYieldRunSummary | null>(null);
  const [bulkRunError, setBulkRunError] = useState<string | null>(null);
  const bulkFnRef = useRef(onRunBulkYieldSimulation);
  bulkFnRef.current = onRunBulkYieldSimulation;
  const bulkBusyRef = useRef(false);
  const vaultSectionRef = useRef<HTMLDivElement | null>(null);

  const executeBulkSimulation = useCallback(async () => {
    if (bulkBusyRef.current) return;
    bulkBusyRef.current = true;
    setBulkRunning(true);
    setBulkRunError(null);
    try {
      const summary = await bulkFnRef.current();
      if (summary) setLastBulkRun(summary);
    } catch (err) {
      setBulkRunError(err instanceof Error ? err.message : 'Bulk yield accrual failed.');
      setScheduleEnabled(false);
    } finally {
      bulkBusyRef.current = false;
      setBulkRunning(false);
    }
  }, []);

  useEffect(() => {
    if (!scheduleEnabled) {
      setSecondsLeft(scheduleIntervalSec);
      return;
    }
    setSecondsLeft(scheduleIntervalSec);
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          void executeBulkSimulation();
          return scheduleIntervalSec;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [scheduleEnabled, scheduleIntervalSec, executeBulkSimulation]);

  const selectedPlan =
    STAKING_PLANS.find((p) => p.id === selectedPlanId) || STAKING_PLANS[0];
  const selectedSlvPlan =
    SLV_STAKING_PLANS.find((p) => p.id === selectedSlvPlanId) || SLV_STAKING_PLANS[0];
  const parsedAmount = parseFloat(stakeAmount) || 0;
  const parsedSlvAmount = parseFloat(slvStakeAmount) || 0;
  const vipPerks = getEffectiveVipPerks(state.totalStaked);
  const nextVip = getNextVipMilestone(state.totalStaked);
  const effectiveDailyRate = Number(
    (selectedPlan.dailyYieldPercent + vipPerks.dailyYieldBoostPercent).toFixed(2)
  );
  const effectiveSlvDailyRate = Number(
    (selectedSlvPlan.dailyYieldPercent + vipPerks.dailyYieldBoostPercent).toFixed(2)
  );
  const effectiveSlvApy = Number((effectiveSlvDailyRate * 365).toFixed(1));
  const slvAutoCredit = parsedAmount * (selectedPlan.slvAutoCreditPercent / 100);
  const dailyProfit = parsedAmount * (effectiveDailyRate / 100);
  const dailySlvReward = parsedSlvAmount * (effectiveSlvDailyRate / 100);
  const termSlvReward = dailySlvReward * selectedSlvPlan.durationDays;
  const stakedSlvTotal = useMemo(
    () =>
      state.activeStakes
        .filter((s) => s.status !== 'Completed' && isSlvStakePlan(s.planName))
        .reduce((sum, s) => sum + s.principal, 0),
    [state.activeStakes]
  );
  const kycApproved = state.kycStatus === 'Approved';
  const complianceReady = kycApproved && !state.isFrozen;
  const canStake =
    complianceReady &&
    parsedAmount >= selectedPlan.minAmount &&
    parsedAmount <= selectedPlan.maxAmount &&
    parsedAmount <= state.activationWallet;
  const canStakeSlv =
    complianceReady &&
    parsedSlvAmount >= selectedSlvPlan.minSlv &&
    parsedSlvAmount <= selectedSlvPlan.maxSlv &&
    parsedSlvAmount <= state.slvBalance;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (vaultMode === 'slv') {
      if (!canStakeSlv) return;
      onStakeSlv(selectedSlvPlan, parsedSlvAmount);
      return;
    }
    if (!canStake) return;
    onStake(selectedPlan, parsedAmount);
  };

  return (
    <div className="space-y-4">
      {!complianceReady && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">
                Staking Locked — KYC Status: {state.kycStatus}
              </div>
              <p className="mt-0.5 opacity-90">
                Staking positions require an Admin-approved KYC verification on your account.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('kyc')}
            className="px-3.5 py-2 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] text-[var(--sv-accent-ink)] text-xs font-bold whitespace-nowrap cursor-pointer"
          >
            Complete KYC Verification
          </button>
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:scale-[1.015] hover:border-sky-500/45 hover:shadow-[0_10px_28px_-10px_rgba(14,165,233,0.26),0_0_0_1px_rgba(14,165,233,0.12)] motion-reduce:hover:transform-none">
          <div className="text-[11px] font-semibold tracking-wider text-[var(--sv-text-muted)] uppercase">
            ACTIVATION WALLET AVAILABLE
          </div>
          <div className="text-2xl font-bold text-[var(--sv-text-primary)] font-mono-tabular mt-1.5">
            {formatUsd(state.activationWallet)}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('deposit')}
            className="mt-2 text-xs text-sky-700 dark:text-sky-400 hover:underline font-medium cursor-pointer"
          >
            + Deposit funds to stake
          </button>
        </div>

        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:scale-[1.015] hover:border-blue-500/45 hover:shadow-[0_10px_28px_-10px_rgba(59,130,246,0.26),0_0_0_1px_rgba(59,130,246,0.12)] motion-reduce:hover:transform-none">
          <div className="text-[11px] font-semibold tracking-wider text-[var(--sv-text-muted)] uppercase">
            TOTAL ACTIVE STAKED
          </div>
          <div className="text-2xl font-bold text-[var(--sv-text-primary)] font-mono-tabular mt-1.5">
            {formatUsd(state.totalStaked)}
          </div>
          <div className="mt-2 text-xs text-[var(--sv-text-subtle)]">
            {state.activeStakes.length} active staking contract(s)
          </div>
        </div>

        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:scale-[1.015] hover:border-[var(--sv-accent-border)] hover:shadow-[0_10px_28px_-10px_rgba(245,196,81,0.26),0_0_0_1px_var(--sv-accent-soft)] motion-reduce:hover:transform-none">
          <div className="text-[11px] font-semibold tracking-wider text-[var(--sv-text-muted)] uppercase">
            SLV AVAILABLE / STAKED
          </div>
          <div className="text-2xl font-bold text-[var(--sv-accent-text)] font-mono-tabular mt-1.5">
            {state.slvBalance.toFixed(4)} SLV
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 text-xs">
            <span className="text-[var(--sv-text-subtle)] font-mono-tabular">
              {stakedSlvTotal > 0
                ? `${stakedSlvTotal.toFixed(4)} SLV staked`
                : `Est. ${formatUsd(state.slvBalance * vipPerks.effectiveSlvRateUsd)} ${currency}`}
            </span>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setVaultMode('slv')}
                className="text-[var(--sv-accent-text)] hover:underline font-semibold cursor-pointer"
              >
                Stake SLV
              </button>
              <button
                type="button"
                onClick={() => onNavigate('transfer')}
                className="text-sky-700 dark:text-sky-400 hover:underline font-semibold cursor-pointer"
              >
                Swap SLV &rarr;
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Active VIP Tier Perks Strip */}
      <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <VipMilestoneBadge totalStaked={state.totalStaked} size="sm" />
          <div className="text-xs text-[var(--sv-text-primary)] font-semibold">
            {vipPerks.tierId === 'standard'
              ? 'Standard Tier — Unlock Bronze VIP at $500 staked'
              : `${vipPerks.tierLabel} VIP Perks Active`}
          </div>
          {nextVip && (
            <span className="text-[11px] font-mono-tabular text-[var(--sv-text-muted)]">
              ({formatWholeMoney(Math.max(0, nextVip.minVolume - state.totalStaked))} to {nextVip.label})
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-tabular">
          <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 font-semibold">
            Yield Boost: +{vipPerks.dailyYieldBoostPercent.toFixed(2)}%/day
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-sky-500/10 border border-sky-500/25 text-sky-700 dark:text-sky-300 font-semibold">
            Withdrawal Fee: {vipPerks.withdrawalFeePercent.toFixed(2)}%
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-[var(--sv-accent-soft)] border border-[var(--sv-accent-border)] text-[var(--sv-accent-text)] font-semibold">
            SLV Swap Rate: {formatUsd(vipPerks.effectiveSlvRateUsd)}/SLV
            {vipPerks.slvSwapBonusPercent > 0 ? ` (+${vipPerks.slvSwapBonusPercent}%)` : ''}
          </span>
        </div>
      </div>

      {/* Vault Tier Selector + Stake Form */}
      <div ref={vaultSectionRef} className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7 bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {vaultMode === 'slv' ? (
                <Gem className="w-4 h-4 text-[var(--sv-accent-text)]" />
              ) : (
                <Layers className="w-4 h-4 text-[var(--sv-accent-text)]" />
              )}
              <h2 className="text-sm font-semibold text-[var(--sv-text-primary)]">
                {vaultMode === 'slv' ? 'SLV Token Staking Vaults' : 'Select Staking Vault'}
              </h2>
            </div>

            <div className="inline-flex items-center p-1 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)]">
              <button
                type="button"
                onClick={() => setVaultMode('usd')}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  vaultMode === 'usd'
                    ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)]'
                    : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
                }`}
              >
                USD Vaults
              </button>
              <button
                type="button"
                onClick={() => setVaultMode('slv')}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  vaultMode === 'slv'
                    ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)]'
                    : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
                }`}
              >
                <Gem className="w-3 h-3" />
                <span>SLV Token Vault (APY)</span>
              </button>
            </div>
          </div>

          {vaultMode === 'usd' ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {STAKING_PLANS.map((plan) => {
                const active = plan.id === selectedPlan.id;
                const planEffectiveRate = Number(
                  (plan.dailyYieldPercent + vipPerks.dailyYieldBoostPercent).toFixed(2)
                );
                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => {
                      setSelectedPlanId(plan.id);
                      setStakeAmount(String(plan.minAmount));
                    }}
                    className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--sv-accent-soft)] border-[var(--sv-accent-border)]'
                        : 'bg-[var(--sv-input)] border-[var(--sv-border)] hover:border-[var(--sv-border-strong)]'
                    }`}
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--sv-accent-text)]">
                      {plan.tier}
                    </div>
                    <div className="text-sm font-bold text-[var(--sv-text-primary)] mt-1">
                      {plan.name}
                    </div>
                    <div className="text-xl font-bold font-mono-tabular text-emerald-700 dark:text-emerald-400 mt-3">
                      {planEffectiveRate.toFixed(2)}%
                      <span className="text-[11px] font-normal text-[var(--sv-text-muted)]">
                        {' '}
                        / day
                      </span>
                    </div>
                    {vipPerks.dailyYieldBoostPercent > 0 && (
                      <div className="text-[10px] font-mono-tabular text-emerald-700 dark:text-emerald-300 mt-0.5">
                        {plan.dailyYieldPercent.toFixed(2)}% base + {vipPerks.dailyYieldBoostPercent.toFixed(2)}% VIP
                      </div>
                    )}
                    <div className="mt-3 pt-3 border-t border-[var(--sv-border-subtle)] space-y-1 text-[11px] text-[var(--sv-text-muted)]">
                      <div>Term: Indefinite (Close Anytime)</div>
                      <div>
                        Range: {formatWholeMoney(plan.minAmount)} – {formatWholeMoney(plan.maxAmount)}
                      </div>
                      <div className="text-[var(--sv-accent-text)] font-medium">
                        +{plan.slvAutoCreditPercent}% SLV Bonus
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {SLV_STAKING_PLANS.map((plan) => {
                  const active = plan.id === selectedSlvPlan.id;
                  const planDaily = Number(
                    (plan.dailyYieldPercent + vipPerks.dailyYieldBoostPercent).toFixed(2)
                  );
                  const planApy = Number((planDaily * 365).toFixed(1));
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => {
                        setSelectedSlvPlanId(plan.id);
                        setSlvStakeAmount(
                          String(
                            state.slvBalance >= plan.minSlv
                              ? Math.min(state.slvBalance, plan.minSlv)
                              : plan.minSlv
                          )
                        );
                      }}
                      className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--sv-accent-soft)] border-[var(--sv-accent-border)]'
                          : 'bg-[var(--sv-input)] border-[var(--sv-border)] hover:border-[var(--sv-border-strong)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--sv-accent-text)]">
                          {plan.tier}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300">
                          SLV APY Rewards
                        </span>
                      </div>
                      <div className="text-sm font-bold text-[var(--sv-text-primary)] mt-1">
                        {plan.name}
                      </div>
                      <div className="text-xl font-bold font-mono-tabular text-emerald-700 dark:text-emerald-400 mt-3">
                        {planApy.toFixed(1)}% APY
                        <span className="text-[11px] font-normal text-[var(--sv-text-muted)]">
                          {' '}
                          ({planDaily.toFixed(2)}% / day)
                        </span>
                      </div>
                      {vipPerks.dailyYieldBoostPercent > 0 && (
                        <div className="text-[10px] font-mono-tabular text-emerald-700 dark:text-emerald-300 mt-0.5">
                          {plan.dailyYieldPercent.toFixed(2)}% base + {vipPerks.dailyYieldBoostPercent.toFixed(2)}% VIP boost
                        </div>
                      )}
                      <div className="mt-3 pt-3 border-t border-[var(--sv-border-subtle)] space-y-1 text-[11px] text-[var(--sv-text-muted)]">
                        <div>Term: Indefinite (Close Anytime)</div>
                        <div>
                          Range: {plan.minSlv} – {plan.maxSlv.toLocaleString()} SLV
                        </div>
                        <div className="text-[var(--sv-accent-text)] font-medium">
                          Rewards compound directly into SLV Balance
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="p-3 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border-subtle)] text-[11px] text-[var(--sv-text-muted)] flex flex-wrap items-center justify-between gap-2">
                <span>
                  Stake earned SLV tokens from USD vaults to compound additional SLV APY rewards.
                </span>
                <span className="font-mono-tabular font-semibold text-[var(--sv-accent-text)]">
                  Available: {state.slvBalance.toFixed(4)} SLV
                </span>
              </div>
            </div>
          )}
        </div>

        <form
          onSubmit={handleSubmit}
          className="xl:col-span-5 bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 flex flex-col justify-between space-y-4"
        >
          {vaultMode === 'usd' ? (
            <>
              <div className="space-y-4">
                <h2 className="text-sm font-semibold text-[var(--sv-text-primary)]">
                  Allocate to {selectedPlan.name}
                </h2>

                <div>
                  <label
                    htmlFor="stake-amount-input"
                    className="block text-xs font-medium text-[var(--sv-text-muted)] mb-1.5"
                  >
                    Stake Amount (USD)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="stake-amount-input"
                      type="number"
                      min={selectedPlan.minAmount}
                      max={selectedPlan.maxAmount}
                      step="1"
                      value={stakeAmount}
                      onChange={(e) => setStakeAmount(e.target.value)}
                      className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3.5 py-2.5 text-sm font-mono-tabular text-[var(--sv-text-primary)] outline-hidden"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setStakeAmount(
                          String(Math.min(state.activationWallet, selectedPlan.maxAmount))
                        )
                      }
                      className="px-3 py-2.5 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-accent-text)] whitespace-nowrap cursor-pointer"
                    >
                      Max
                    </button>
                  </div>
                  {parsedAmount > state.activationWallet && (
                    <p className="mt-1.5 text-[11px] text-amber-700 dark:text-amber-400 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      Insufficient Activation Wallet balance. Deposit funds first.
                    </p>
                  )}
                </div>

                <div className="bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg p-3.5 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[var(--sv-text-muted)]">
                      Est. Daily Return ({effectiveDailyRate.toFixed(2)}%)
                    </span>
                    <span className="font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
                      +{formatUsd(dailyProfit)} / day
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--sv-text-muted)]">SLV Auto-Credit (0.02%)</span>
                    <span className="font-mono-tabular font-semibold text-[var(--sv-accent-text)]">
                      +{slvAutoCredit.toFixed(4)} SLV
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--sv-text-muted)]">Vault Duration</span>
                    <span className="font-mono-tabular text-[var(--sv-text-secondary)]">
                      Indefinite (Close Anytime)
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={!canStake}
                className="w-full py-2.5 px-4 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] disabled:opacity-40 disabled:cursor-not-allowed text-[var(--sv-accent-ink)] text-xs font-bold transition-colors cursor-pointer"
              >
                Confirm Stake Allocation
              </button>
            </>
          ) : (
            <>
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[var(--sv-text-primary)]">
                    Stake to {selectedSlvPlan.name}
                  </h2>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="slv-stake-amount-input"
                      className="block text-xs font-medium text-[var(--sv-text-muted)]"
                    >
                      Stake Amount (SLV)
                    </label>
                    <span className="text-[11px] font-mono-tabular text-[var(--sv-accent-text)]">
                      Balance: {state.slvBalance.toFixed(4)} SLV
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      id="slv-stake-amount-input"
                      type="number"
                      min={selectedSlvPlan.minSlv}
                      max={selectedSlvPlan.maxSlv}
                      step="0.0001"
                      value={slvStakeAmount}
                      onChange={(e) => setSlvStakeAmount(e.target.value)}
                      className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3.5 py-2.5 text-sm font-mono-tabular text-[var(--sv-text-primary)] outline-hidden"
                    />
                    {[0.25, 0.5, 1].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => {
                          const target = Math.min(
                            state.slvBalance * pct,
                            selectedSlvPlan.maxSlv
                          );
                          setSlvStakeAmount(target.toFixed(4));
                        }}
                        className="px-2.5 py-2.5 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-[11px] font-semibold text-[var(--sv-accent-text)] whitespace-nowrap cursor-pointer"
                      >
                        {pct === 1 ? 'Max' : `${pct * 100}%`}
                      </button>
                    ))}
                  </div>
                  {parsedSlvAmount > state.slvBalance && (
                    <p className="mt-1.5 text-[11px] text-amber-700 dark:text-amber-400 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      Insufficient SLV balance. Earn SLV auto-credits via USD vaults first.
                    </p>
                  )}
                  {parsedSlvAmount > 0 && parsedSlvAmount < selectedSlvPlan.minSlv && (
                    <p className="mt-1.5 text-[11px] text-amber-700 dark:text-amber-400 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      Minimum allocation for this SLV vault is {selectedSlvPlan.minSlv} SLV.
                    </p>
                  )}
                </div>

                <div className="bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg p-3.5 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[var(--sv-text-muted)]">Effective Yield APY</span>
                    <span className="font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
                      {effectiveSlvApy.toFixed(1)}% APY ({effectiveSlvDailyRate.toFixed(2)}%/day)
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--sv-text-muted)]">Est. Daily SLV Reward</span>
                    <span className="font-mono-tabular font-semibold text-[var(--sv-accent-text)]">
                      +{dailySlvReward.toFixed(4)} SLV / day
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--sv-text-muted)]">
                      Est. {selectedSlvPlan.durationDays}d Term Reward
                    </span>
                    <span className="font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
                      +{termSlvReward.toFixed(4)} SLV (
                      {formatUsd(termSlvReward * vipPerks.effectiveSlvRateUsd)})
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--sv-text-muted)]">Vault Duration</span>
                    <span className="font-mono-tabular text-[var(--sv-text-secondary)]">
                      Indefinite (Close Anytime)
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={!canStakeSlv}
                className="w-full py-2.5 px-4 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] disabled:opacity-40 disabled:cursor-not-allowed text-[var(--sv-accent-ink)] text-xs font-bold transition-colors cursor-pointer"
              >
                Confirm SLV Vault Stake
              </button>
            </>
          )}
        </form>
      </div>

      {/* Dedicated SLV Token Staking Volume & APY Yield Distribution */}
      <SlvStakingBreakdownChart
        state={state}
        onSelectSlvVault={() => {
          setVaultMode('slv');
          vaultSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }}
      />

      {/* Scheduled Background Simulation Engine */}
      <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Clock className="w-4 h-4 text-[var(--sv-accent-text)]" />
              <h3 className="text-sm font-semibold text-[var(--sv-text-primary)]">
                Scheduled Bulk Daily Yield Simulation
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-500/15 border border-sky-500/30 text-sky-700 dark:text-sky-300">
                {isAdmin ? 'All Active Member Vaults' : 'Your Active Vaults'}
              </span>
            </div>
            <p className="text-xs text-[var(--sv-text-muted)]">
              {isAdmin
                ? 'Calculate and credit daily profit accruals in bulk across all active member staking vaults and ledgers.'
                : 'Calculate and credit daily profit accruals across all of your active running vaults on demand or on an interval.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Simulation schedule interval"
              value={scheduleIntervalSec}
              disabled={scheduleEnabled}
              onChange={(e) => setScheduleIntervalSec(Number(e.target.value))}
              className="bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg px-2.5 py-2 text-xs font-mono-tabular text-[var(--sv-text-primary)] disabled:opacity-50 outline-hidden"
            >
              <option value={15}>Every 15s</option>
              <option value={30}>Every 30s</option>
              <option value={60}>Every 60s</option>
            </select>

            <button
              type="button"
              onClick={() => setScheduleEnabled((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                scheduleEnabled
                  ? 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/30 text-amber-800 dark:text-amber-300'
                  : 'bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border-[var(--sv-border)] text-[var(--sv-text-primary)]'
              }`}
            >
              {scheduleEnabled ? (
                <>
                  <Square className="w-3.5 h-3.5" />
                  <span className="font-mono-tabular">Pause Schedule ({secondsLeft}s)</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 text-[var(--sv-accent-text)]" />
                  <span>Start Background Schedule</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={bulkRunning || (!isAdmin && state.activeStakes.length === 0)}
              onClick={() => void executeBulkSimulation()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] disabled:opacity-45 disabled:cursor-not-allowed text-[var(--sv-accent-ink)] text-xs font-bold transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${bulkRunning ? 'animate-spin' : ''}`} />
              <span>{bulkRunning ? 'Accruing Vaults...' : 'Run Bulk Accrual Now'}</span>
            </button>
          </div>
        </div>

        {bulkRunError && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{bulkRunError}</span>
          </div>
        )}

        {lastBulkRun && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[var(--sv-border-subtle)] text-xs">
            <div className="bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg p-3">
              <div className="text-[10px] uppercase tracking-wider text-[var(--sv-text-muted)]">
                Last Run
              </div>
              <div className="font-mono-tabular font-semibold text-[var(--sv-text-primary)] mt-1">
                {lastBulkRun.ranAt}
              </div>
            </div>
            <div className="bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg p-3">
              <div className="text-[10px] uppercase tracking-wider text-[var(--sv-text-muted)]">
                Members Credited
              </div>
              <div className="font-mono-tabular font-semibold text-[var(--sv-text-primary)] mt-1">
                {lastBulkRun.membersCredited} / {lastBulkRun.membersScanned}
              </div>
            </div>
            <div className="bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg p-3">
              <div className="text-[10px] uppercase tracking-wider text-[var(--sv-text-muted)]">
                Vaults Accrued
              </div>
              <div className="font-mono-tabular font-semibold text-sky-700 dark:text-sky-400 mt-1">
                {lastBulkRun.vaultsProcessed}
              </div>
            </div>
            <div className="bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg p-3">
              <div className="text-[10px] uppercase tracking-wider text-[var(--sv-text-muted)]">
                Total Yield Credited
              </div>
              <div className="font-mono-tabular font-bold text-emerald-700 dark:text-emerald-400 mt-1">
                +{formatUsd(lastBulkRun.totalYieldCredited)}
                {(lastBulkRun.totalSlvYieldCredited || 0) > 0 && (
                  <span className="block text-[11px] font-semibold text-[var(--sv-accent-text)]">
                    +{(lastBulkRun.totalSlvYieldCredited || 0).toFixed(4)} SLV
                  </span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Active Stakes Table */}
      <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl overflow-hidden">
        <div className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-[var(--sv-text-primary)]">
            Active Staking Positions
          </h3>
          {state.activeStakes.length > 0 && (
            <button
              type="button"
              onClick={onSimulateDailyYield}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-600/30 text-emerald-800 dark:text-emerald-300 text-xs font-semibold cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Credit Daily Payout</span>
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-y border-[var(--sv-border-subtle)] bg-[var(--sv-table-head)]">
                <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
                  VAULT
                </th>
                <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
                  PRINCIPAL
                </th>
                <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
                  DAILY RATE
                </th>
                <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
                  ACCRUED YIELD
                </th>
                <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
                  SLV CREDITED
                </th>
                <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
                  STARTED
                </th>
                <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase text-right">
                  ACTION
                </th>
              </tr>
            </thead>
            <tbody>
              {state.activeStakes.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-10 text-center text-xs text-[var(--sv-text-muted)]"
                  >
                    No active stakes yet. Allocate USD from your Activation Wallet or stake earned SLV tokens above.
                  </td>
                </tr>
              ) : (
                state.activeStakes.map((stake) => {
                  const isSlv = isSlvStakePlan(stake.planName);
                  const isClosed = stake.status === 'Completed';
                  const confirming = confirmCloseId === stake.id;
                  const closing = closingStakeId === stake.id;
                  return (
                    <tr
                      key={stake.id}
                      className="border-b border-[var(--sv-border-subtle)] last:border-b-0"
                    >
                      <td className="px-5 py-3 text-xs font-medium text-[var(--sv-text-primary)] whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span>{stake.planName}</span>
                          {isSlv && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[var(--sv-accent-soft)] border border-[var(--sv-accent-border)] text-[var(--sv-accent-text)]">
                              SLV APY
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-3 text-xs font-mono-tabular text-[var(--sv-text-secondary)] whitespace-nowrap">
                        {isSlv ? `${stake.principal.toFixed(4)} SLV` : formatUsd(stake.principal)}
                      </td>
                      <td className="px-5 py-3 text-xs font-mono-tabular text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                        {stake.dailyRate.toFixed(2)}%
                        {isSlv ? ` (${(stake.dailyRate * 365).toFixed(1)}% APY)` : ''}
                      </td>
                      <td className="px-5 py-3 text-xs font-mono-tabular text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                        {isSlv
                          ? `+${stake.accruedProfit.toFixed(4)} SLV`
                          : `+${formatUsd(stake.accruedProfit)}`}
                      </td>
                      <td className="px-5 py-3 text-xs font-mono-tabular text-[var(--sv-accent-text)] whitespace-nowrap">
                        {isSlv ? 'Compounds SLV' : `+${stake.slvCredited.toFixed(4)} SLV`}
                      </td>
                      <td className="px-5 py-3 text-xs font-mono-tabular text-[var(--sv-text-muted)] whitespace-nowrap">
                        {stake.startDate}
                      </td>
                      <td className="px-5 py-3 text-xs text-right whitespace-nowrap">
                        {isClosed ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[var(--sv-input)] border border-[var(--sv-border)] text-[var(--sv-text-muted)]">
                            Closed · Returned
                          </span>
                        ) : confirming ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={closing || Boolean(state.isFrozen)}
                              onClick={async () => {
                                setClosingStakeId(stake.id);
                                try {
                                  await onCloseStake(stake);
                                  setConfirmCloseId(null);
                                } finally {
                                  setClosingStakeId(null);
                                }
                              }}
                              className="px-2.5 py-1 rounded-md bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white text-[10px] font-bold cursor-pointer"
                            >
                              {closing ? 'Closing...' : 'Confirm Close'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmCloseId(null)}
                              className="px-2 py-1 rounded-md bg-[var(--sv-input)] border border-[var(--sv-border)] text-[10px] text-[var(--sv-text-muted)] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={Boolean(state.isFrozen)}
                            onClick={() => setConfirmCloseId(stake.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] disabled:opacity-40 border border-[var(--sv-border)] text-[11px] font-semibold text-[var(--sv-text-primary)] cursor-pointer"
                          >
                            <LogOut className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                            <span>Close Vault</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*                                DEPOSIT VIEW                                */
/* -------------------------------------------------------------------------- */
interface DepositViewProps {
  activationWallet: number;
  onDeposit: (
    amount: number,
    networkLabel: string,
    txHash: string,
    onChainMeta?: { verified: boolean; blockNumber: number | null }
  ) => Promise<boolean> | void;
  onCopyText: (text: string, label: string) => void;
}

export const DepositView: React.FC<DepositViewProps> = ({
  activationWallet,
  onDeposit,
  onCopyText,
}) => {
  const { formatMoney: formatUsd, currency, activeRate, currencySymbol } = useCurrency();
  const [selectedNetworkId, setSelectedNetworkId] = useState(DEPOSIT_NETWORKS[0].id);
  const [amount, setAmount] = useState('500');
  const [txHash, setTxHash] = useState('');
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [verifyResult, setVerifyResult] = useState<{
    verified: boolean;
    status: string;
    message: string;
    blockNumber?: number | null;
    explorerUrl?: string;
  } | null>(null);

  const network =
    DEPOSIT_NETWORKS.find((n) => n.id === selectedNetworkId) || DEPOSIT_NETWORKS[0];
  const parsedAmount = parseFloat(amount) || 0;
  const cleanHash = txHash.trim();
  const hashValid = /^[a-zA-Z0-9]{16,128}$/.test(cleanHash);

  const handleCopyAddress = () => {
    onCopyText(network.address, `${network.label} deposit address`);
    setCopiedAddr(true);
    setTimeout(() => setCopiedAddr(false), 1800);
  };

  const handleVerifyOnChain = async () => {
    if (!hashValid) return;
    setVerifying(true);
    setVerifyResult(null);
    try {
      const res = await fetch(
        `/api/verify-tx?network=${encodeURIComponent(network.label)}&txHash=${encodeURIComponent(cleanHash)}`
      );
      const data = await res.json();
      setVerifyResult(data);
    } catch {
      setVerifyResult({
        verified: false,
        status: 'unavailable',
        message: 'Could not reach public blockchain API. You can still submit for admin review.',
      });
    } finally {
      setVerifying(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedAmount < network.minDeposit || !hashValid || submitting) return;
    setSubmitting(true);
    try {
      const ok = await onDeposit(
        parsedAmount,
        network.label,
        cleanHash,
        verifyResult
          ? {
              verified: Boolean(verifyResult.verified),
              blockNumber: verifyResult.blockNumber ?? null,
            }
          : undefined
      );
      if (ok !== false) {
        setTxHash('');
        setVerifyResult(null);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      <div className="xl:col-span-7 bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ArrowDownCircle className="w-4 h-4 text-[var(--sv-accent-text)]" />
            <h2 className="text-sm font-semibold text-[var(--sv-text-primary)]">
              Deposit to Activation Wallet
            </h2>
          </div>
          <span className="text-xs font-mono-tabular font-semibold text-sky-700 dark:text-sky-400">
            Balance: {formatUsd(activationWallet)}
          </span>
        </div>

        <div>
          <span className="block text-xs font-medium text-[var(--sv-text-muted)] mb-2">
            Select Deposit Asset &amp; Network (USDT · BTC · ETH · USDC)
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
            {DEPOSIT_NETWORKS.map((net) => {
              const active = net.id === network.id;
              return (
                <button
                  key={net.id}
                  type="button"
                  onClick={() => setSelectedNetworkId(net.id)}
                  className={`px-3 py-2.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer text-center ${
                    active
                      ? 'bg-[var(--sv-accent-soft)] border-[var(--sv-accent-border)] text-[var(--sv-accent-text)]'
                      : 'bg-[var(--sv-input)] border-[var(--sv-border)] text-[var(--sv-text-secondary)] hover:border-[var(--sv-border-strong)]'
                  }`}
                >
                  {net.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--sv-text-muted)]">Official Treasury Deposit Address</span>
            <span className="text-[var(--sv-text-subtle)]">{network.confirmations}</span>
          </div>
          <div className="flex items-center gap-2">
            <code className="flex-1 bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-lg px-3 py-2.5 text-xs font-mono-tabular text-[var(--sv-text-primary)] break-all">
              {network.address}
            </code>
            <button
              type="button"
              onClick={handleCopyAddress}
              className="px-3.5 py-2.5 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] text-[var(--sv-accent-ink)] text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              {copiedAddr ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedAddr ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <p className="text-[11px] text-[var(--sv-text-subtle)]">
            Minimum deposit: {formatUsd(network.minDeposit)}
            {currency !== 'USD' ? ` ($${network.minDeposit}.00 USD eq.)` : ' USD equivalent'}. Funds
            credit directly to your Activation Wallet for ID activation and staking.
          </p>
        </div>

        <DepositQrCard
          networkLabel={network.label}
          asset={network.asset}
          uriScheme={network.uriScheme}
          treasuryAddress={network.address}
          usdAmount={parsedAmount}
          onCopyText={onCopyText}
        />
      </div>

      <form
        onSubmit={handleSubmit}
        className="xl:col-span-5 bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-4 flex flex-col justify-between"
      >
        <div className="space-y-4">
          <h3 className="text-sm font-semibold text-[var(--sv-text-primary)]">
            Submit Deposit Confirmation
          </h3>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="deposit-amount"
                className="block text-xs text-[var(--sv-text-muted)]"
              >
                Amount (USD)
              </label>
              {currency !== 'USD' && (
                <span className="text-[11px] font-mono-tabular text-[var(--sv-accent-text)]">
                  ≈ {formatUsd(parsedAmount)} (@ {currencySymbol}
                  {activeRate.toFixed(currency === 'EUR' || currency === 'GBP' ? 4 : 2)}/USD)
                </span>
              )}
            </div>
            <input
              id="deposit-amount"
              type="number"
              min={network.minDeposit}
              step="10"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3.5 py-2.5 text-sm font-mono-tabular text-[var(--sv-text-primary)] outline-hidden"
            />
            <div className="flex flex-wrap gap-2 mt-2">
              {[100, 250, 500, 1000, 2500].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAmount(String(preset))}
                  className="px-2.5 py-1 rounded-md bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-[11px] font-mono-tabular text-[var(--sv-text-secondary)] cursor-pointer"
                >
                  ${preset}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="deposit-hash"
                className="block text-xs text-[var(--sv-text-muted)]"
              >
                Transaction Hash / TXID (Required)
              </label>
              <button
                type="button"
                disabled={!hashValid || verifying}
                onClick={handleVerifyOnChain}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline disabled:opacity-40 cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${verifying ? 'animate-spin' : ''}`} />
                <span>{verifying ? 'Checking...' : 'Verify On-Chain'}</span>
              </button>
            </div>
            <input
              id="deposit-hash"
              type="text"
              required
              minLength={16}
              maxLength={128}
              placeholder={
                network.asset === 'BTC'
                  ? '64-char Bitcoin txid'
                  : network.label.includes('TRC-20')
                  ? '64-char TRON txid'
                  : '0x... (66-char EVM hash)'
              }
              value={txHash}
              onChange={(e) => {
                setTxHash(e.target.value);
                setVerifyResult(null);
              }}
              className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3.5 py-2.5 text-xs font-mono-tabular text-[var(--sv-text-primary)] placeholder:text-[var(--sv-text-subtle)] outline-hidden"
            />
            {cleanHash.length > 0 && !hashValid && (
              <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-1">
                Enter 16–128 alphanumeric characters (no spaces).
              </p>
            )}
            {verifyResult && (
              <div
                className={`mt-2 p-2.5 rounded-lg border text-[11px] flex items-start gap-2 ${
                  verifyResult.verified
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                    : 'bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300'
                }`}
              >
                {verifyResult.verified ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div>{verifyResult.message}</div>
                  {verifyResult.explorerUrl && (
                    <a
                      href={verifyResult.explorerUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 underline font-semibold"
                    >
                      <span>View on Explorer</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>

          <p className="text-[11px] text-[var(--sv-text-subtle)] leading-relaxed">
            Every transaction hash is checked for duplicates in the immutable registry and queued
            for verification. Funds credit to your Activation Wallet once approved.
          </p>
        </div>

        <button
          type="submit"
          disabled={parsedAmount < network.minDeposit || !hashValid || submitting}
          className="w-full py-2.5 px-4 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] disabled:opacity-40 text-[var(--sv-accent-ink)] text-xs font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer"
        >
          <Zap className="w-3.5 h-3.5 fill-current" />
          <span>
            {submitting
              ? 'Submitting Deposit...'
              : `Submit Deposit for Verification ($${parsedAmount.toFixed(2)})`}
          </span>
        </button>
      </form>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*                              WITHDRAWALS VIEW                              */
/* -------------------------------------------------------------------------- */
interface WithdrawalsViewProps {
  state: MemberState;
  hasWithdrawalPin: boolean;
  twoFactorEnabled: boolean;
  onRequestWithdrawal: (
    amount: number,
    network: string,
    address: string,
    verification: WithdrawalVerificationInput
  ) => Promise<boolean>;
  onNavigate: (section: NavSectionId) => void;
}

export const WithdrawalsView: React.FC<WithdrawalsViewProps> = ({
  state,
  hasWithdrawalPin,
  twoFactorEnabled,
  onRequestWithdrawal,
  onNavigate,
}) => {
  const { formatMoney: formatUsd } = useCurrency();
  const [amount, setAmount] = useState('25');
  const [customAddress, setCustomAddress] = useState(
    state.walletAddresses[0]?.address || ''
  );
  const [network, setNetwork] = useState<string>(
    state.walletAddresses[0]?.network || 'USDT (TRC-20)'
  );
  const [pin, setPin] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const parsedAmount = parseFloat(amount) || 0;
  const vipPerks = getEffectiveVipPerks(state.totalStaked);
  const fee = parsedAmount * (vipPerks.withdrawalFeePercent / 100);
  const netReceive = Math.max(0, parsedAmount - fee);
  const kycApproved = state.kycStatus === 'Approved';
  const complianceReady = kycApproved && !state.isFrozen;
  const securityReady =
    (!hasWithdrawalPin || /^\d{6}$/.test(pin)) &&
    (!twoFactorEnabled || /^\d{6}$/.test(totpCode));
  const canWithdraw =
    complianceReady &&
    securityReady &&
    !submitting &&
    parsedAmount >= 10 &&
    parsedAmount <= state.incomeWallet &&
    customAddress.trim().length >= 8;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWithdraw) return;
    setSubmitting(true);
    try {
      const ok = await onRequestWithdrawal(parsedAmount, network, customAddress.trim(), {
        pin: hasWithdrawalPin ? pin : undefined,
        totpCode: twoFactorEnabled ? totpCode : undefined,
      });
      if (ok) {
        setAmount('10');
        setPin('');
        setTotpCode('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {!kycApproved && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">
                Withdrawals Locked — KYC Status: {state.kycStatus}
              </div>
              <p className="mt-0.5 opacity-90">
                All withdrawals require Admin-approved KYC verification before submission.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('kyc')}
            className="px-3.5 py-2 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] text-[var(--sv-accent-ink)] text-xs font-bold whitespace-nowrap cursor-pointer"
          >
            Verify KYC Now
          </button>
        </div>
      )}

      {!hasWithdrawalPin && !twoFactorEnabled && (
        <div className="bg-sky-500/10 border border-sky-500/30 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-sky-800 dark:text-sky-200">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-sky-600 dark:text-sky-400" />
            <div>
              <div className="font-bold">Add Authenticator 2FA or 6-Digit Withdrawal PIN</div>
              <p className="mt-0.5 opacity-90">
                Harden your payouts with QR-based TOTP 2FA or a Withdrawal PIN in Security Settings.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('security')}
            className="px-3.5 py-2 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-xs font-bold text-[var(--sv-text-primary)] whitespace-nowrap cursor-pointer"
          >
            Open Security Settings
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-5 bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <HandCoins className="w-4 h-4 text-[var(--sv-accent-text)]" />
              <h2 className="text-sm font-semibold text-[var(--sv-text-primary)]">
                Request Withdrawal
              </h2>
            </div>
            <span className="text-xs font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
              Available: {formatUsd(state.incomeWallet)}
            </span>
          </div>

          <div>
            <label htmlFor="wd-network" className="block text-xs text-[var(--sv-text-muted)] mb-1.5">
              Payout Network
            </label>
            <select
              id="wd-network"
              value={network}
              onChange={(e) => setNetwork(e.target.value)}
              className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3.5 py-2.5 text-xs text-[var(--sv-text-primary)] outline-hidden"
            >
              <option value="USDT (TRC-20)">USDT (TRC-20)</option>
              <option value="USDT (BEP-20)">USDT (BEP-20)</option>
              <option value="USDC (ERC-20)">USDC (ERC-20)</option>
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="wd-address" className="text-xs text-[var(--sv-text-muted)]">
                Destination Wallet Address
              </label>
              <button
                type="button"
                onClick={() => onNavigate('wallet-address')}
                className="text-[11px] text-[var(--sv-accent-text)] hover:underline cursor-pointer"
              >
                Manage Saved Wallets
              </button>
            </div>
            <input
              id="wd-address"
              type="text"
              placeholder="Enter payout wallet address"
              value={customAddress}
              onChange={(e) => setCustomAddress(e.target.value)}
              className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3.5 py-2.5 text-xs font-mono-tabular text-[var(--sv-text-primary)] placeholder:text-[var(--sv-text-subtle)] outline-hidden"
            />
          </div>

          <div>
            <label htmlFor="wd-amount" className="block text-xs text-[var(--sv-text-muted)] mb-1.5">
              Withdrawal Amount (Min $10.00)
            </label>
            <div className="flex gap-2">
              <input
                id="wd-amount"
                type="number"
                min="10"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3.5 py-2.5 text-sm font-mono-tabular text-[var(--sv-text-primary)] outline-hidden"
              />
              <button
                type="button"
                onClick={() => setAmount(state.incomeWallet.toFixed(2))}
                className="px-3 py-2 rounded-lg bg-[var(--sv-surface-elevated)] border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-accent-text)] cursor-pointer"
              >
                All
              </button>
            </div>
          </div>

          {(hasWithdrawalPin || twoFactorEnabled) && (
            <div className="p-3.5 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-accent-border)] space-y-3">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--sv-accent-text)]">
                <KeyRound className="w-3.5 h-3.5" />
                <span>Security Authorization Required</span>
              </div>

              {hasWithdrawalPin && (
                <div>
                  <label htmlFor="wd-pin" className="block text-[11px] text-[var(--sv-text-muted)] mb-1">
                    6-Digit Withdrawal PIN
                  </label>
                  <input
                    id="wd-pin"
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="••••••"
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="w-full bg-[var(--sv-surface)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3 py-2 text-xs font-mono-tabular tracking-widest text-[var(--sv-text-primary)] outline-hidden"
                  />
                </div>
              )}

              {twoFactorEnabled && (
                <div>
                  <label htmlFor="wd-totp" className="block text-[11px] text-[var(--sv-text-muted)] mb-1">
                    Authenticator 6-Digit Code (TOTP)
                  </label>
                  <input
                    id="wd-totp"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="Enter 6-digit authenticator code"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    className="w-full bg-[var(--sv-surface)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3 py-2 text-xs font-mono-tabular tracking-widest text-[var(--sv-text-primary)] outline-hidden"
                  />
                </div>
              )}
            </div>
          )}

          <div className="bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg p-3.5 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-[var(--sv-text-muted)]">
                Network Fee ({vipPerks.withdrawalFeePercent.toFixed(2)}%
                {vipPerks.tierId !== 'standard' ? ` · ${vipPerks.tierLabel} VIP` : ''})
              </span>
              <span className="font-mono-tabular text-[var(--sv-text-secondary)]">
                {formatUsd(fee)}
              </span>
            </div>
            <div className="flex justify-between font-semibold">
              <span className="text-[var(--sv-text-secondary)]">Net Payout</span>
              <span className="font-mono-tabular text-emerald-700 dark:text-emerald-400">
                {formatUsd(netReceive)}
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={!canWithdraw}
            className="w-full py-2.5 px-4 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] disabled:opacity-40 disabled:cursor-not-allowed text-[var(--sv-accent-ink)] text-xs font-bold transition-colors cursor-pointer"
          >
            {submitting ? 'Verifying & Submitting...' : 'Submit Withdrawal Request'}
          </button>
        </form>

        <div className="xl:col-span-7 bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4">
            <h3 className="text-sm font-semibold text-[var(--sv-text-primary)]">
              Withdrawal History
            </h3>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-y border-[var(--sv-border-subtle)] bg-[var(--sv-table-head)]">
                  <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
                    AMOUNT
                  </th>
                  <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
                    NETWORK
                  </th>
                  <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
                    DESTINATION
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
                {state.withdrawals.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-5 py-12 text-center text-xs text-[var(--sv-text-muted)]"
                    >
                      No withdrawal requests yet.
                    </td>
                  </tr>
                ) : (
                  state.withdrawals.map((wd) => (
                    <tr
                      key={wd.id}
                      className="border-b border-[var(--sv-border-subtle)] last:border-b-0"
                    >
                      <td className="px-5 py-3 text-xs font-mono-tabular font-semibold text-[var(--sv-text-primary)] whitespace-nowrap">
                        {formatUsd(wd.amount)}
                      </td>
                      <td className="px-5 py-3 text-xs text-[var(--sv-text-secondary)] whitespace-nowrap">
                        {wd.network}
                      </td>
                      <td className="px-5 py-3 text-xs font-mono-tabular text-[var(--sv-text-muted)] max-w-[160px] truncate">
                        {wd.address}
                      </td>
                      <td className="px-5 py-3 text-xs whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                            wd.status === 'Completed'
                              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25'
                              : wd.status === 'Rejected'
                              ? 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/25'
                              : 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25'
                          }`}
                        >
                          {wd.status}
                        </span>
                        {wd.reviewerNote && (
                          <div className="text-[10px] text-[var(--sv-text-muted)] mt-0.5">
                            {wd.reviewerNote}
                          </div>
                        )}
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

/* -------------------------------------------------------------------------- */
/*                               TRANSFER VIEW                                */
/* -------------------------------------------------------------------------- */
interface TransferViewProps {
  incomeWallet: number;
  activationWallet: number;
  slvBalance: number;
  totalStaked: number;
  onInternalTransfer: (amount: number, mode: 'to-activation' | 'p2p', recipientId?: string) => void;
  onSwapSlv: (slvAmount: number) => void;
}

export const TransferView: React.FC<TransferViewProps> = ({
  incomeWallet,
  activationWallet,
  slvBalance,
  totalStaked,
  onInternalTransfer,
  onSwapSlv,
}) => {
  const { formatMoney: formatUsd, formatWholeMoney } = useCurrency();
  const [mode, setMode] = useState<'to-activation' | 'p2p' | 'slv-swap'>('to-activation');
  const [amount, setAmount] = useState('50');
  const [slvAmount, setSlvAmount] = useState(() =>
    slvBalance > 0 ? Math.min(slvBalance, 1).toFixed(4) : '0.1000'
  );
  const [recipientId, setRecipientId] = useState('');

  const vipPerks = getEffectiveVipPerks(totalStaked);
  const parsedAmount = parseFloat(amount) || 0;
  const parsedSlv = parseFloat(slvAmount) || 0;
  const baseUsdOut = parsedSlv * BASE_SLV_USD_RATE;
  const totalUsdOut = Number((parsedSlv * vipPerks.effectiveSlvRateUsd).toFixed(2));
  const vipBonusUsd = Number(Math.max(0, totalUsdOut - baseUsdOut).toFixed(2));

  const maxSource = mode === 'to-activation' ? incomeWallet : activationWallet;
  const canTransfer =
    mode === 'slv-swap'
      ? parsedSlv >= 0.01 && parsedSlv <= slvBalance + 0.000001 && totalUsdOut > 0
      : parsedAmount > 0 &&
        parsedAmount <= maxSource &&
        (mode === 'to-activation' || recipientId.trim().length >= 4);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canTransfer) return;
    if (mode === 'slv-swap') {
      const clampedSlv = Math.min(slvBalance, Number(parsedSlv.toFixed(4)));
      onSwapSlv(clampedSlv);
      setSlvAmount('0.1000');
      return;
    }
    onInternalTransfer(parsedAmount, mode, recipientId.trim().toUpperCase());
    setRecipientId('');
  };

  return (
    <div className="space-y-4 max-w-3xl">
      <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="w-4 h-4 text-[var(--sv-accent-text)]" />
            <h2 className="text-sm font-semibold text-[var(--sv-text-primary)]">
              Wallet Transfer &amp; SLV Swap
            </h2>
          </div>
          <VipMilestoneBadge totalStaked={totalStaked} size="xs" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => setMode('to-activation')}
            className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
              mode === 'to-activation'
                ? 'bg-[var(--sv-accent-soft)] border-[var(--sv-accent-border)]'
                : 'bg-[var(--sv-input)] border-[var(--sv-border)]'
            }`}
          >
            <div className="text-xs font-semibold text-[var(--sv-text-primary)]">
              Income → Activation
            </div>
            <div className="text-[11px] text-[var(--sv-text-muted)] mt-1">
              Income:{' '}
              <span className="font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
                {formatUsd(incomeWallet)}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setMode('p2p')}
            className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
              mode === 'p2p'
                ? 'bg-[var(--sv-accent-soft)] border-[var(--sv-accent-border)]'
                : 'bg-[var(--sv-input)] border-[var(--sv-border)]'
            }`}
          >
            <div className="text-xs font-semibold text-[var(--sv-text-primary)]">
              Member-to-Member P2P
            </div>
            <div className="text-[11px] text-[var(--sv-text-muted)] mt-1">
              Activation:{' '}
              <span className="font-mono-tabular font-semibold text-sky-700 dark:text-sky-400">
                {formatUsd(activationWallet)}
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setMode('slv-swap')}
            className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
              mode === 'slv-swap'
                ? 'bg-[var(--sv-accent-soft)] border-[var(--sv-accent-border)]'
                : 'bg-[var(--sv-input)] border-[var(--sv-border)]'
            }`}
          >
            <div className="text-xs font-semibold text-[var(--sv-text-primary)]">
              Swap SLV → Activation USD
            </div>
            <div className="text-[11px] text-[var(--sv-text-muted)] mt-1">
              SLV:{' '}
              <span className="font-mono-tabular font-semibold text-[var(--sv-accent-text)]">
                {slvBalance.toFixed(4)} SLV
              </span>
            </div>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'slv-swap' ? (
            <>
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="slv-swap-amount"
                    className="text-xs text-[var(--sv-text-muted)]"
                  >
                    SLV Amount to Swap (Min 0.0100 SLV)
                  </label>
                  <div className="flex items-center gap-1.5">
                    {[
                      { label: '25%', mult: 0.25 },
                      { label: '50%', mult: 0.5 },
                      { label: 'Max', mult: 1 },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        disabled={slvBalance <= 0}
                        onClick={() =>
                          setSlvAmount((slvBalance * preset.mult).toFixed(4))
                        }
                        className="px-2 py-0.5 rounded bg-[var(--sv-surface-elevated)] border border-[var(--sv-border)] text-[10px] font-semibold text-[var(--sv-accent-text)] disabled:opacity-40 cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  id="slv-swap-amount"
                  type="number"
                  min="0.01"
                  step="0.0001"
                  value={slvAmount}
                  onChange={(e) => setSlvAmount(e.target.value)}
                  className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3.5 py-2.5 text-sm font-mono-tabular text-[var(--sv-text-primary)] outline-hidden"
                />
              </div>

              <div className="bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg p-3.5 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[var(--sv-text-muted)]">
                    Base Exchange Rate
                  </span>
                  <span className="font-mono-tabular text-[var(--sv-text-secondary)]">
                    1 SLV = ${BASE_SLV_USD_RATE.toFixed(2)} USD
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--sv-text-muted)]">
                    {vipPerks.tierLabel} VIP Swap Bonus (+{vipPerks.slvSwapBonusPercent}%)
                  </span>
                  <span className="font-mono-tabular text-[var(--sv-accent-text)]">
                    +{formatUsd(vipBonusUsd)}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-[var(--sv-border-subtle)] font-semibold">
                  <span className="text-[var(--sv-text-primary)]">
                    Credited to Activation Wallet
                  </span>
                  <span className="font-mono-tabular text-emerald-700 dark:text-emerald-400">
                    +{formatUsd(totalUsdOut)}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={!canTransfer}
                className="px-5 py-2.5 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] disabled:opacity-40 text-[var(--sv-accent-ink)] text-xs font-bold transition-colors cursor-pointer"
              >
                Convert SLV to Activation USD
              </button>
            </>
          ) : (
            <>
              {mode === 'p2p' && (
                <div>
                  <label
                    htmlFor="p2p-member"
                    className="block text-xs text-[var(--sv-text-muted)] mb-1.5"
                  >
                    Recipient Member ID
                  </label>
                  <input
                    id="p2p-member"
                    type="text"
                    placeholder="e.g. SV92K4"
                    value={recipientId}
                    onChange={(e) => setRecipientId(e.target.value)}
                    className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3.5 py-2.5 text-sm font-mono-tabular text-[var(--sv-text-primary)] uppercase outline-hidden"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="transfer-amount"
                  className="block text-xs text-[var(--sv-text-muted)] mb-1.5"
                >
                  Transfer Amount (USD)
                </label>
                <input
                  id="transfer-amount"
                  type="number"
                  min="1"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3.5 py-2.5 text-sm font-mono-tabular text-[var(--sv-text-primary)] outline-hidden"
                />
              </div>

              <button
                type="submit"
                disabled={!canTransfer}
                className="px-5 py-2.5 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] disabled:opacity-40 text-[var(--sv-accent-ink)] text-xs font-bold transition-colors cursor-pointer"
              >
                Execute Zero-Fee Transfer
              </button>
            </>
          )}
        </form>
      </div>

      {/* VIP Tier Perks & Swap Rate Schedule */}
      <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--sv-text-muted)]">
            VIP Milestone Tier Perks
          </h3>
          <span className="text-[11px] font-mono-tabular text-[var(--sv-accent-text)]">
            Your Volume: {formatUsd(totalStaked)}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {VIP_MILESTONES.map((tier) => {
            const unlocked = totalStaked >= tier.minVolume;
            return (
              <div
                key={tier.id}
                className={`rounded-xl border p-3 space-y-1.5 ${
                  unlocked
                    ? 'bg-[var(--sv-accent-soft)] border-[var(--sv-accent-border)]'
                    : 'bg-[var(--sv-input)] border-[var(--sv-border)] opacity-80'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--sv-text-primary)]">
                    {tier.label}
                  </span>
                  <span className="text-[10px] font-mono-tabular text-[var(--sv-text-muted)]">
                    {formatWholeMoney(tier.minVolume)}+
                  </span>
                </div>
                <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-mono-tabular">
                  +{tier.dailyYieldBoostPercent.toFixed(2)}% daily yield
                </div>
                <div className="text-[11px] text-[var(--sv-text-secondary)] font-mono-tabular">
                  {tier.withdrawalFeePercent.toFixed(2)}% wd fee · +{tier.slvSwapBonusPercent}% SLV
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*                             TRANSACTIONS VIEW                              */
/* -------------------------------------------------------------------------- */
interface TransactionsViewProps {
  state: MemberState;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => Promise<void>;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  state,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
}) => {
  const { formatMoney: formatUsd } = useCurrency();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'All' | TransactionType>('All');
  const [showTaxPanel, setShowTaxPanel] = useState(true);

  const filtered = useMemo(() => {
    return state.transactions.filter((tx) => {
      const matchesType = typeFilter === 'All' || tx.type === typeFilter;
      const matchesQuery =
        !search.trim() ||
        tx.description.toLowerCase().includes(search.toLowerCase()) ||
        tx.type.toLowerCase().includes(search.toLowerCase()) ||
        (tx.txHash || '').toLowerCase().includes(search.toLowerCase());
      return matchesType && matchesQuery;
    });
  }, [state.transactions, search, typeFilter]);

  const handleExportCsv = () => {
    const header = 'ID,Type,Description,Amount,Currency,Status,Date\n';
    const rows = filtered
      .map(
        (tx) =>
          `${tx.id},${tx.type},"${tx.description.replace(/"/g, '""')}",${tx.amount},${tx.currency},${tx.status},${tx.date}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `solis-vault-ledger-${state.profile.memberId}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const filterTypes: ('All' | TransactionType)[] = [
    'All',
    'Deposit',
    'Staking',
    'Payout',
    'SLV Credit',
    'Withdrawal',
    'Transfer',
  ];

  return (
    <div className="space-y-5">
      {showTaxPanel && (
        <TaxExportPanel state={state} onClose={() => setShowTaxPanel(false)} />
      )}

      <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl overflow-hidden">
        <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[var(--sv-border-subtle)]">
          <div className="flex items-center gap-2">
            <ReceiptText className="w-4 h-4 text-[var(--sv-accent-text)]" />
            <h2 className="text-sm font-semibold text-[var(--sv-text-primary)]">
              Transaction Ledger
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--sv-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search ledger..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg pl-8 pr-3 py-1.5 text-xs text-[var(--sv-text-primary)] placeholder:text-[var(--sv-text-subtle)] outline-hidden"
              />
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)]">
              {filterTypes.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setTypeFilter(type)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                    typeFilter === type
                      ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)] font-bold'
                      : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowTaxPanel((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                showTaxPanel
                  ? 'bg-[var(--sv-accent-soft)] border-[var(--sv-accent-border)] text-[var(--sv-accent-text)]'
                  : 'bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border-[var(--sv-border)] text-[var(--sv-text-primary)]'
              }`}
            >
              <Scale className="w-3.5 h-3.5" />
              <span>Tax Report</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] disabled:opacity-40 border border-[var(--sv-border)] text-xs font-medium text-[var(--sv-text-secondary)] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[var(--sv-border-subtle)] bg-[var(--sv-table-head)]">
              <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
                TYPE
              </th>
              <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
                DETAILS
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
            {filtered.length === 0 ? (
              <tr>
                <td
                  colSpan={5}
                  className="px-5 py-12 text-center text-xs text-[var(--sv-text-muted)]"
                >
                  No matching transactions found.
                </td>
              </tr>
            ) : (
              filtered.map((tx) => (
                <tr
                  key={tx.id}
                  className="border-b border-[var(--sv-border-subtle)] last:border-b-0"
                >
                  <td className="px-5 py-3 text-xs font-semibold text-[var(--sv-text-primary)] whitespace-nowrap">
                    {tx.type}
                  </td>
                  <td className="px-5 py-3 text-xs text-[var(--sv-text-secondary)]">
                    {tx.description}
                  </td>
                  <td className="px-5 py-3 text-xs font-mono-tabular font-semibold text-[var(--sv-text-primary)] whitespace-nowrap">
                    {tx.currency === 'SLV'
                      ? `${tx.amount.toFixed(4)} SLV`
                      : formatUsd(tx.amount)}
                  </td>
                  <td className="px-5 py-3 text-xs whitespace-nowrap">
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25">
                      {tx.status}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-xs font-mono-tabular text-[var(--sv-text-muted)] text-right whitespace-nowrap">
                    {tx.date}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {hasMore && onLoadMore && (
        <div className="px-5 py-3 border-t border-[var(--sv-border-subtle)] bg-[var(--sv-table-head)] flex items-center justify-between gap-3">
          <span className="text-[11px] text-[var(--sv-text-muted)]">
            Showing {state.transactions.length} loaded ledger entries
          </span>
          <button
            type="button"
            onClick={() => void onLoadMore()}
            disabled={loadingMore}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] disabled:opacity-50 border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] cursor-pointer"
          >
            <span>{loadingMore ? 'Loading...' : 'Load More Transactions'}</span>
          </button>
        </div>
      )}
    </div>
    </div>
  );
};
