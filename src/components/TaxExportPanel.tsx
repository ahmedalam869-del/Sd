import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Scale,
  X,
} from 'lucide-react';
import {
  CURRENCY_META,
  DisplayCurrency,
  SUPPORTED_CURRENCIES,
  useCurrency,
} from '../currency/CurrencyContext';
import { MemberState } from '../types/dashboard';
import {
  JURISDICTION_PRESETS,
  TaxCostBasisMethod,
  TaxJurisdictionPreset,
  TaxPeriodMode,
  buildTaxReport,
  exportTaxReportCsv,
  exportTaxReportPdf,
  getAvailableTaxYears,
} from '../utils/taxReport';
import { BASE_SLV_USD_RATE } from '../utils/vipMilestones';

interface TaxExportPanelProps {
  state: MemberState;
  onClose: () => void;
}

export const TaxExportPanel: React.FC<TaxExportPanelProps> = ({ state, onClose }) => {
  const { currency: globalCurrency, usdToInr, getRate, formatMoney } = useCurrency();
  const availableYears = useMemo(() => getAvailableTaxYears(state), [state]);
  const currentYear = new Date().getFullYear();

  const [periodMode, setPeriodMode] = useState<TaxPeriodMode>('all');
  const [selectedYear, setSelectedYear] = useState<number>(availableYears[0] || currentYear);
  const [customFrom, setCustomFrom] = useState(`${currentYear}-01-01`);
  const [customTo, setCustomTo] = useState(new Date().toISOString().slice(0, 10));
  const [jurisdiction, setJurisdiction] = useState<TaxJurisdictionPreset>('standard');
  const [reportCurrency, setReportCurrency] = useState<DisplayCurrency>(globalCurrency);
  const [costBasisMethod, setCostBasisMethod] = useState<TaxCostBasisMethod>('zero-bonus');
  const [capitalGainsRate, setCapitalGainsRate] = useState<string>('15');
  const [ordinaryIncomeRate, setOrdinaryIncomeRate] = useState<string>('20');
  const [includeUnrealizedSlv, setIncludeUnrealizedSlv] = useState(false);
  const [includeNonTaxableFlows, setIncludeNonTaxableFlows] = useState(true);
  const [exportFeedback, setExportFeedback] = useState<{ format: 'CSV' | 'PDF'; file: string } | null>(null);

  const fmt = (usdAmount: number) =>
    formatMoney(usdAmount, { currency: reportCurrency });

  const handleJurisdictionChange = (next: TaxJurisdictionPreset) => {
    setJurisdiction(next);
    const preset = JURISDICTION_PRESETS[next];
    if (next !== 'custom') {
      setCapitalGainsRate(String(preset.capitalGainsRate));
      setOrdinaryIncomeRate(String(preset.ordinaryIncomeRate));
      setPeriodMode(preset.defaultPeriodMode);
    }
    if (next === 'india-vda') {
      setReportCurrency('INR');
    }
  };

  const report = useMemo(
    () =>
      buildTaxReport(state, {
        periodMode,
        selectedYear,
        customFrom,
        customTo,
        jurisdiction,
        costBasisMethod,
        capitalGainsRatePercent: parseFloat(capitalGainsRate) || 0,
        ordinaryIncomeRatePercent: parseFloat(ordinaryIncomeRate) || 0,
        includeUnrealizedSlv,
        includeNonTaxableFlows,
        reportCurrency,
        usdToInrRate: usdToInr,
        fxRate: getRate(reportCurrency),
      }),
    [
      state,
      periodMode,
      selectedYear,
      customFrom,
      customTo,
      jurisdiction,
      costBasisMethod,
      capitalGainsRate,
      ordinaryIncomeRate,
      includeUnrealizedSlv,
      includeNonTaxableFlows,
      reportCurrency,
      usdToInr,
      getRate,
    ]
  );

  const handleExportPdf = () => {
    const filename = exportTaxReportPdf(report);
    setExportFeedback({ format: 'PDF', file: filename });
    setTimeout(() => setExportFeedback(null), 5000);
  };

  const handleExportCsv = () => {
    const filename = exportTaxReportCsv(report);
    setExportFeedback({ format: 'CSV', file: filename });
    setTimeout(() => setExportFeedback(null), 5000);
  };

  const periodOptions: Array<{ id: TaxPeriodMode; label: string }> = [
    { id: 'all', label: 'All Time' },
    { id: 'ytd', label: 'YTD' },
    { id: 'calendar-year', label: 'Calendar Year' },
    { id: 'india-fy', label: 'India FY (Apr–Mar)' },
    { id: 'custom', label: 'Custom Range' },
  ];

  return (
    <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 border-b border-[var(--sv-border-subtle)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[var(--sv-accent-soft)] border border-[var(--sv-accent-border)] flex items-center justify-center text-[var(--sv-accent-text)] shrink-0">
            <Scale className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[var(--sv-text-primary)]">
              Tax &amp; Earnings Compliance Export
            </h2>
            <p className="text-[11px] text-[var(--sv-text-muted)]">
              {report.periodLabel} · {report.jurisdictionLabel} · {reportCurrency}
              {reportCurrency !== 'USD'
                ? ` (1 USD = ${CURRENCY_META[reportCurrency].symbol}${getRate(reportCurrency).toFixed(CURRENCY_META[reportCurrency].rateDecimals)})`
                : ''}{' '}
              · {report.rows.length} entries
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Download CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] text-[var(--sv-accent-ink)] text-xs font-bold transition-colors cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Download PDF</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tax export generator"
            className="p-2 rounded-lg border border-transparent hover:border-[var(--sv-border)] text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="p-5 space-y-5">
        {exportFeedback && (
          <div
            role="status"
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              {exportFeedback.format} compliance report downloaded:{' '}
              <span className="font-mono-tabular font-semibold">{exportFeedback.file}</span>
            </span>
          </div>
        )}

        {/* Controls Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Period & Jurisdiction */}
          <div className="lg:col-span-7 space-y-3.5">
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-[var(--sv-text-secondary)]">
                Reporting Period
              </div>
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)] w-fit">
                {periodOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPeriodMode(opt.id)}
                    className={`px-2.5 py-1.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                      periodMode === opt.id
                        ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)] font-bold'
                        : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {(periodMode === 'calendar-year' || periodMode === 'india-fy') && (
              <div className="flex flex-wrap items-center gap-3">
                <div>
                  <label
                    htmlFor="tax-year-select"
                    className="block text-[11px] text-[var(--sv-text-muted)] mb-1"
                  >
                    {periodMode === 'india-fy' ? 'Financial Year Start' : 'Tax Year'}
                  </label>
                  <select
                    id="tax-year-select"
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(Number(e.target.value))}
                    className="bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3 py-2 text-xs font-mono-tabular text-[var(--sv-text-primary)] outline-hidden"
                  >
                    {availableYears.map((yr) => (
                      <option key={yr} value={yr}>
                        {periodMode === 'india-fy'
                          ? `FY ${yr}-${String(yr + 1).slice(-2)}`
                          : String(yr)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {periodMode === 'custom' && (
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label
                    htmlFor="tax-from"
                    className="block text-[11px] text-[var(--sv-text-muted)] mb-1"
                  >
                    From Date
                  </label>
                  <input
                    id="tax-from"
                    type="date"
                    value={customFrom}
                    onChange={(e) => setCustomFrom(e.target.value)}
                    className="bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3 py-2 text-xs font-mono-tabular text-[var(--sv-text-primary)] outline-hidden"
                  />
                </div>
                <div>
                  <label
                    htmlFor="tax-to"
                    className="block text-[11px] text-[var(--sv-text-muted)] mb-1"
                  >
                    To Date
                  </label>
                  <input
                    id="tax-to"
                    type="date"
                    value={customTo}
                    onChange={(e) => setCustomTo(e.target.value)}
                    className="bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3 py-2 text-xs font-mono-tabular text-[var(--sv-text-primary)] outline-hidden"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="tax-jurisdiction"
                  className="block text-[11px] font-semibold text-[var(--sv-text-secondary)] mb-1"
                >
                  Jurisdiction Preset
                </label>
                <select
                  id="tax-jurisdiction"
                  value={jurisdiction}
                  onChange={(e) =>
                    handleJurisdictionChange(e.target.value as TaxJurisdictionPreset)
                  }
                  className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3 py-2 text-xs text-[var(--sv-text-primary)] outline-hidden"
                >
                  {(Object.keys(JURISDICTION_PRESETS) as TaxJurisdictionPreset[]).map((key) => (
                    <option key={key} value={key}>
                      {JURISDICTION_PRESETS[key].label}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-[var(--sv-text-subtle)] mt-1">
                  {JURISDICTION_PRESETS[jurisdiction].subtitle}
                </p>
              </div>

              <div>
                <label
                  htmlFor="tax-cost-basis"
                  className="block text-[11px] font-semibold text-[var(--sv-text-secondary)] mb-1"
                >
                  SLV Swap Cost Basis Method
                </label>
                <select
                  id="tax-cost-basis"
                  value={costBasisMethod}
                  onChange={(e) => setCostBasisMethod(e.target.value as TaxCostBasisMethod)}
                  className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3 py-2 text-xs text-[var(--sv-text-primary)] outline-hidden"
                >
                  <option value="zero-bonus">Zero-Basis (Full Swap Proceeds Taxable)</option>
                  <option value="parity-reference">
                    Parity Ref (${BASE_SLV_USD_RATE.toFixed(2)}/SLV Base Cost)
                  </option>
                </select>
                <p className="text-[10px] text-[var(--sv-text-subtle)] mt-1">
                  Applies to realized SLV-to-Activation-USD conversions
                </p>
              </div>
            </div>
          </div>

          {/* Rates & Toggles */}
          <div className="lg:col-span-5 space-y-3.5 lg:border-l lg:border-[var(--sv-border-subtle)] lg:pl-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold text-[var(--sv-text-secondary)]">
                  Report Currency
                </div>
                <div className="text-[10px] text-[var(--sv-text-subtle)] font-mono-tabular">
                  {reportCurrency !== 'USD'
                    ? `Converting @ 1 USD = ${CURRENCY_META[reportCurrency].symbol}${getRate(reportCurrency).toFixed(CURRENCY_META[reportCurrency].rateDecimals)}`
                    : 'Reporting in canonical USD'}
                </div>
              </div>
              <div className="inline-flex flex-wrap items-center p-0.5 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)] gap-0.5">
                {SUPPORTED_CURRENCIES.map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => setReportCurrency(cur)}
                    className={`px-2 py-1 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${
                      reportCurrency === cur
                        ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)]'
                        : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
                    }`}
                  >
                    {CURRENCY_META[cur].symbol} {cur}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="tax-cg-rate"
                  className="block text-[11px] font-semibold text-[var(--sv-text-secondary)] mb-1"
                >
                  Capital Gains Rate (%)
                </label>
                <input
                  id="tax-cg-rate"
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={capitalGainsRate}
                  onChange={(e) => {
                    setCapitalGainsRate(e.target.value);
                    setJurisdiction('custom');
                  }}
                  className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3 py-2 text-xs font-mono-tabular text-[var(--sv-text-primary)] outline-hidden"
                />
              </div>

              <div>
                <label
                  htmlFor="tax-ord-rate"
                  className="block text-[11px] font-semibold text-[var(--sv-text-secondary)] mb-1"
                >
                  Ordinary Income (%)
                </label>
                <input
                  id="tax-ord-rate"
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={ordinaryIncomeRate}
                  onChange={(e) => {
                    setOrdinaryIncomeRate(e.target.value);
                    setJurisdiction('custom');
                  }}
                  className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3 py-2 text-xs font-mono-tabular text-[var(--sv-text-primary)] outline-hidden"
                />
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-start gap-2.5 text-xs text-[var(--sv-text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeUnrealizedSlv}
                  onChange={(e) => setIncludeUnrealizedSlv(e.target.checked)}
                  className="mt-0.5 accent-[var(--sv-accent)]"
                />
                <span>
                  Include unrealized SLV balance ({report.totals.unrealizedSlvBalanceUnits.toFixed(4)} SLV ≈{' '}
                  <span className="font-mono-tabular">{fmt(report.totals.unrealizedSlvUsdEq)}</span>)
                </span>
              </label>

              <label className="flex items-start gap-2.5 text-xs text-[var(--sv-text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeNonTaxableFlows}
                  onChange={(e) => setIncludeNonTaxableFlows(e.target.checked)}
                  className="mt-0.5 accent-[var(--sv-accent)]"
                />
                <span>
                  Include deposits, withdrawals &amp; transfers in itemized audit trail
                </span>
              </label>
            </div>
          </div>
        </div>

        {/* Live Reportable Totals Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-[var(--sv-border-subtle)]">
          <div className="space-y-0.5">
            <div className="text-[11px] text-[var(--sv-text-muted)]">Capital Gains (Net)</div>
            <div className="text-lg font-bold font-mono-tabular text-[var(--sv-text-primary)]">
              {fmt(report.categorySummaries[0].netTaxableUsd)}
            </div>
            <div className="text-[11px] text-[var(--sv-text-subtle)] font-mono-tabular">
              {report.categorySummaries[0].eventCount} events · Est. tax {fmt(report.categorySummaries[0].estimatedTaxUsd)}
            </div>
          </div>

          <div className="space-y-0.5">
            <div className="text-[11px] text-[var(--sv-text-muted)]">Staking Yield</div>
            <div className="text-lg font-bold font-mono-tabular text-emerald-700 dark:text-emerald-400">
              {fmt(report.categorySummaries[1].netTaxableUsd)}
            </div>
            <div className="text-[11px] text-[var(--sv-text-subtle)] font-mono-tabular">
              {report.totals.stakingYieldSlvUnits.toFixed(2)} SLV rewards · Est. tax {fmt(report.categorySummaries[1].estimatedTaxUsd)}
            </div>
          </div>

          <div className="space-y-0.5">
            <div className="text-[11px] text-[var(--sv-text-muted)]">Referral Commissions</div>
            <div className="text-lg font-bold font-mono-tabular text-sky-700 dark:text-sky-400">
              {fmt(report.categorySummaries[2].netTaxableUsd)}
            </div>
            <div className="text-[11px] text-[var(--sv-text-subtle)] font-mono-tabular">
              L1–L5 network · Est. tax {fmt(report.categorySummaries[2].estimatedTaxUsd)}
            </div>
          </div>

          <div className="space-y-0.5">
            <div className="text-[11px] text-[var(--sv-text-muted)]">Estimated Tax Liability</div>
            <div className="text-lg font-bold font-mono-tabular text-[var(--sv-accent-text)]">
              {fmt(report.totals.estimatedTotalTaxUsd)}
            </div>
            <div className="text-[11px] text-[var(--sv-text-subtle)] font-mono-tabular">
              On {fmt(report.totals.totalTaxableIncomeUsd)} taxable
            </div>
          </div>
        </div>

        {/* Category Breakdown Preview Table */}
        <div className="overflow-x-auto border-t border-[var(--sv-border-subtle)] pt-3">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--sv-border-subtle)]">
                <th className="py-2 pr-4 text-[11px] font-semibold text-[var(--sv-table-col)]">
                  Reportable Category
                </th>
                <th className="py-2 px-3 text-[11px] font-semibold text-[var(--sv-table-col)] text-right">
                  Events
                </th>
                <th className="py-2 px-3 text-[11px] font-semibold text-[var(--sv-table-col)] text-right">
                  Gross ({reportCurrency})
                </th>
                <th className="py-2 px-3 text-[11px] font-semibold text-[var(--sv-table-col)] text-right">
                  Cost Basis
                </th>
                <th className="py-2 px-3 text-[11px] font-semibold text-[var(--sv-table-col)] text-right">
                  Net Taxable
                </th>
                <th className="py-2 pl-3 text-[11px] font-semibold text-[var(--sv-table-col)] text-right">
                  Est. Tax
                </th>
              </tr>
            </thead>
            <tbody>
              {report.categorySummaries.map((s) => (
                <tr
                  key={s.shortLabel}
                  className="border-b border-[var(--sv-border-subtle)] last:border-b-0"
                >
                  <td className="py-2.5 pr-4 text-xs font-medium text-[var(--sv-text-primary)]">
                    {s.category}
                  </td>
                  <td className="py-2.5 px-3 text-xs font-mono-tabular text-[var(--sv-text-muted)] text-right">
                    {s.eventCount}
                  </td>
                  <td className="py-2.5 px-3 text-xs font-mono-tabular text-[var(--sv-text-secondary)] text-right">
                    {fmt(s.grossUsd)}
                  </td>
                  <td className="py-2.5 px-3 text-xs font-mono-tabular text-[var(--sv-text-muted)] text-right">
                    {fmt(s.costBasisUsd)}
                  </td>
                  <td className="py-2.5 px-3 text-xs font-mono-tabular font-semibold text-[var(--sv-text-primary)] text-right">
                    {fmt(s.netTaxableUsd)}
                  </td>
                  <td className="py-2.5 pl-3 text-xs font-mono-tabular font-semibold text-[var(--sv-accent-text)] text-right">
                    {fmt(s.estimatedTaxUsd)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Footer note */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--sv-text-subtle)] pt-1">
          <span>
            Cashflow audit: {fmt(report.totals.totalDepositedUsd)} deposited ·{' '}
            {fmt(report.totals.totalWithdrawnUsd)} withdrawn ·{' '}
            {fmt(report.totals.totalPendingWithdrawalsUsd)} pending
          </span>
          <span className="inline-flex items-center gap-1">
            <Download className="w-3 h-3" />
            <span>Member-prepared summary · Consult a tax advisor before filing</span>
          </span>
        </div>
      </div>
    </div>
  );
};
