import React, { useMemo, useState } from 'react';
import {
  Scale,
  Search,
  Globe2,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  FileText,
  Download,
  MapPin,
} from 'lucide-react';
import {
  CountryJurisdictionLaw,
  JurisdictionRegion,
  JurisdictionStatus,
  JURISDICTION_LAWS,
} from '../../data/jurisdictionLaws';

interface JurisdictionLawsViewProps {
  currentCountry: string;
  onSetProfileCountry: (country: string) => void;
  onNotify: (msg: string) => void;
}

const REGIONS: ('All' | JurisdictionRegion)[] = [
  'All',
  'Middle East',
  'Europe',
  'North America',
  'Asia-Pacific',
  'Latin America',
  'Africa',
  'Offshore',
];

const STATUS_BADGE: Record<
  JurisdictionStatus,
  { classes: string; icon: React.ComponentType<{ className?: string }> }
> = {
  'Licensed / Regulated': {
    classes: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25',
    icon: ShieldCheck,
  },
  Permitted: {
    classes: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25',
    icon: CheckCircle2,
  },
  Restricted: {
    classes: 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25',
    icon: AlertTriangle,
  },
};

export const JurisdictionLawsView: React.FC<JurisdictionLawsViewProps> = ({
  currentCountry,
  onSetProfileCountry,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [regionFilter, setRegionFilter] = useState<'All' | JurisdictionRegion>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | JurisdictionStatus>('All');

  const initialMatch =
    JURISDICTION_LAWS.find(
      (j) => j.country.toLowerCase() === currentCountry.trim().toLowerCase()
    ) || JURISDICTION_LAWS[0];

  const [selectedId, setSelectedId] = useState<string>(initialMatch.id);

  const filteredCountries = useMemo(() => {
    return JURISDICTION_LAWS.filter((item) => {
      const matchesRegion = regionFilter === 'All' || item.region === regionFilter;
      const matchesStatus = statusFilter === 'All' || item.status === statusFilter;
      const q = search.trim().toLowerCase();
      const matchesQuery =
        !q ||
        item.country.toLowerCase().includes(q) ||
        item.regulator.toLowerCase().includes(q) ||
        item.keyStatutes.some((s) => s.toLowerCase().includes(q));
      return matchesRegion && matchesStatus && matchesQuery;
    });
  }, [search, regionFilter, statusFilter]);

  const selected: CountryJurisdictionLaw =
    filteredCountries.find((c) => c.id === selectedId) ||
    filteredCountries[0] ||
    JURISDICTION_LAWS[0];

  const handleDownloadBrief = (law: CountryJurisdictionLaw) => {
    const content = [
      `SOLIS VAULT CRM — JURISDICTION COMPLIANCE BRIEF`,
      `Country: ${law.country} (${law.isoCode})`,
      `Region: ${law.region}`,
      `Regulatory Status: ${law.status}`,
      `Primary Regulators: ${law.regulator}`,
      `KYC / AML Standard: ${law.kycRequired}`,
      ``,
      `Staking & Yield Rules:`,
      law.stakingRule,
      ``,
      `Taxation Summary:`,
      law.taxSummary,
      ``,
      `Key Statutes & Frameworks:`,
      ...law.keyStatutes.map((s) => `- ${s}`),
      ``,
      `Member Compliance Guidance:`,
      law.complianceNotes,
      ``,
      `Last Reviewed: ${law.lastReviewed}`,
      `Disclaimer: Informational summary only; not formal legal or tax advice.`,
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `solis-vault-jurisdiction-${law.isoCode.toLowerCase()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Downloaded ${law.country} compliance brief.`);
  };

  const StatusIcon = STATUS_BADGE[selected.status].icon;
  const isCurrentProfileCountry =
    currentCountry.trim().toLowerCase() === selected.country.toLowerCase();

  return (
    <div className="space-y-4">
      {/* Top Profile Jurisdiction Banner */}
      <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-2 text-[var(--sv-accent-text)] font-semibold">
            <Scale className="w-4 h-4" />
            <span>Global Regulatory Directory</span>
          </div>
          <span className="text-[var(--sv-border-strong)] hidden sm:inline" aria-hidden="true">
            |
          </span>
          <div className="flex items-center gap-1.5 text-[var(--sv-text-muted)]">
            <MapPin className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            <span>Your Profile Jurisdiction:</span>
            <span className="font-semibold text-[var(--sv-text-primary)]">
              {currentCountry.trim() || 'Not configured'}
            </span>
          </div>
        </div>
        <span className="text-[11px] text-[var(--sv-text-subtle)]">
          Covering {JURISDICTION_LAWS.length} individual countries &amp; financial centers
        </span>
      </div>

      {/* Filters & Search Bar */}
      <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 text-[var(--sv-text-subtle)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search country, regulator, or statute..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg pl-9 pr-3.5 py-2 text-xs text-[var(--sv-text-primary)] placeholder:text-[var(--sv-text-subtle)] outline-hidden"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)]">
            {(['All', 'Licensed / Regulated', 'Permitted', 'Restricted'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === st
                    ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)] font-bold'
                    : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {/* Region Tabs */}
        <div className="flex flex-wrap items-center gap-1.5">
          {REGIONS.map((region) => (
            <button
              key={region}
              type="button"
              onClick={() => setRegionFilter(region)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                regionFilter === region
                  ? 'bg-[var(--sv-accent-soft)] border-[var(--sv-accent-border)] text-[var(--sv-accent-text)] font-semibold'
                  : 'bg-[var(--sv-input)] border-[var(--sv-border)] text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
              }`}
            >
              {region}
            </button>
          ))}
        </div>
      </div>

      {/* Master-Detail Country Directory */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Country List (5 cols) */}
        <div className="lg:col-span-5 bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--sv-border-subtle)] bg-[var(--sv-table-head)] flex items-center justify-between">
            <span className="text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
              COUNTRIES ({filteredCountries.length})
            </span>
            <Globe2 className="w-3.5 h-3.5 text-[var(--sv-text-subtle)]" />
          </div>

          <div className="max-h-[540px] overflow-y-auto divide-y divide-[var(--sv-border-subtle)]">
            {filteredCountries.length === 0 ? (
              <div className="p-8 text-center text-xs text-[var(--sv-text-muted)]">
                No countries match your current search or filter.
              </div>
            ) : (
              filteredCountries.map((item) => {
                const isSelected = item.id === selected.id;
                const badge = STATUS_BADGE[item.status];
                const ItemIcon = badge.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    className={`w-full text-left px-4 py-3.5 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--sv-accent-soft)]'
                        : 'hover:bg-[var(--sv-surface-elevated)]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded-sm bg-[var(--sv-input)] border border-[var(--sv-border)] text-[10px] font-mono-tabular font-semibold text-[var(--sv-text-secondary)]">
                          {item.isoCode}
                        </span>
                        <span
                          className={`text-xs font-semibold truncate ${
                            isSelected
                              ? 'text-[var(--sv-accent-text)]'
                              : 'text-[var(--sv-text-primary)]'
                          }`}
                        >
                          {item.country}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--sv-text-muted)] truncate mt-1">
                        {item.regulator}
                      </p>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-medium whitespace-nowrap shrink-0 ${badge.classes}`}
                    >
                      <ItemIcon className="w-3 h-3" />
                      <span>{item.status === 'Licensed / Regulated' ? 'Regulated' : item.status}</span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Selected Country Legal Breakdown (7 cols) */}
        <div className="lg:col-span-7 bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[var(--sv-border-subtle)]">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="px-2 py-0.5 rounded-md bg-[var(--sv-input)] border border-[var(--sv-border)] text-xs font-mono-tabular font-bold text-[var(--sv-accent-text)]">
                  {selected.isoCode}
                </span>
                <h2 className="text-lg font-bold text-[var(--sv-text-primary)]">
                  {selected.country}
                </h2>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${
                    STATUS_BADGE[selected.status].classes
                  }`}
                >
                  <StatusIcon className="w-3.5 h-3.5" />
                  <span>{selected.status}</span>
                </span>
              </div>
              <p className="text-xs text-[var(--sv-text-muted)] mt-1.5">
                {selected.region} · Reviewed {selected.lastReviewed}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleDownloadBrief(selected)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-xs font-medium text-[var(--sv-text-primary)] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[var(--sv-accent-text)]" />
                <span>Download Brief</span>
              </button>

              <button
                type="button"
                disabled={isCurrentProfileCountry}
                onClick={() => onSetProfileCountry(selected.country)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] disabled:opacity-50 text-[var(--sv-accent-ink)] text-xs font-bold cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>
                  {isCurrentProfileCountry ? 'Active Profile Country' : 'Set as My Country'}
                </span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg p-3.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--sv-text-subtle)]">
                Primary Regulators
              </div>
              <div className="text-xs font-medium text-[var(--sv-text-primary)] mt-1">
                {selected.regulator}
              </div>
            </div>
            <div className="bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg p-3.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--sv-text-subtle)]">
                KYC &amp; AML Standard
              </div>
              <div className="text-xs font-medium text-sky-700 dark:text-sky-300 mt-1">
                {selected.kycRequired}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--sv-table-col)]">
                Staking, Yield &amp; Digital Asset Rules
              </h3>
              <p className="text-xs text-[var(--sv-text-secondary)] leading-relaxed mt-1.5">
                {selected.stakingRule}
              </p>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--sv-table-col)]">
                Taxation Classification
              </h3>
              <p className="text-xs text-[var(--sv-text-secondary)] leading-relaxed mt-1.5">
                {selected.taxSummary}
              </p>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--sv-table-col)]">
                Governing Statutes &amp; Frameworks
              </h3>
              <ul className="mt-2 space-y-1.5">
                {selected.keyStatutes.map((statute) => (
                  <li
                    key={statute}
                    className="flex items-center gap-2 text-xs text-[var(--sv-text-primary)]"
                  >
                    <FileText className="w-3.5 h-3.5 text-[var(--sv-accent-text)] shrink-0" />
                    <span>{statute}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg p-4">
              <div className="text-xs font-semibold text-[var(--sv-text-primary)]">
                Member Compliance Guidance
              </div>
              <p className="text-xs text-[var(--sv-text-muted)] leading-relaxed mt-1">
                {selected.complianceNotes}
              </p>
            </div>
          </div>

          <p className="text-[11px] text-[var(--sv-text-subtle)] pt-2 border-t border-[var(--sv-border-subtle)]">
            Disclaimer: Provided as an informational regulatory reference for Solis Vault members.
            Consult qualified legal or tax counsel in {selected.country} before executing material
            transfers.
          </p>
        </div>
      </div>
    </div>
  );
};
