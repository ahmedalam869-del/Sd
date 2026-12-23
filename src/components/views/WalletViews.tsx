import React, { useState, useMemo } from 'react';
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
} from 'lucide-react';
import {
  MemberState,
  NavSectionId,
  StakingPlan,
  TransactionType,
} from '../../types/dashboard';
import { DEPOSIT_NETWORKS, STAKING_PLANS } from '../../data/initialState';
import { JURISDICTION_LAWS } from '../../data/jurisdictionLaws';
import { DepositQrCard } from '../DepositQrCard';

const formatUsd = (amount: number) =>
  `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/* -------------------------------------------------------------------------- */
/*                                STAKING VIEW                                */
/* -------------------------------------------------------------------------- */
interface StakingViewProps {
  state: MemberState;
  onStake: (plan: StakingPlan, amount: number) => void;
  onSimulateDailyYield: () => void;
  onNavigate: (section: NavSectionId) => void;
}

export const StakingView: React.FC<StakingViewProps> = ({
  state,
  onStake,
  onSimulateDailyYield,
  onNavigate,
}) => {
  const [selectedPlanId, setSelectedPlanId] = useState<string>(STAKING_PLANS[0].id);
  const [stakeAmount, setStakeAmount] = useState<string>('100');

  const selectedPlan =
    STAKING_PLANS.find((p) => p.id === selectedPlanId) || STAKING_PLANS[0];
  const parsedAmount = parseFloat(stakeAmount) || 0;
  const slvAutoCredit = parsedAmount * (selectedPlan.slvAutoCreditPercent / 100);
  const dailyProfit = parsedAmount * (selectedPlan.dailyYieldPercent / 100);
  const matchedLaw = JURISDICTION_LAWS.find(
    (j) => j.country.toLowerCase() === state.profile.country.trim().toLowerCase()
  );
  const isRestrictedJurisdiction = matchedLaw?.status === 'Restricted';
  const kycApproved = state.kycStatus === 'Approved';
  const complianceReady = kycApproved && !isRestrictedJurisdiction;
  const canStake =
    complianceReady &&
    parsedAmount >= selectedPlan.minAmount &&
    parsedAmount <= selectedPlan.maxAmount &&
    parsedAmount <= state.activationWallet;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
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
                {isRestrictedJurisdiction
                  ? `Staking Blocked — Restricted Jurisdiction (${matchedLaw?.country})`
                  : `Staking Locked — KYC Status: ${state.kycStatus}`}
              </div>
              <p className="mt-0.5 opacity-90">
                {isRestrictedJurisdiction
                  ? 'Vault staking is paused for restricted regulatory regimes. Review Jurisdiction Laws or update your verified residence.'
                  : 'Staking positions require an Admin-approved KYC verification tied to your jurisdiction.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(isRestrictedJurisdiction ? 'jurisdictions' : 'kyc')}
            className="px-3.5 py-2 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] text-[var(--sv-accent-ink)] text-xs font-bold whitespace-nowrap cursor-pointer"
          >
            {isRestrictedJurisdiction ? 'Review Jurisdiction Laws' : 'Complete KYC Verification'}
          </button>
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5">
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

        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5">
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

        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5">
          <div className="text-[11px] font-semibold tracking-wider text-[var(--sv-text-muted)] uppercase">
            SLV AUTO-CREDIT BALANCE
          </div>
          <div className="text-2xl font-bold text-[var(--sv-accent-text)] font-mono-tabular mt-1.5">
            {state.slvBalance.toFixed(4)} SLV
          </div>
          <div className="mt-2 text-xs text-[var(--sv-text-subtle)]">
            0.02% auto-credit on every stake
          </div>
        </div>
      </div>

      {/* Vault Tier Selector + Stake Form */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-7 bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-[var(--sv-accent-text)]" />
              <h2 className="text-sm font-semibold text-[var(--sv-text-primary)]">
                Select Staking Vault
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {STAKING_PLANS.map((plan) => {
              const active = plan.id === selectedPlan.id;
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
                    {plan.dailyYieldPercent.toFixed(2)}%
                    <span className="text-[11px] font-normal text-[var(--sv-text-muted)]">
                      {' '}
                      / day
                    </span>
                  </div>
                  <div className="mt-3 pt-3 border-t border-[var(--sv-border-subtle)] space-y-1 text-[11px] text-[var(--sv-text-muted)]">
                    <div>Duration: {plan.durationDays} days</div>
                    <div>
                      Range: ${plan.minAmount.toLocaleString()} – ${plan.maxAmount.toLocaleString()}
                    </div>
                    <div className="text-[var(--sv-accent-text)] font-medium">
                      +{plan.slvAutoCreditPercent}% SLV Bonus
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="xl:col-span-5 bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 flex flex-col justify-between space-y-4"
        >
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
                <span className="text-[var(--sv-text-muted)]">Est. Daily Return</span>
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
                <span className="text-[var(--sv-text-muted)]">Term Lock</span>
                <span className="font-mono-tabular text-[var(--sv-text-secondary)]">
                  {selectedPlan.durationDays} Days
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
        </form>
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
                <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase text-right">
                  STARTED
                </th>
              </tr>
            </thead>
            <tbody>
              {state.activeStakes.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-10 text-center text-xs text-[var(--sv-text-muted)]"
                  >
                    No active stakes yet. Deposit to your Activation Wallet and select a vault above.
                  </td>
                </tr>
              ) : (
                state.activeStakes.map((stake) => (
                  <tr
                    key={stake.id}
                    className="border-b border-[var(--sv-border-subtle)] last:border-b-0"
                  >
                    <td className="px-5 py-3 text-xs font-medium text-[var(--sv-text-primary)] whitespace-nowrap">
                      {stake.planName}
                    </td>
                    <td className="px-5 py-3 text-xs font-mono-tabular text-[var(--sv-text-secondary)] whitespace-nowrap">
                      {formatUsd(stake.principal)}
                    </td>
                    <td className="px-5 py-3 text-xs font-mono-tabular text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      {stake.dailyRate.toFixed(2)}%
                    </td>
                    <td className="px-5 py-3 text-xs font-mono-tabular text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                      +{formatUsd(stake.accruedProfit)}
                    </td>
                    <td className="px-5 py-3 text-xs font-mono-tabular text-[var(--sv-accent-text)] whitespace-nowrap">
                      +{stake.slvCredited.toFixed(4)} SLV
                    </td>
                    <td className="px-5 py-3 text-xs font-mono-tabular text-[var(--sv-text-muted)] text-right whitespace-nowrap">
                      {stake.startDate}
                    </td>
                  </tr>
                ))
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
  onDeposit: (amount: number, networkLabel: string, txHash: string) => void;
  onCopyText: (text: string, label: string) => void;
}

export const DepositView: React.FC<DepositViewProps> = ({
  activationWallet,
  onDeposit,
  onCopyText,
}) => {
  const [selectedNetworkId, setSelectedNetworkId] = useState(DEPOSIT_NETWORKS[0].id);
  const [amount, setAmount] = useState('500');
  const [txHash, setTxHash] = useState('');
  const [copiedAddr, setCopiedAddr] = useState(false);

  const network =
    DEPOSIT_NETWORKS.find((n) => n.id === selectedNetworkId) || DEPOSIT_NETWORKS[0];
  const parsedAmount = parseFloat(amount) || 0;

  const handleCopyAddress = () => {
    onCopyText(network.address, `${network.label} deposit address`);
    setCopiedAddr(true);
    setTimeout(() => setCopiedAddr(false), 1800);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedAmount < network.minDeposit) return;
    const generatedHash =
      txHash.trim() || `0x${Math.random().toString(16).substring(2, 14).toUpperCase()}`;
    onDeposit(parsedAmount, network.label, generatedHash);
    setTxHash('');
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
            Minimum deposit: ${network.minDeposit}.00 USD equivalent. Funds credit directly to your
            Activation Wallet for ID activation and staking.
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
            <label
              htmlFor="deposit-amount"
              className="block text-xs text-[var(--sv-text-muted)] mb-1.5"
            >
              Amount (USD)
            </label>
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
            <label
              htmlFor="deposit-hash"
              className="block text-xs text-[var(--sv-text-muted)] mb-1.5"
            >
              Transaction Hash (Optional for instant credit)
            </label>
            <input
              id="deposit-hash"
              type="text"
              placeholder="0x... or TRON txid"
              value={txHash}
              onChange={(e) => setTxHash(e.target.value)}
              className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3.5 py-2.5 text-xs font-mono-tabular text-[var(--sv-text-primary)] placeholder:text-[var(--sv-text-subtle)] outline-hidden"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={parsedAmount < network.minDeposit}
          className="w-full py-2.5 px-4 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] disabled:opacity-40 text-[var(--sv-accent-ink)] text-xs font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer"
        >
          <Zap className="w-3.5 h-3.5 fill-current" />
          <span>Credit Activation Wallet (${parsedAmount.toFixed(2)})</span>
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
  onRequestWithdrawal: (amount: number, network: string, address: string) => void;
  onNavigate: (section: NavSectionId) => void;
}

export const WithdrawalsView: React.FC<WithdrawalsViewProps> = ({
  state,
  onRequestWithdrawal,
  onNavigate,
}) => {
  const [amount, setAmount] = useState('25');
  const [customAddress, setCustomAddress] = useState(
    state.walletAddresses[0]?.address || ''
  );
  const [network, setNetwork] = useState<string>(
    state.walletAddresses[0]?.network || 'USDT (TRC-20)'
  );

  const parsedAmount = parseFloat(amount) || 0;
  const fee = parsedAmount * 0.02;
  const netReceive = Math.max(0, parsedAmount - fee);
  const matchedLaw = JURISDICTION_LAWS.find(
    (j) => j.country.toLowerCase() === state.profile.country.trim().toLowerCase()
  );
  const isRestrictedJurisdiction = matchedLaw?.status === 'Restricted';
  const kycApproved = state.kycStatus === 'Approved';
  const complianceReady = kycApproved && !isRestrictedJurisdiction;
  const canWithdraw =
    complianceReady &&
    parsedAmount >= 10 &&
    parsedAmount <= state.incomeWallet &&
    customAddress.trim().length >= 8;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWithdraw) return;
    onRequestWithdrawal(parsedAmount, network, customAddress.trim());
    setAmount('10');
  };

  return (
    <div className="space-y-4">
      {!complianceReady && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">
                {isRestrictedJurisdiction
                  ? `Withdrawals Blocked — Restricted Jurisdiction (${matchedLaw?.country})`
                  : `Withdrawals Locked — KYC Status: ${state.kycStatus}`}
              </div>
              <p className="mt-0.5 opacity-90">
                {isRestrictedJurisdiction
                  ? 'Payouts are blocked under your selected jurisdiction regulations.'
                  : 'All withdrawals require Admin-approved KYC verification before submission.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate(isRestrictedJurisdiction ? 'jurisdictions' : 'kyc')}
            className="px-3.5 py-2 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] text-[var(--sv-accent-ink)] text-xs font-bold whitespace-nowrap cursor-pointer"
          >
            {isRestrictedJurisdiction ? 'Review Jurisdiction Laws' : 'Verify KYC Now'}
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

          <div className="bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg p-3.5 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-[var(--sv-text-muted)]">Network Fee (2%)</span>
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
            Submit Withdrawal Request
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
  onInternalTransfer: (amount: number, mode: 'to-activation' | 'p2p', recipientId?: string) => void;
}

export const TransferView: React.FC<TransferViewProps> = ({
  incomeWallet,
  activationWallet,
  onInternalTransfer,
}) => {
  const [mode, setMode] = useState<'to-activation' | 'p2p'>('to-activation');
  const [amount, setAmount] = useState('50');
  const [recipientId, setRecipientId] = useState('');

  const parsedAmount = parseFloat(amount) || 0;
  const maxSource = mode === 'to-activation' ? incomeWallet : activationWallet;
  const canTransfer =
    parsedAmount > 0 &&
    parsedAmount <= maxSource &&
    (mode === 'to-activation' || recipientId.trim().length >= 4);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canTransfer) return;
    onInternalTransfer(parsedAmount, mode, recipientId.trim().toUpperCase());
    setRecipientId('');
  };

  return (
    <div className="max-w-2xl bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-5">
      <div className="flex items-center gap-2">
        <ArrowLeftRight className="w-4 h-4 text-[var(--sv-accent-text)]" />
        <h2 className="text-sm font-semibold text-[var(--sv-text-primary)]">Wallet Transfer</h2>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
            Income → Activation Wallet
          </div>
          <div className="text-[11px] text-[var(--sv-text-muted)] mt-1">
            Available Income:{' '}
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
            Activation Balance:{' '}
            <span className="font-mono-tabular font-semibold text-sky-700 dark:text-sky-400">
              {formatUsd(activationWallet)}
            </span>
          </div>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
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
      </form>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*                             TRANSACTIONS VIEW                              */
/* -------------------------------------------------------------------------- */
interface TransactionsViewProps {
  state: MemberState;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({ state }) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'All' | TransactionType>('All');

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
    'Withdrawal',
    'Transfer',
  ];

  return (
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
    </div>
  );
};
