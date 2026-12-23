import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { DisplayCurrency, formatCurrencyAmount } from '../currency/CurrencyContext';
import { MemberState, TransactionRecord } from '../types/dashboard';
import { BASE_SLV_USD_RATE, getEffectiveVipPerks } from './vipMilestones';

export type TaxPeriodMode = 'all' | 'ytd' | 'calendar-year' | 'india-fy' | 'custom';

export type TaxJurisdictionPreset = 'standard' | 'india-vda' | 'us-summary' | 'custom';

export type TaxCostBasisMethod = 'zero-bonus' | 'parity-reference';

export type TaxCategory =
  | 'Capital Gain'
  | 'Staking Yield'
  | 'Referral Commission'
  | 'SLV Reward'
  | 'Deposit'
  | 'Withdrawal'
  | 'Internal Transfer'
  | 'Account Activation';

export interface TaxReportOptions {
  periodMode: TaxPeriodMode;
  selectedYear: number;
  customFrom: string;
  customTo: string;
  jurisdiction: TaxJurisdictionPreset;
  costBasisMethod: TaxCostBasisMethod;
  capitalGainsRatePercent: number;
  ordinaryIncomeRatePercent: number;
  includeUnrealizedSlv: boolean;
  includeNonTaxableFlows: boolean;
  reportCurrency?: DisplayCurrency;
  usdToInrRate?: number;
  fxRate?: number;
}

export interface TaxLedgerRow {
  id: string;
  date: string;
  parsedTimestamp: number | null;
  source: 'Transaction' | 'Payout' | 'Withdrawal';
  category: TaxCategory;
  taxTreatment: string;
  description: string;
  originalAmount: number;
  currency: 'USD' | 'SLV';
  proceedsUsd: number;
  costBasisUsd: number;
  taxableAmountUsd: number;
  status: string;
  txHash?: string;
}

export interface TaxCategorySummary {
  category: 'Capital Gains (SLV Swaps & Dispositions)' | 'Staking Yield (USD & SLV Rewards)' | 'Referral Commissions (L1–L5)';
  shortLabel: 'Capital Gains' | 'Staking Yield' | 'Referral Commissions';
  grossUsd: number;
  costBasisUsd: number;
  netTaxableUsd: number;
  taxRatePercent: number;
  estimatedTaxUsd: number;
  eventCount: number;
}

export interface TaxReportData {
  reportId: string;
  generatedAtIso: string;
  generatedAtDisplay: string;
  periodLabel: string;
  jurisdictionLabel: string;
  costBasisLabel: string;
  currency: DisplayCurrency;
  usdToInrRate: number;
  member: {
    fullName: string;
    memberId: string;
    email: string;
    country: string;
    kycStatus: string;
    kycTier: string;
    accountStatus: string;
    vipTier: string;
  };
  totals: {
    capitalGainsGrossUsd: number;
    capitalGainsCostBasisUsd: number;
    capitalGainsNetUsd: number;
    stakingYieldUsd: number;
    stakingYieldSlvUnits: number;
    stakingYieldSlvUsdEq: number;
    unrealizedSlvBalanceUnits: number;
    unrealizedSlvUsdEq: number;
    referralCommissionsUsd: number;
    totalReportableEarningsUsd: number;
    totalTaxableIncomeUsd: number;
    estimatedCapitalGainsTaxUsd: number;
    estimatedOrdinaryTaxUsd: number;
    estimatedTotalTaxUsd: number;
    totalDepositedUsd: number;
    totalWithdrawnUsd: number;
    totalPendingWithdrawalsUsd: number;
    totalActivePrincipalUsd: number;
    accruedUnclaimedUsd: number;
  };
  categorySummaries: TaxCategorySummary[];
  levelBreakdown: Array<{ level: string; rateNote: string; amountUsd: number; sharePercent: number }>;
  rows: TaxLedgerRow[];
  options: TaxReportOptions;
}

export const JURISDICTION_PRESETS: Record<
  TaxJurisdictionPreset,
  {
    label: string;
    subtitle: string;
    capitalGainsRate: number;
    ordinaryIncomeRate: number;
    defaultPeriodMode: TaxPeriodMode;
  }
> = {
  standard: {
    label: 'Global Standard (USD)',
    subtitle: 'Calendar year summary with separate capital & income rates',
    capitalGainsRate: 15,
    ordinaryIncomeRate: 20,
    defaultPeriodMode: 'all',
  },
  'india-vda': {
    label: 'India VDA (FY Apr–Mar)',
    subtitle: 'Section 115BBH style 30% flat virtual digital asset estimate',
    capitalGainsRate: 30,
    ordinaryIncomeRate: 30,
    defaultPeriodMode: 'india-fy',
  },
  'us-summary': {
    label: 'US 1099 / 8949 Summary',
    subtitle: 'Short-term capital gains & ordinary yield income summary',
    capitalGainsRate: 22,
    ordinaryIncomeRate: 24,
    defaultPeriodMode: 'calendar-year',
  },
  custom: {
    label: 'Custom Tax Rates',
    subtitle: 'Specify custom capital gains and ordinary income percentages',
    capitalGainsRate: 15,
    ordinaryIncomeRate: 20,
    defaultPeriodMode: 'ytd',
  },
};

export function parseReportDate(raw: string | undefined): Date | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const direct = new Date(trimmed);
  if (!Number.isNaN(direct.getTime())) return direct;
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    const dt = new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
    if (!Number.isNaN(dt.getTime())) return dt;
  }
  return null;
}

export function getAvailableTaxYears(state: MemberState): number[] {
  const years = new Set<number>([new Date().getFullYear()]);
  const collect = (dateStr?: string) => {
    const d = parseReportDate(dateStr);
    if (d && d.getFullYear() >= 2020 && d.getFullYear() <= 2100) {
      years.add(d.getFullYear());
    }
  };
  state.transactions.forEach((t) => collect(t.date));
  state.payouts.forEach((p) => collect(p.date));
  state.withdrawals.forEach((w) => collect(w.date));
  state.activeStakes.forEach((s) => collect(s.startDate));
  return Array.from(years).sort((a, b) => b - a);
}

function getDateWindow(options: TaxReportOptions): {
  start: Date | null;
  end: Date | null;
  label: string;
} {
  const now = new Date();
  if (options.periodMode === 'all') {
    return { start: null, end: null, label: 'All Recorded History' };
  }
  if (options.periodMode === 'ytd') {
    const start = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    return {
      start,
      end,
      label: `YTD ${now.getFullYear()} (Jan 01 – ${now.toLocaleDateString('en-US', {
        month: 'short',
        day: '2-digit',
        year: 'numeric',
      })})`,
    };
  }
  if (options.periodMode === 'calendar-year') {
    const y = options.selectedYear || now.getFullYear();
    return {
      start: new Date(y, 0, 1, 0, 0, 0, 0),
      end: new Date(y, 11, 31, 23, 59, 59, 999),
      label: `Calendar Year ${y} (Jan 01 – Dec 31, ${y})`,
    };
  }
  if (options.periodMode === 'india-fy') {
    const fyStartYear = options.selectedYear || now.getFullYear();
    const fyEndYear = fyStartYear + 1;
    return {
      start: new Date(fyStartYear, 3, 1, 0, 0, 0, 0),
      end: new Date(fyEndYear, 2, 31, 23, 59, 59, 999),
      label: `India FY ${fyStartYear}-${String(fyEndYear).slice(-2)} (Apr 01, ${fyStartYear} – Mar 31, ${fyEndYear})`,
    };
  }
  const from = parseReportDate(options.customFrom);
  const to = parseReportDate(options.customTo);
  if (from) from.setHours(0, 0, 0, 0);
  if (to) to.setHours(23, 59, 59, 999);
  const fromLabel = from
    ? from.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })
    : 'Start';
  const toLabel = to
    ? to.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })
    : 'Present';
  return {
    start: from,
    end: to,
    label: `${fromLabel} – ${toLabel}`,
  };
}

function isWithinWindow(date: Date | null, start: Date | null, end: Date | null): boolean {
  if (!start && !end) return true;
  if (!date) return false;
  if (start && date < start) return false;
  if (end && date > end) return false;
  return true;
}

function extractSlvSwapUnits(tx: TransactionRecord): number {
  const desc = tx.description || '';
  const match = /(\d+(?:\.\d+)?)\s*SLV/i.exec(desc);
  if (match) {
    const parsed = parseFloat(match[1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return 0;
}

function isReferralDescription(text: string): boolean {
  return /\b(referral|commission|downline|level\s*[1-5]|l[1-5]\b|upline|network bonus)/i.test(text);
}

function isSlvSwapTransaction(tx: TransactionRecord): boolean {
  const d = (tx.description || '').toLowerCase();
  return (
    d.includes('swap') &&
    d.includes('slv') &&
    tx.currency === 'USD'
  );
}

function isVaultCloseOrCapitalGain(tx: TransactionRecord): boolean {
  const d = (tx.description || '').toLowerCase();
  return isSlvSwapTransaction(tx) || (d.includes('capital gain') || d.includes('bonus payout'));
}

function round2(n: number): number {
  return Number((Number.isFinite(n) ? n : 0).toFixed(2));
}

function fmtMoneyReport(
  usdAmount: number,
  currency: DisplayCurrency,
  rate: number,
  asciiCode = false
): string {
  const val = currency === 'USD' ? round2(usdAmount) : round2(usdAmount * rate);
  return formatCurrencyAmount(val, currency, {
    decimals: currency === 'JPY' ? 0 : 2,
    asciiCode,
  });
}

function toReportNumber(usdAmount: number, currency: DisplayCurrency, rate: number): number {
  return currency === 'USD' ? round2(usdAmount) : round2(usdAmount * rate);
}

function csvSafeCell(val: string | number | undefined | null): string {
  const str = String(val ?? '');
  const trimmed = str.replace(/\r?\n/g, ' ');
  // Guard against spreadsheet formula injection
  const neutralized = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  if (/[",]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function buildTaxReport(state: MemberState, options: TaxReportOptions): TaxReportData {
  const vipPerks = getEffectiveVipPerks(state.totalStaked);
  const window = getDateWindow(options);
  const now = new Date();
  const reportId = `SV-TAX-${state.profile.memberId || 'MEM'}-${now.getFullYear()}${String(
    now.getMonth() + 1
  ).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${Math.random()
    .toString(36)
    .slice(2, 6)
    .toUpperCase()}`;

  const rows: TaxLedgerRow[] = [];

  let capitalGainsGrossUsd = 0;
  let capitalGainsCostBasisUsd = 0;
  let capitalGainsCount = 0;

  let stakingYieldUsd = 0;
  let stakingYieldSlvUnits = 0;
  let stakingYieldSlvUsdEq = 0;
  let stakingYieldCount = 0;

  let referralFromLedgerUsd = 0;
  let referralCount = 0;

  let totalDepositedUsd = 0;
  let totalWithdrawnUsd = 0;
  let totalPendingWithdrawalsUsd = 0;

  // Deduplicate payout-vs-transaction overlap by tracking seen signature
  const seenReferralKeys = new Set<string>();
  const seenStakingPayoutKeys = new Set<string>();

  for (const tx of state.transactions) {
    const dt = parseReportDate(tx.date);
    if (!isWithinWindow(dt, window.start, window.end)) continue;

    const isRejected = tx.status === 'Rejected';
    const desc = tx.description || '';
    const amount = Number(tx.amount || 0);

    if (isVaultCloseOrCapitalGain(tx) && !isRejected) {
      const swappedSlv = extractSlvSwapUnits(tx);
      const proceeds = round2(tx.currency === 'USD' ? amount : amount * vipPerks.effectiveSlvRateUsd);
      const basis =
        options.costBasisMethod === 'parity-reference' && swappedSlv > 0
          ? round2(swappedSlv * BASE_SLV_USD_RATE)
          : 0;
      const netGain = round2(Math.max(0, proceeds - basis));

      capitalGainsGrossUsd += proceeds;
      capitalGainsCostBasisUsd += basis;
      capitalGainsCount += 1;

      rows.push({
        id: tx.id,
        date: tx.date,
        parsedTimestamp: dt ? dt.getTime() : null,
        source: 'Transaction',
        category: 'Capital Gain',
        taxTreatment:
          options.costBasisMethod === 'parity-reference'
            ? 'Short-Term Gain (VIP Swap Bonus)'
            : 'Short-Term Gain (Zero-Basis Earned SLV)',
        description: desc,
        originalAmount: amount,
        currency: tx.currency,
        proceedsUsd: proceeds,
        costBasisUsd: basis,
        taxableAmountUsd: netGain,
        status: tx.status,
        txHash: tx.txHash,
      });
      continue;
    }

    if (tx.type === 'SLV Credit' && !isRejected) {
      const usdEq = round2(tx.currency === 'SLV' ? amount * BASE_SLV_USD_RATE : amount);
      const isRef = isReferralDescription(desc);
      if (isRef) {
        referralFromLedgerUsd += usdEq;
        referralCount += 1;
        seenReferralKeys.add(`${tx.date}:${usdEq.toFixed(2)}`);
      } else {
        stakingYieldSlvUnits += tx.currency === 'SLV' ? amount : 0;
        stakingYieldSlvUsdEq += usdEq;
        stakingYieldCount += 1;
      }

      rows.push({
        id: tx.id,
        date: tx.date,
        parsedTimestamp: dt ? dt.getTime() : null,
        source: 'Transaction',
        category: isRef ? 'Referral Commission' : 'SLV Reward',
        taxTreatment: `Ordinary Income (FMV @ $${BASE_SLV_USD_RATE.toFixed(2)}/SLV)`,
        description: desc,
        originalAmount: amount,
        currency: tx.currency,
        proceedsUsd: usdEq,
        costBasisUsd: 0,
        taxableAmountUsd: usdEq,
        status: tx.status,
        txHash: tx.txHash,
      });
      continue;
    }

    if (tx.type === 'Payout' && !isRejected) {
      const usdEq = round2(tx.currency === 'SLV' ? amount * BASE_SLV_USD_RATE : amount);
      const key = `${tx.date}:${usdEq.toFixed(2)}`;
      if (isReferralDescription(desc)) {
        referralFromLedgerUsd += usdEq;
        referralCount += 1;
        seenReferralKeys.add(key);
        rows.push({
          id: tx.id,
          date: tx.date,
          parsedTimestamp: dt ? dt.getTime() : null,
          source: 'Transaction',
          category: 'Referral Commission',
          taxTreatment: 'Ordinary Network Income',
          description: desc,
          originalAmount: amount,
          currency: tx.currency,
          proceedsUsd: usdEq,
          costBasisUsd: 0,
          taxableAmountUsd: usdEq,
          status: tx.status,
          txHash: tx.txHash,
        });
      } else {
        stakingYieldUsd += usdEq;
        stakingYieldCount += 1;
        seenStakingPayoutKeys.add(key);
        rows.push({
          id: tx.id,
          date: tx.date,
          parsedTimestamp: dt ? dt.getTime() : null,
          source: 'Transaction',
          category: 'Staking Yield',
          taxTreatment: 'Ordinary Staking Income',
          description: desc,
          originalAmount: amount,
          currency: tx.currency,
          proceedsUsd: usdEq,
          costBasisUsd: 0,
          taxableAmountUsd: usdEq,
          status: tx.status,
          txHash: tx.txHash,
        });
      }
      continue;
    }

    if (tx.type === 'Deposit' && !isRejected) {
      totalDepositedUsd += tx.currency === 'USD' ? amount : amount * BASE_SLV_USD_RATE;
      if (options.includeNonTaxableFlows) {
        rows.push({
          id: tx.id,
          date: tx.date,
          parsedTimestamp: dt ? dt.getTime() : null,
          source: 'Transaction',
          category: 'Deposit',
          taxTreatment: 'Non-Taxable Cost Basis Inflow',
          description: desc,
          originalAmount: amount,
          currency: tx.currency,
          proceedsUsd: round2(tx.currency === 'USD' ? amount : amount * BASE_SLV_USD_RATE),
          costBasisUsd: round2(tx.currency === 'USD' ? amount : amount * BASE_SLV_USD_RATE),
          taxableAmountUsd: 0,
          status: tx.status,
          txHash: tx.txHash,
        });
      }
      continue;
    }

    if (tx.type === 'Withdrawal' && !isRejected) {
      const usdVal = round2(tx.currency === 'USD' ? amount : amount * BASE_SLV_USD_RATE);
      if (tx.status === 'Completed') {
        totalWithdrawnUsd += usdVal;
      } else {
        totalPendingWithdrawalsUsd += usdVal;
      }
      if (options.includeNonTaxableFlows) {
        rows.push({
          id: tx.id,
          date: tx.date,
          parsedTimestamp: dt ? dt.getTime() : null,
          source: 'Transaction',
          category: 'Withdrawal',
          taxTreatment: 'Liquidity Outflow (Audit Trail)',
          description: desc,
          originalAmount: amount,
          currency: tx.currency,
          proceedsUsd: usdVal,
          costBasisUsd: usdVal,
          taxableAmountUsd: 0,
          status: tx.status,
          txHash: tx.txHash,
        });
      }
      continue;
    }

    if (options.includeNonTaxableFlows) {
      const isActivation = tx.type === 'Activation';
      const usdVal = round2(tx.currency === 'USD' ? amount : amount * BASE_SLV_USD_RATE);
      rows.push({
        id: tx.id,
        date: tx.date,
        parsedTimestamp: dt ? dt.getTime() : null,
        source: 'Transaction',
        category: isActivation ? 'Account Activation' : 'Internal Transfer',
        taxTreatment: isActivation ? 'Platform Fee / Expense Basis' : 'Non-Taxable Wallet Transfer',
        description: desc,
        originalAmount: amount,
        currency: tx.currency,
        proceedsUsd: usdVal,
        costBasisUsd: usdVal,
        taxableAmountUsd: 0,
        status: tx.status,
        txHash: tx.txHash,
      });
    }
  }

  // Include any payout records not already captured inside transactions
  for (const p of state.payouts) {
    if (p.status === 'Rejected') continue;
    const dt = parseReportDate(p.date);
    if (!isWithinWindow(dt, window.start, window.end)) continue;

    const amt = round2(Number(p.amount || 0));
    const key = `${p.date}:${amt.toFixed(2)}`;
    const isRef = isReferralDescription(p.type || '');

    if (isRef && seenReferralKeys.has(key)) continue;
    if (!isRef && seenStakingPayoutKeys.has(key)) continue;

    if (isRef) {
      referralFromLedgerUsd += amt;
      referralCount += 1;
    } else {
      stakingYieldUsd += amt;
      stakingYieldCount += 1;
    }

    rows.push({
      id: p.id,
      date: p.date,
      parsedTimestamp: dt ? dt.getTime() : null,
      source: 'Payout',
      category: isRef ? 'Referral Commission' : 'Staking Yield',
      taxTreatment: isRef ? 'Ordinary Network Income' : 'Ordinary Staking Income',
      description: p.type || (isRef ? 'Referral Commission Payout' : 'Staking Yield Payout'),
      originalAmount: amt,
      currency: 'USD',
      proceedsUsd: amt,
      costBasisUsd: 0,
      taxableAmountUsd: amt,
      status: p.status,
    });
  }

  // Reconcile Referral Commission total against member levelEarning when viewing All Time
  const lb = state.levelEarningsBreakdown || { l1: 0, l2: 0, l3: 0, l4: 0, l5: 0 };
  const breakdownSum = round2(lb.l1 + lb.l2 + lb.l3 + lb.l4 + lb.l5);
  const referralCommissionsUsd =
    options.periodMode === 'all'
      ? round2(Math.max(referralFromLedgerUsd, state.levelEarning || 0, breakdownSum))
      : round2(referralFromLedgerUsd);

  if (options.periodMode === 'all' && referralCommissionsUsd > referralFromLedgerUsd + 0.01) {
    const gap = round2(referralCommissionsUsd - referralFromLedgerUsd);
    rows.push({
      id: 'REF-SUMMARY-ADJ',
      date: now.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }),
      parsedTimestamp: now.getTime(),
      source: 'Payout',
      category: 'Referral Commission',
      taxTreatment: 'Ordinary Network Income (L1–L5 Ledger Balance)',
      description: 'Cumulative L1–L5 Referral Commissions (Account Reconciliation)',
      originalAmount: gap,
      currency: 'USD',
      proceedsUsd: gap,
      costBasisUsd: 0,
      taxableAmountUsd: gap,
      status: 'Completed',
    });
    referralCount += 1;
  }

  // Check active stakes for accrued/unrealized profit
  const totalActivePrincipalUsd = round2(
    state.activeStakes
      .filter((s) => s.status === 'Running' && !s.planName.toUpperCase().includes('SLV'))
      .reduce((acc, s) => acc + Number(s.principal || 0), 0)
  );
  const accruedUnclaimedUsd = round2(
    state.activeStakes
      .filter((s) => s.status === 'Running' && !s.planName.toUpperCase().includes('SLV'))
      .reduce((acc, s) => acc + Number(s.accruedProfit || 0), 0)
  );

  // Unrealized SLV valuation (displayed separately; optionally added to estimate)
  const unrealizedSlvBalanceUnits = Number((state.slvBalance || 0).toFixed(4));
  const unrealizedSlvUsdEq = round2(unrealizedSlvBalanceUnits * BASE_SLV_USD_RATE);

  // Reconcile All Time staking yield with state.totalEarning minus referrals when payouts weren't individually logged
  let combinedStakingYieldUsd = round2(stakingYieldUsd + stakingYieldSlvUsdEq);
  if (options.periodMode === 'all') {
    const impliedStakingFromTotal = round2(
      Math.max(0, (state.totalEarning || 0) - referralCommissionsUsd)
    );
    if (impliedStakingFromTotal > combinedStakingYieldUsd + 0.01) {
      const gap = round2(impliedStakingFromTotal - combinedStakingYieldUsd);
      stakingYieldUsd = round2(stakingYieldUsd + gap);
      combinedStakingYieldUsd = round2(stakingYieldUsd + stakingYieldSlvUsdEq);
      stakingYieldCount += 1;
      rows.push({
        id: 'YIELD-SUMMARY-ADJ',
        date: now.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }),
        parsedTimestamp: now.getTime(),
        source: 'Payout',
        category: 'Staking Yield',
        taxTreatment: 'Ordinary Staking Income (Account Reconciliation)',
        description: 'Cumulative Realized Staking Yield (Account Balance Reconciliation)',
        originalAmount: gap,
        currency: 'USD',
        proceedsUsd: gap,
        costBasisUsd: 0,
        taxableAmountUsd: gap,
        status: 'Completed',
      });
    }
  }

  const capitalGainsNetUsd = round2(
    Math.max(0, capitalGainsGrossUsd - capitalGainsCostBasisUsd)
  );
  const includedUnrealizedUsd = options.includeUnrealizedSlv ? unrealizedSlvUsdEq : 0;

  const cgRate = Math.max(0, Math.min(100, Number(options.capitalGainsRatePercent || 0)));
  const ordRate = Math.max(0, Math.min(100, Number(options.ordinaryIncomeRatePercent || 0)));

  const totalCapitalBaseUsd = round2(capitalGainsNetUsd + includedUnrealizedUsd);
  const totalOrdinaryBaseUsd = round2(combinedStakingYieldUsd + referralCommissionsUsd);
  const totalReportableEarningsUsd = round2(
    capitalGainsGrossUsd + combinedStakingYieldUsd + referralCommissionsUsd + includedUnrealizedUsd
  );
  const totalTaxableIncomeUsd = round2(totalCapitalBaseUsd + totalOrdinaryBaseUsd);

  const estimatedCapitalGainsTaxUsd = round2((totalCapitalBaseUsd * cgRate) / 100);
  const estimatedStakingTaxUsd = round2((combinedStakingYieldUsd * ordRate) / 100);
  const estimatedReferralTaxUsd = round2((referralCommissionsUsd * ordRate) / 100);
  const estimatedOrdinaryTaxUsd = round2(estimatedStakingTaxUsd + estimatedReferralTaxUsd);
  const estimatedTotalTaxUsd = round2(estimatedCapitalGainsTaxUsd + estimatedOrdinaryTaxUsd);

  const categorySummaries: TaxCategorySummary[] = [
    {
      category: 'Capital Gains (SLV Swaps & Dispositions)',
      shortLabel: 'Capital Gains',
      grossUsd: round2(capitalGainsGrossUsd + includedUnrealizedUsd),
      costBasisUsd: round2(capitalGainsCostBasisUsd),
      netTaxableUsd: totalCapitalBaseUsd,
      taxRatePercent: cgRate,
      estimatedTaxUsd: estimatedCapitalGainsTaxUsd,
      eventCount: capitalGainsCount + (options.includeUnrealizedSlv && unrealizedSlvBalanceUnits > 0 ? 1 : 0),
    },
    {
      category: 'Staking Yield (USD & SLV Rewards)',
      shortLabel: 'Staking Yield',
      grossUsd: combinedStakingYieldUsd,
      costBasisUsd: 0,
      netTaxableUsd: combinedStakingYieldUsd,
      taxRatePercent: ordRate,
      estimatedTaxUsd: estimatedStakingTaxUsd,
      eventCount: stakingYieldCount,
    },
    {
      category: 'Referral Commissions (L1–L5)',
      shortLabel: 'Referral Commissions',
      grossUsd: referralCommissionsUsd,
      costBasisUsd: 0,
      netTaxableUsd: referralCommissionsUsd,
      taxRatePercent: ordRate,
      estimatedTaxUsd: estimatedReferralTaxUsd,
      eventCount: referralCount,
    },
  ];

  const shareDenom = Math.max(breakdownSum, referralCommissionsUsd, 1);
  const levelBreakdown = [
    { level: 'Level 1 (Direct)', rateNote: 'Direct sponsor tier', amountUsd: round2(lb.l1), sharePercent: round2((lb.l1 / shareDenom) * 100) },
    { level: 'Level 2', rateNote: 'Second-tier downline', amountUsd: round2(lb.l2), sharePercent: round2((lb.l2 / shareDenom) * 100) },
    { level: 'Level 3', rateNote: 'Third-tier downline', amountUsd: round2(lb.l3), sharePercent: round2((lb.l3 / shareDenom) * 100) },
    { level: 'Level 4', rateNote: 'Fourth-tier downline', amountUsd: round2(lb.l4), sharePercent: round2((lb.l4 / shareDenom) * 100) },
    { level: 'Level 5', rateNote: 'Fifth-tier downline', amountUsd: round2(lb.l5), sharePercent: round2((lb.l5 / shareDenom) * 100) },
  ];

  rows.sort((a, b) => (b.parsedTimestamp || 0) - (a.parsedTimestamp || 0));

  const reportCurrency: DisplayCurrency =
    options.reportCurrency === 'EUR' ||
    options.reportCurrency === 'GBP' ||
    options.reportCurrency === 'JPY' ||
    options.reportCurrency === 'INR'
      ? options.reportCurrency
      : 'USD';
  const usdToInrRate =
    reportCurrency === 'INR'
      ? typeof options.usdToInrRate === 'number' &&
        Number.isFinite(options.usdToInrRate) &&
        options.usdToInrRate > 40 &&
        options.usdToInrRate < 250
        ? Number(options.usdToInrRate.toFixed(2))
        : 84.5
      : typeof options.fxRate === 'number' && Number.isFinite(options.fxRate) && options.fxRate > 0
      ? Number(options.fxRate.toFixed(reportCurrency === 'JPY' ? 2 : 4))
      : 1;

  return {
    reportId,
    generatedAtIso: now.toISOString(),
    generatedAtDisplay: now.toLocaleString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
    periodLabel: window.label,
    jurisdictionLabel: JURISDICTION_PRESETS[options.jurisdiction].label,
    costBasisLabel:
      options.costBasisMethod === 'parity-reference'
        ? `Base Parity Reference ($${BASE_SLV_USD_RATE.toFixed(2)}/SLV)`
        : 'Zero-Basis for Earned Token Rewards',
    currency: reportCurrency,
    usdToInrRate,
    member: {
      fullName: state.profile.fullName || 'Solis Vault Member',
      memberId: state.profile.memberId || 'N/A',
      email: state.profile.email || 'N/A',
      country: state.profile.country || 'Not Specified',
      kycStatus: state.kycStatus,
      kycTier: state.kycTier || 'Standard',
      accountStatus: state.accountStatus,
      vipTier: vipPerks.tierLabel,
    },
    totals: {
      capitalGainsGrossUsd: round2(capitalGainsGrossUsd),
      capitalGainsCostBasisUsd: round2(capitalGainsCostBasisUsd),
      capitalGainsNetUsd,
      stakingYieldUsd: round2(stakingYieldUsd),
      stakingYieldSlvUnits: Number(stakingYieldSlvUnits.toFixed(4)),
      stakingYieldSlvUsdEq: round2(stakingYieldSlvUsdEq),
      unrealizedSlvBalanceUnits,
      unrealizedSlvUsdEq,
      referralCommissionsUsd,
      totalReportableEarningsUsd,
      totalTaxableIncomeUsd,
      estimatedCapitalGainsTaxUsd,
      estimatedOrdinaryTaxUsd,
      estimatedTotalTaxUsd,
      totalDepositedUsd: round2(totalDepositedUsd),
      totalWithdrawnUsd: round2(totalWithdrawnUsd),
      totalPendingWithdrawalsUsd: round2(totalPendingWithdrawalsUsd),
      totalActivePrincipalUsd,
      accruedUnclaimedUsd,
    },
    categorySummaries,
    levelBreakdown,
    rows,
    options,
  };
}

export function exportTaxReportCsv(report: TaxReportData): string {
  const cur = report.currency;
  const fx = report.usdToInrRate;
  const lines: string[] = [];

  lines.push('SOLIS VAULT CRM - TAX & EARNINGS COMPLIANCE STATEMENT');
  lines.push(`Report ID,${csvSafeCell(report.reportId)}`);
  lines.push(`Generated At,${csvSafeCell(report.generatedAtDisplay)}`);
  lines.push(`Reporting Period,${csvSafeCell(report.periodLabel)}`);
  lines.push(`Reporting Currency,${cur}`);
  if (cur !== 'USD') {
    lines.push(`FX Conversion Rate,1 USD = ${fx.toFixed(cur === 'EUR' || cur === 'GBP' ? 4 : 2)} ${cur}`);
  }
  lines.push(`Jurisdiction Basis,${csvSafeCell(report.jurisdictionLabel)}`);
  lines.push(`Cost Basis Method,${csvSafeCell(report.costBasisLabel)}`);
  lines.push(`Member Name,${csvSafeCell(report.member.fullName)}`);
  lines.push(`Member ID,${csvSafeCell(report.member.memberId)}`);
  lines.push(`Email,${csvSafeCell(report.member.email)}`);
  lines.push(`Country,${csvSafeCell(report.member.country)}`);
  lines.push(`KYC Status,${csvSafeCell(`${report.member.kycStatus} (${report.member.kycTier})`)}`);
  lines.push(`VIP Tier,${csvSafeCell(report.member.vipTier)}`);
  lines.push('');

  lines.push(`SECTION 1: TAX & EARNINGS CATEGORY SUMMARY (${cur})`);
  lines.push(`Category,Events,Gross ${cur},Cost Basis ${cur},Net Taxable ${cur},Tax Rate %,Estimated Tax ${cur}`);
  for (const s of report.categorySummaries) {
    lines.push(
      [
        csvSafeCell(s.category),
        s.eventCount,
        toReportNumber(s.grossUsd, cur, fx).toFixed(2),
        toReportNumber(s.costBasisUsd, cur, fx).toFixed(2),
        toReportNumber(s.netTaxableUsd, cur, fx).toFixed(2),
        `${s.taxRatePercent.toFixed(2)}%`,
        toReportNumber(s.estimatedTaxUsd, cur, fx).toFixed(2),
      ].join(',')
    );
  }
  lines.push(
    [
      'TOTAL REPORTABLE / TAXABLE',
      report.rows.filter((r) => r.taxableAmountUsd > 0).length,
      toReportNumber(report.totals.totalReportableEarningsUsd, cur, fx).toFixed(2),
      toReportNumber(report.totals.capitalGainsCostBasisUsd, cur, fx).toFixed(2),
      toReportNumber(report.totals.totalTaxableIncomeUsd, cur, fx).toFixed(2),
      '-',
      toReportNumber(report.totals.estimatedTotalTaxUsd, cur, fx).toFixed(2),
    ].join(',')
  );
  lines.push('');

  lines.push(`SECTION 2: SUPPLEMENTAL FLOWS & UNREALIZED POSITION NOTES (${cur})`);
  lines.push('Metric,Value');
  lines.push(`Total Deposited (Inflow),${toReportNumber(report.totals.totalDepositedUsd, cur, fx).toFixed(2)}`);
  lines.push(`Total Completed Withdrawals,${toReportNumber(report.totals.totalWithdrawnUsd, cur, fx).toFixed(2)}`);
  lines.push(`Pending Withdrawals,${toReportNumber(report.totals.totalPendingWithdrawalsUsd, cur, fx).toFixed(2)}`);
  lines.push(`Active USD Staking Principal,${toReportNumber(report.totals.totalActivePrincipalUsd, cur, fx).toFixed(2)}`);
  lines.push(`Accrued Unclaimed Vault Yield,${toReportNumber(report.totals.accruedUnclaimedUsd, cur, fx).toFixed(2)}`);
  lines.push(
    `Current SLV Holdings (Units),${report.totals.unrealizedSlvBalanceUnits.toFixed(4)}`
  );
  lines.push(
    `Current SLV Indicative Value (${cur} @ $${BASE_SLV_USD_RATE.toFixed(2)}/SLV),${toReportNumber(report.totals.unrealizedSlvUsdEq, cur, fx).toFixed(2)}`
  );
  lines.push(
    `Include Unrealized SLV in Tax Total,${report.options.includeUnrealizedSlv ? 'Yes' : 'No'}`
  );
  lines.push('');

  lines.push('SECTION 3: L1-L5 REFERRAL COMMISSION BREAKDOWN');
  lines.push(`Tier,Notes,Commission ${cur},Share %`);
  for (const lvl of report.levelBreakdown) {
    lines.push(
      [
        csvSafeCell(lvl.level),
        csvSafeCell(lvl.rateNote),
        toReportNumber(lvl.amountUsd, cur, fx).toFixed(2),
        `${lvl.sharePercent.toFixed(2)}%`,
      ].join(',')
    );
  }
  lines.push('');

  lines.push('SECTION 4: ITEMIZED TAX & EARNINGS LEDGER');
  lines.push(
    `ID,Date,Source,Category,Tax Treatment,Description,Original Amount,Currency,Proceeds ${cur},Cost Basis ${cur},Taxable ${cur},Status,Reference Hash`
  );
  for (const row of report.rows) {
    lines.push(
      [
        csvSafeCell(row.id),
        csvSafeCell(row.date),
        csvSafeCell(row.source),
        csvSafeCell(row.category),
        csvSafeCell(row.taxTreatment),
        csvSafeCell(row.description),
        row.originalAmount.toFixed(row.currency === 'SLV' ? 4 : 2),
        row.currency,
        toReportNumber(row.proceedsUsd, cur, fx).toFixed(2),
        toReportNumber(row.costBasisUsd, cur, fx).toFixed(2),
        toReportNumber(row.taxableAmountUsd, cur, fx).toFixed(2),
        csvSafeCell(row.status),
        csvSafeCell(row.txHash || ''),
      ].join(',')
    );
  }
  lines.push('');
  lines.push(
    'DISCLAIMER,"This statement is auto-generated from recorded Solis Vault CRM ledger entries for informational compliance review. Consult a qualified tax advisor before filing."'
  );

  // Prefix UTF-8 BOM so Excel/Sheets render currency symbols cleanly
  const csvContent = `\uFEFF${lines.join('\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const safePeriod = report.periodLabel.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32);
  const filename = `solis-vault-tax-report-${cur.toLowerCase()}-${report.member.memberId}-${safePeriod}.csv`;
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return filename;
}

export function exportTaxReportPdf(report: TaxReportData): string {
  const cur = report.currency;
  const fx = report.usdToInrRate;
  // jsPDF built-in Helvetica lacks non-Latin currency glyphs; use explicit ASCII code when exporting non-USD
  const fmtPdf = (usdVal: number) => fmtMoneyReport(usdVal, cur, fx, cur !== 'USD');

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 38;
  const contentWidth = pageWidth - margin * 2;

  // Brand Header Band
  doc.setFillColor(11, 15, 26); // Obsidian Navy
  doc.rect(0, 0, pageWidth, 88, 'F');
  doc.setFillColor(245, 196, 81); // Solis Gold Accent Hairline
  doc.rect(0, 88, pageWidth, 2.5, 'F');

  doc.setTextColor(245, 196, 81);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('SOLIS VAULT CRM  ·  COMPLIANCE REPORTING', margin, 32);

  doc.setTextColor(248, 250, 252);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('Tax & Earnings Compliance Statement', margin, 56);

  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  const fxNote = cur === 'INR' ? `   |   FX: 1 USD = INR ${fx.toFixed(2)}` : '';
  doc.text(`Period: ${report.periodLabel}   |   Basis: ${report.jurisdictionLabel}${fxNote}`, margin, 74);

  // Right-side Report ID
  doc.setTextColor(203, 213, 225);
  doc.setFont('courier', 'normal');
  doc.setFontSize(8);
  doc.text(report.reportId, pageWidth - margin, 32, { align: 'right' });
  doc.text(`Issued: ${report.generatedAtDisplay}`, pageWidth - margin, 46, { align: 'right' });

  let cursorY = 108;

  // Member & Compliance Metadata Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(margin, cursorY, contentWidth, 62, 5, 5, 'FD');

  const metaCols = [
    { label: 'MEMBER NAME / ID', value: `${report.member.fullName} (${report.member.memberId})`, x: margin + 12, y: cursorY + 20 },
    { label: 'EMAIL & COUNTRY', value: `${report.member.email} · ${report.member.country}`, x: margin + 12, y: cursorY + 47 },
    { label: 'KYC & STATUS', value: `${report.member.kycStatus} (${report.member.kycTier}) · ${report.member.accountStatus}`, x: margin + contentWidth / 2 + 12, y: cursorY + 20 },
    { label: 'VIP / CURRENCY / BASIS', value: `${report.member.vipTier} · ${cur} · ${report.options.costBasisMethod === 'parity-reference' ? 'Parity Ref' : 'Zero-Basis'}`, x: margin + contentWidth / 2 + 12, y: cursorY + 47 },
  ];

  for (const col of metaCols) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(col.label, col.x, col.y - 6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(col.value.slice(0, 48), col.x, col.y + 6);
  }

  cursorY += 78;

  // Executive KPI Strip (4 boxes)
  const kpiGap = 10;
  const kpiWidth = (contentWidth - kpiGap * 3) / 4;
  const kpis = [
    { label: 'CAPITAL GAINS', value: fmtPdf(report.totals.capitalGainsNetUsd), sub: `${report.options.capitalGainsRatePercent}% est. rate` },
    { label: 'STAKING YIELD', value: fmtPdf(report.totals.stakingYieldUsd + report.totals.stakingYieldSlvUsdEq), sub: `${report.totals.stakingYieldSlvUnits.toFixed(2)} SLV incl.` },
    { label: 'REFERRAL INCOME', value: fmtPdf(report.totals.referralCommissionsUsd), sub: 'L1-L5 network' },
    { label: 'EST. TAX LIABILITY', value: fmtPdf(report.totals.estimatedTotalTaxUsd), sub: `On ${fmtPdf(report.totals.totalTaxableIncomeUsd)}` },
  ];

  kpis.forEach((kpi, idx) => {
    const x = margin + idx * (kpiWidth + kpiGap);
    const isHighlight = idx === 3;
    doc.setFillColor(isHighlight ? 254 : 255, isHighlight ? 249 : 255, isHighlight ? 195 : 255);
    doc.setDrawColor(isHighlight ? 217 : 203, isHighlight ? 119 : 213, isHighlight ? 6 : 225);
    doc.roundedRect(x, cursorY, kpiWidth, 54, 4, 4, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(isHighlight ? 133 : 100, isHighlight ? 77 : 116, isHighlight ? 14 : 139);
    doc.text(kpi.label, x + 9, cursorY + 16);

    doc.setFont('courier', 'bold');
    doc.setFontSize(cur === 'INR' ? 9.5 : 11.5);
    doc.setTextColor(15, 23, 42);
    doc.text(kpi.value, x + 9, cursorY + 33);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(71, 85, 105);
    doc.text(kpi.sub, x + 9, cursorY + 46);
  });

  cursorY += 72;

  // Section 1: Category Summary Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`1. Taxable Earnings Summary by Category (${cur})`, margin, cursorY);

  autoTable(doc, {
    startY: cursorY + 8,
    margin: { left: margin, right: margin },
    head: [['Category', 'Events', `Gross (${cur})`, 'Cost Basis', 'Net Taxable', 'Rate', 'Est. Tax']],
    body: [
      ...report.categorySummaries.map((s) => [
        s.category,
        String(s.eventCount),
        fmtPdf(s.grossUsd),
        fmtPdf(s.costBasisUsd),
        fmtPdf(s.netTaxableUsd),
        `${s.taxRatePercent.toFixed(1)}%`,
        fmtPdf(s.estimatedTaxUsd),
      ]),
      [
        'TOTAL REPORTABLE / TAXABLE',
        String(report.rows.filter((r) => r.taxableAmountUsd > 0).length),
        fmtPdf(report.totals.totalReportableEarningsUsd),
        fmtPdf(report.totals.capitalGainsCostBasisUsd),
        fmtPdf(report.totals.totalTaxableIncomeUsd),
        '—',
        fmtPdf(report.totals.estimatedTotalTaxUsd),
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: [15, 23, 42], textColor: [248, 250, 252], fontSize: 7.2, fontStyle: 'bold' },
    bodyStyles: { fontSize: 7.2, textColor: [30, 41, 59], cellPadding: 5 },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right', font: 'courier' },
      3: { halign: 'right', font: 'courier' },
      4: { halign: 'right', font: 'courier' },
      5: { halign: 'right', font: 'courier' },
      6: { halign: 'right', font: 'courier', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.row.index === report.categorySummaries.length) {
        data.cell.styles.fillColor = [241, 245, 249];
        data.cell.styles.fontStyle = 'bold';
      }
    },
  });

  cursorY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? cursorY + 120;
  cursorY += 20;

  // Section 2: Referral Breakdown + Cashflow Reconciliation
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('2. L1-L5 Referral Commission Schedule & Cashflow Summary', margin, cursorY);

  const halfWidth = (contentWidth - 14) / 2;

  autoTable(doc, {
    startY: cursorY + 8,
    margin: { left: margin, right: margin + halfWidth + 14 },
    head: [['Network Level', 'Commission', 'Share']],
    body: report.levelBreakdown.map((l) => [
      l.level,
      fmtPdf(l.amountUsd),
      `${l.sharePercent.toFixed(1)}%`,
    ]),
    theme: 'striped',
    headStyles: { fillColor: [30, 41, 59], textColor: [248, 250, 252], fontSize: 7 },
    bodyStyles: { fontSize: 7.1, cellPadding: 4.5 },
    columnStyles: {
      1: { halign: 'right', font: 'courier' },
      2: { halign: 'right', font: 'courier' },
    },
  });

  const leftFinalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? cursorY + 100;

  autoTable(doc, {
    startY: cursorY + 8,
    margin: { left: margin + halfWidth + 14, right: margin },
    head: [['Compliance Cashflow Metric', 'Value']],
    body: [
      ['Total Deposited (Inflow)', fmtPdf(report.totals.totalDepositedUsd)],
      ['Completed Withdrawals', fmtPdf(report.totals.totalWithdrawnUsd)],
      ['Pending Withdrawals', fmtPdf(report.totals.totalPendingWithdrawalsUsd)],
      ['Active USD Staked Principal', fmtPdf(report.totals.totalActivePrincipalUsd)],
      ['Unclaimed SLV Holdings', `${report.totals.unrealizedSlvBalanceUnits.toFixed(4)} SLV (${fmtPdf(report.totals.unrealizedSlvUsdEq)})`],
    ],
    theme: 'striped',
    headStyles: { fillColor: [30, 41, 59], textColor: [248, 250, 252], fontSize: 7 },
    bodyStyles: { fontSize: 6.9, cellPadding: 4.5 },
    columnStyles: {
      1: { halign: 'right', font: 'courier' },
    },
  });

  const rightFinalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? cursorY + 100;
  cursorY = Math.max(leftFinalY, rightFinalY) + 22;

  if (cursorY > pageHeight - 140) {
    doc.addPage();
    cursorY = 46;
  }

  // Section 3: Itemized Ledger
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`3. Itemized Tax & Earnings Ledger (${report.rows.length} entries)`, margin, cursorY);

  autoTable(doc, {
    startY: cursorY + 8,
    margin: { left: margin, right: margin, bottom: 48 },
    head: [['Date', 'Category', 'Description', `Gross (${cur})`, `Taxable (${cur})`, 'Status']],
    body:
      report.rows.length > 0
        ? report.rows.map((r) => [
            r.date,
            r.category,
            r.description.length > 48 ? `${r.description.slice(0, 45)}...` : r.description,
            fmtPdf(r.proceedsUsd),
            fmtPdf(r.taxableAmountUsd),
            r.status,
          ])
        : [['—', 'No entries', 'No ledger activity recorded in selected period.', fmtPdf(0), fmtPdf(0), '—']],
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42], textColor: [248, 250, 252], fontSize: 6.8 },
    bodyStyles: { fontSize: 6.7, cellPadding: 4, textColor: [30, 41, 59] },
    columnStyles: {
      0: { cellWidth: 62, font: 'courier' },
      1: { cellWidth: 74, fontStyle: 'bold' },
      3: { halign: 'right', cellWidth: 72, font: 'courier' },
      4: { halign: 'right', cellWidth: 72, font: 'courier', fontStyle: 'bold' },
      5: { cellWidth: 50 },
    },
  });

  // Page Footers with Disclaimer
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, pageHeight - 36, pageWidth - margin, pageHeight - 36);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'Informational compliance report generated from Solis Vault CRM ledger records. Verify treatment and final tax liability with a certified tax advisor.',
      margin,
      pageHeight - 24
    );
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - margin, pageHeight - 24, { align: 'right' });
  }

  const safePeriod = report.periodLabel.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32);
  const filename = `solis-vault-tax-report-${cur.toLowerCase()}-${report.member.memberId}-${safePeriod}.pdf`;
  doc.save(filename);
  return filename;
}
