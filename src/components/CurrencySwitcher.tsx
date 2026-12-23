import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Globe, RefreshCw, RotateCcw } from 'lucide-react';
import {
  CURRENCY_META,
  DisplayCurrency,
  SUPPORTED_CURRENCIES,
  useCurrency,
} from '../currency/CurrencyContext';

export const CurrencySwitcher: React.FC = () => {
  const {
    currency,
    setCurrency,
    rates,
    activeRate,
    rateSource,
    rateProvider,
    rateLoading,
    refreshRate,
    setCustomRate,
    isCustomRate,
    hasCustomRateFor,
  } = useCurrency();

  const [open, setOpen] = useState(false);
  const [rateDraft, setRateDraft] = useState(String(activeRate));
  const ref = useRef<HTMLDivElement>(null);
  const activeMeta = CURRENCY_META[currency];

  useEffect(() => {
    setRateDraft(String(activeRate));
  }, [activeRate, currency]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  const handleApplyCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(rateDraft);
    const [min, max] = activeMeta.bounds;
    if (currency !== 'USD' && Number.isFinite(parsed) && parsed > min && parsed < max) {
      setCustomRate(parsed, currency);
    }
  };

  return (
    <div className="relative flex items-center shrink-0" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Display currency: ${currency}. Click to switch currency.`}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--sv-surface)] border border-[var(--sv-border)] hover:border-[var(--sv-border-strong)] transition-colors text-[11px] font-bold text-[var(--sv-text-primary)] cursor-pointer"
      >
        <Globe className="w-3.5 h-3.5 text-[var(--sv-accent-text)] shrink-0" />
        <span className="font-mono-tabular whitespace-nowrap">
          {activeMeta.symbol} {activeMeta.code}
        </span>
        {rateSource === 'live' && currency !== 'USD' && (
          <span
            className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"
            title="Live FX rate"
          />
        )}
        <ChevronDown
          className={`w-3 h-3 text-[var(--sv-text-muted)] transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Global display currency and live exchange rates"
          className="absolute right-0 top-full mt-2 w-72 rounded-xl bg-[var(--sv-surface)] border border-[var(--sv-border)] shadow-2xl p-3 z-50 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--sv-border-subtle)]">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[var(--sv-text-primary)]">
                Display Currency
              </div>
              <div className="text-[10px] text-[var(--sv-text-muted)] truncate">
                {rateSource === 'custom'
                  ? `Custom ${currency} override active`
                  : rateSource === 'live'
                  ? `Live FX${rateProvider ? ` · ${rateProvider}` : ''}`
                  : 'Cached fallback rates'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void refreshRate()}
              disabled={rateLoading}
              title="Refresh live exchange rates"
              className="p-1.5 rounded-lg border border-[var(--sv-border)] bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] text-[var(--sv-text-secondary)] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${rateLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div role="listbox" aria-label="Select currency" className="space-y-1">
            {SUPPORTED_CURRENCIES.map((code: DisplayCurrency) => {
              const meta = CURRENCY_META[code];
              const isSelected = currency === code;
              const rateVal = rates[code];
              const isCustom = hasCustomRateFor(code);
              return (
                <button
                  key={code}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => setCurrency(code)}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--sv-accent-soft)] border border-[var(--sv-accent-border)]'
                      : 'border border-transparent hover:bg-[var(--sv-surface-elevated)]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-md flex items-center justify-center text-xs font-bold shrink-0 ${
                        isSelected
                          ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)]'
                          : 'bg-[var(--sv-input)] text-[var(--sv-text-primary)] border border-[var(--sv-border)]'
                      }`}
                    >
                      {meta.symbol}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-[var(--sv-text-primary)]">
                          {meta.code}
                        </span>
                        {isCustom && (
                          <span className="text-[9px] font-semibold px-1 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
                            custom
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-[var(--sv-text-muted)] truncate">
                        {meta.label}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-[11px] font-mono-tabular text-[var(--sv-text-secondary)]">
                      {code === 'USD'
                        ? 'Base'
                        : `${meta.symbol}${rateVal.toFixed(meta.rateDecimals)}`}
                    </span>
                    {isSelected && (
                      <Check className="w-3.5 h-3.5 text-[var(--sv-accent-text)]" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {currency !== 'USD' && (
            <div className="pt-2 border-t border-[var(--sv-border-subtle)] space-y-2">
              <form onSubmit={handleApplyCustom} className="space-y-1.5">
                <label
                  htmlFor="fx-custom-rate"
                  className="block text-[10px] text-[var(--sv-text-muted)]"
                >
                  Custom Rate ({activeMeta.code} per 1 USD)
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    id="fx-custom-rate"
                    type="number"
                    step={currency === 'EUR' || currency === 'GBP' ? '0.001' : '0.05'}
                    min={activeMeta.bounds[0] + 0.01}
                    max={activeMeta.bounds[1] - 0.01}
                    value={rateDraft}
                    onChange={(e) => setRateDraft(e.target.value)}
                    className="flex-1 min-w-0 bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-2.5 py-1.5 text-xs font-mono-tabular text-[var(--sv-text-primary)] outline-hidden"
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1.5 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] text-[var(--sv-accent-ink)] text-[11px] font-bold cursor-pointer"
                  >
                    Set
                  </button>
                </div>
              </form>

              {isCustomRate && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomRate(null, currency);
                    void refreshRate();
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg border border-[var(--sv-border)] bg-[var(--sv-surface-elevated)] text-[11px] font-medium text-[var(--sv-text-secondary)] hover:text-[var(--sv-text-primary)] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Use Live Market Rate</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
