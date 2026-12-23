import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type DisplayCurrency = 'USD' | 'EUR' | 'GBP' | 'JPY' | 'INR';

export type FxRatesMap = Record<DisplayCurrency, number>;

export interface CurrencyMeta {
  code: DisplayCurrency;
  symbol: string;
  label: string;
  locale: string;
  defaultDecimals: number;
  rateDecimals: number;
  bounds: [number, number];
}

export const SUPPORTED_CURRENCIES: DisplayCurrency[] = ['USD', 'EUR', 'GBP', 'JPY', 'INR'];

export const CURRENCY_META: Record<DisplayCurrency, CurrencyMeta> = {
  USD: {
    code: 'USD',
    symbol: '$',
    label: 'US Dollar',
    locale: 'en-US',
    defaultDecimals: 2,
    rateDecimals: 2,
    bounds: [1, 1],
  },
  EUR: {
    code: 'EUR',
    symbol: '€',
    label: 'Euro',
    locale: 'de-DE',
    defaultDecimals: 2,
    rateDecimals: 4,
    bounds: [0.5, 2.0],
  },
  GBP: {
    code: 'GBP',
    symbol: '£',
    label: 'British Pound',
    locale: 'en-GB',
    defaultDecimals: 2,
    rateDecimals: 4,
    bounds: [0.4, 1.8],
  },
  JPY: {
    code: 'JPY',
    symbol: '¥',
    label: 'Japanese Yen',
    locale: 'ja-JP',
    defaultDecimals: 0,
    rateDecimals: 2,
    bounds: [60, 300],
  },
  INR: {
    code: 'INR',
    symbol: '₹',
    label: 'Indian Rupee',
    locale: 'en-IN',
    defaultDecimals: 2,
    rateDecimals: 2,
    bounds: [40, 250],
  },
};

export interface FormatMoneyOptions {
  decimals?: number;
  signed?: boolean;
  /** Render explicit currency code prefix (useful for ASCII-only PDFs) */
  asciiCode?: boolean;
  /** Override active currency for a specific readout */
  currency?: DisplayCurrency;
}

interface CurrencyContextValue {
  currency: DisplayCurrency;
  setCurrency: (next: DisplayCurrency) => void;
  toggleCurrency: () => void;
  rates: FxRatesMap;
  activeRate: number;
  getRate: (cur: DisplayCurrency) => number;
  usdToInr: number;
  rateSource: 'live' | 'custom' | 'fallback';
  rateProvider: string | null;
  rateUpdatedAt: string | null;
  rateLoading: boolean;
  refreshRate: () => Promise<void>;
  setCustomRate: (rate: number | null, targetCurrency?: DisplayCurrency) => void;
  isCustomRate: boolean;
  hasCustomRateFor: (cur: DisplayCurrency) => boolean;
  convertFromUsd: (usdAmount: number, target?: DisplayCurrency) => number;
  convertToUsd: (amount: number, source?: DisplayCurrency) => number;
  formatMoney: (usdAmount: number, opts?: FormatMoneyOptions) => string;
  formatWholeMoney: (usdAmount: number, target?: DisplayCurrency) => string;
  currencySymbol: string;
}

const STORAGE_KEY_CURRENCY = 'sv_display_currency';
const STORAGE_KEY_LIVE_RATES = 'sv_fx_live_rates_v1';
const STORAGE_KEY_CUSTOM_RATES = 'sv_fx_custom_rates_v1';
const LEGACY_CUSTOM_INR_KEY = 'sv_usd_inr_custom_rate';

const DEFAULT_RATES: FxRatesMap = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  JPY: 154.2,
  INR: 84.5,
};

const CurrencyContext = createContext<CurrencyContextValue | null>(null);

function isValidCurrency(val: unknown): val is DisplayCurrency {
  return (
    val === 'USD' || val === 'EUR' || val === 'GBP' || val === 'JPY' || val === 'INR'
  );
}

function isRateInBounds(code: DisplayCurrency, val: unknown): val is number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return false;
  if (code === 'USD') return val === 1;
  const [min, max] = CURRENCY_META[code].bounds;
  return val > min && val < max;
}

function readStoredRates(key: string): Partial<FxRatesMap> {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: Partial<FxRatesMap> = {};
    for (const code of SUPPORTED_CURRENCIES) {
      if (code !== 'USD' && isRateInBounds(code, parsed[code])) {
        clean[code] = Number(
          (parsed[code] as number).toFixed(CURRENCY_META[code].rateDecimals)
        );
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function readInitialCustomRates(): Partial<FxRatesMap> {
  const stored = readStoredRates(STORAGE_KEY_CUSTOM_RATES);
  if (stored.INR === undefined) {
    try {
      const legacy = localStorage.getItem(LEGACY_CUSTOM_INR_KEY);
      if (legacy) {
        const parsed = parseFloat(legacy);
        if (isRateInBounds('INR', parsed)) {
          stored.INR = Number(parsed.toFixed(2));
        }
      }
    } catch {
      // Ignore storage errors
    }
  }
  return stored;
}

export function formatCurrencyAmount(
  amount: number,
  currency: DisplayCurrency,
  opts?: { decimals?: number; signed?: boolean; asciiCode?: boolean }
): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const meta = CURRENCY_META[currency] || CURRENCY_META.USD;
  const decimals = opts?.decimals ?? meta.defaultDecimals;
  const absVal = Math.abs(safe);
  const numStr = absVal.toLocaleString(meta.locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  const prefix = opts?.asciiCode ? `${meta.code} ` : meta.symbol;
  const sign = safe < 0 ? '-' : opts?.signed && safe > 0 ? '+' : '';
  return `${sign}${prefix}${numStr}`;
}

export const CurrencyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currency, setCurrencyState] = useState<DisplayCurrency>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_CURRENCY);
      return isValidCurrency(saved) ? saved : 'USD';
    } catch {
      return 'USD';
    }
  });

  const [liveRates, setLiveRates] = useState<FxRatesMap>(() => ({
    ...DEFAULT_RATES,
    ...readStoredRates(STORAGE_KEY_LIVE_RATES),
    USD: 1,
  }));

  const [customRates, setCustomRates] = useState<Partial<FxRatesMap>>(readInitialCustomRates);
  const [baseRateSource, setBaseRateSource] = useState<'live' | 'fallback'>('fallback');
  const [rateProvider, setRateProvider] = useState<string | null>(null);
  const [rateUpdatedAt, setRateUpdatedAt] = useState<string | null>(null);
  const [rateLoading, setRateLoading] = useState(false);

  const setCurrency = useCallback((next: DisplayCurrency) => {
    setCurrencyState(next);
    try {
      localStorage.setItem(STORAGE_KEY_CURRENCY, next);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleCurrency = useCallback(() => {
    const idx = SUPPORTED_CURRENCIES.indexOf(currency);
    const next = SUPPORTED_CURRENCIES[(idx + 1) % SUPPORTED_CURRENCIES.length];
    setCurrency(next);
  }, [currency, setCurrency]);

  const fetchRates = useCallback(async (force = false) => {
    setRateLoading(true);
    const applyRates = (
      rawRates: Partial<FxRatesMap>,
      source: 'live' | 'fallback',
      provider?: string,
      updatedIso?: string
    ) => {
      const next: FxRatesMap = { ...DEFAULT_RATES, USD: 1 };
      for (const code of SUPPORTED_CURRENCIES) {
        if (code !== 'USD' && isRateInBounds(code, rawRates[code])) {
          next[code] = Number(
            (rawRates[code] as number).toFixed(CURRENCY_META[code].rateDecimals)
          );
        }
      }
      setLiveRates(next);
      setBaseRateSource(source);
      setRateProvider(provider || null);
      setRateUpdatedAt(updatedIso || new Date().toISOString());
      try {
        localStorage.setItem(STORAGE_KEY_LIVE_RATES, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
    };

    try {
      const resp = await fetch(`/api/fx/rates${force ? '?refresh=1' : ''}`);
      const text = await resp.text();
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = JSON.parse(text) as {
        rates?: Partial<FxRatesMap>;
        source?: 'live' | 'fallback';
        provider?: string;
        updatedAt?: string;
      };
      if (!data.rates) throw new Error('empty');
      applyRates(data.rates, data.source === 'live' ? 'live' : 'fallback', data.provider, data.updatedAt);
    } catch {
      try {
        const direct = await fetch('https://open.er-api.com/v6/latest/USD');
        if (!direct.ok) throw new Error('fx offline');
        const json = (await direct.json()) as {
          result?: string;
          rates?: Partial<FxRatesMap>;
        };
        if (json.result === 'success' && json.rates) {
          applyRates(json.rates, 'live', 'open.er-api.com');
          return;
        }
      } catch {
        // Keep cached/default fallback
      }
      setBaseRateSource('fallback');
    } finally {
      setRateLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchRates(false);
  }, [fetchRates]);

  const setCustomRate = useCallback(
    (next: number | null, targetCurrency?: DisplayCurrency) => {
      const code = targetCurrency ?? currency;
      if (code === 'USD') return;
      setCustomRates((prev) => {
        const updated = { ...prev };
        if (next === null || !isRateInBounds(code, next)) {
          delete updated[code];
        } else {
          updated[code] = Number(next.toFixed(CURRENCY_META[code].rateDecimals));
        }
        try {
          localStorage.setItem(STORAGE_KEY_CUSTOM_RATES, JSON.stringify(updated));
          if (code === 'INR') {
            if (updated.INR !== undefined) {
              localStorage.setItem(LEGACY_CUSTOM_INR_KEY, String(updated.INR));
            } else {
              localStorage.removeItem(LEGACY_CUSTOM_INR_KEY);
            }
          }
        } catch {
          // Ignore storage errors
        }
        return updated;
      });
    },
    [currency]
  );

  const rates = useMemo<FxRatesMap>(
    () => ({
      USD: 1,
      EUR: customRates.EUR ?? liveRates.EUR,
      GBP: customRates.GBP ?? liveRates.GBP,
      JPY: customRates.JPY ?? liveRates.JPY,
      INR: customRates.INR ?? liveRates.INR,
    }),
    [liveRates, customRates]
  );

  const getRate = useCallback((cur: DisplayCurrency) => rates[cur] ?? 1, [rates]);
  const activeRate = rates[currency] ?? 1;
  const usdToInr = rates.INR;
  const hasCustomRateFor = useCallback(
    (cur: DisplayCurrency) => cur !== 'USD' && customRates[cur] !== undefined,
    [customRates]
  );
  const isCustomRate = hasCustomRateFor(currency);

  const convertFromUsd = useCallback(
    (usdAmount: number, target?: DisplayCurrency) => {
      const safe = Number.isFinite(usdAmount) ? usdAmount : 0;
      const cur = target ?? currency;
      return safe * (rates[cur] ?? 1);
    },
    [currency, rates]
  );

  const convertToUsd = useCallback(
    (amount: number, source?: DisplayCurrency) => {
      const safe = Number.isFinite(amount) ? amount : 0;
      const cur = source ?? currency;
      const r = rates[cur] ?? 1;
      return r > 0 ? safe / r : 0;
    },
    [currency, rates]
  );

  const formatMoney = useCallback(
    (usdAmount: number, opts?: FormatMoneyOptions) => {
      const target = opts?.currency ?? currency;
      const converted = convertFromUsd(usdAmount, target);
      return formatCurrencyAmount(converted, target, opts);
    },
    [currency, convertFromUsd]
  );

  const formatWholeMoney = useCallback(
    (usdAmount: number, target?: DisplayCurrency) => {
      const cur = target ?? currency;
      const converted = convertFromUsd(usdAmount, cur);
      return formatCurrencyAmount(converted, cur, { decimals: 0 });
    },
    [currency, convertFromUsd]
  );

  const value = useMemo<CurrencyContextValue>(
    () => ({
      currency,
      setCurrency,
      toggleCurrency,
      rates,
      activeRate,
      getRate,
      usdToInr,
      rateSource: isCustomRate ? 'custom' : baseRateSource,
      rateProvider,
      rateUpdatedAt,
      rateLoading,
      refreshRate: () => fetchRates(true),
      setCustomRate,
      isCustomRate,
      hasCustomRateFor,
      convertFromUsd,
      convertToUsd,
      formatMoney,
      formatWholeMoney,
      currencySymbol: CURRENCY_META[currency].symbol,
    }),
    [
      currency,
      setCurrency,
      toggleCurrency,
      rates,
      activeRate,
      getRate,
      usdToInr,
      isCustomRate,
      baseRateSource,
      rateProvider,
      rateUpdatedAt,
      rateLoading,
      fetchRates,
      setCustomRate,
      hasCustomRateFor,
      convertFromUsd,
      convertToUsd,
      formatMoney,
      formatWholeMoney,
    ]
  );

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
};

export function useCurrency(): CurrencyContextValue {
  const ctx = useContext(CurrencyContext);
  if (!ctx) {
    throw new Error('useCurrency must be used within a CurrencyProvider');
  }
  return ctx;
}
