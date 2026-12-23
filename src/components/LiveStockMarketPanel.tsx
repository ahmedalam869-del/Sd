import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Plus,
  RefreshCw,
  Trash2,
  TrendingUp,
  WifiOff,
  ExternalLink,
} from 'lucide-react';
import { Line, LineChart, ResponsiveContainer } from 'recharts';

export interface StockQuote {
  symbol: string;
  name: string;
  exchange: string;
  currency: string;
  price: number;
  previousClose: number;
  change: number;
  changePercent: number;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  marketTime: number | null;
  history: number[];
}

interface StocksApiResponse {
  status: 'connected' | 'error';
  source: string;
  latencyMs: number;
  updatedAt: string;
  quotes: StockQuote[];
  failed?: { symbol: string; reason: string }[];
  message?: string;
}

const STRIP_PRESETS: Record<'all' | 'crypto' | 'stocks', string[]> = {
  all: ['BTC-USD', 'ETH-USD', 'SOL-USD', 'XRP-USD', '^GSPC', 'AAPL', 'NVDA', 'COIN'],
  crypto: ['BTC-USD', 'ETH-USD', 'SOL-USD', 'BNB-USD', 'XRP-USD', 'DOGE-USD', 'ADA-USD', 'AVAX-USD'],
  stocks: ['^GSPC', '^IXIC', 'AAPL', 'NVDA', 'MSFT', 'COIN', 'MSTR', 'TSLA'],
};

const DEFAULT_FULL_WATCHLIST = [
  'BTC-USD',
  'ETH-USD',
  'SOL-USD',
  'BNB-USD',
  'XRP-USD',
  'DOGE-USD',
  '^GSPC',
  '^IXIC',
  'AAPL',
  'NVDA',
  'COIN',
  'MSTR',
];

const CRYPTO_SHORTHAND_MAP: Record<string, string> = {
  BTC: 'BTC-USD',
  ETH: 'ETH-USD',
  ETHR: 'ETH-USD',
  SOL: 'SOL-USD',
  BNB: 'BNB-USD',
  XRP: 'XRP-USD',
  DOGE: 'DOGE-USD',
  ADA: 'ADA-USD',
  AVAX: 'AVAX-USD',
  DOT: 'DOT-USD',
  LINK: 'LINK-USD',
  MATIC: 'MATIC-USD',
  LTC: 'LTC-USD',
  TON: 'TON11419-USD',
  SUI: 'SUI20947-USD',
};

const WATCHLIST_STORAGE_KEY = 'solis_vault_market_watchlist_v2';

const DISPLAY_LABEL: Record<string, string> = {
  'BTC-USD': 'BTC',
  'ETH-USD': 'ETH',
  'SOL-USD': 'SOL',
  'BNB-USD': 'BNB',
  'XRP-USD': 'XRP',
  'DOGE-USD': 'DOGE',
  'ADA-USD': 'ADA',
  'AVAX-USD': 'AVAX',
  'DOT-USD': 'DOT',
  'LINK-USD': 'LINK',
  'LTC-USD': 'LTC',
  '^GSPC': 'S&P 500',
  '^IXIC': 'NASDAQ',
};

const formatMarketPrice = (symbol: string, value: number) => {
  const decimals = value < 2 ? 4 : 2;
  const formatted = value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return symbol.startsWith('^') ? formatted : `$${formatted}`;
};

const isCryptoSymbol = (symbol: string) => symbol.endsWith('-USD');

const BINANCE_PAIR_BY_SYMBOL: Record<string, { pair: string; name: string }> = {
  'BTC-USD': { pair: 'BTCUSDT', name: 'Bitcoin (BTC)' },
  'ETH-USD': { pair: 'ETHUSDT', name: 'Ethereum (ETH)' },
  'SOL-USD': { pair: 'SOLUSDT', name: 'Solana (SOL)' },
  'BNB-USD': { pair: 'BNBUSDT', name: 'BNB (BNB)' },
  'XRP-USD': { pair: 'XRPUSDT', name: 'XRP (XRP)' },
  'DOGE-USD': { pair: 'DOGEUSDT', name: 'Dogecoin (DOGE)' },
  'ADA-USD': { pair: 'ADAUSDT', name: 'Cardano (ADA)' },
  'AVAX-USD': { pair: 'AVAXUSDT', name: 'Avalanche (AVAX)' },
  'DOT-USD': { pair: 'DOTUSDT', name: 'Polkadot (DOT)' },
  'LINK-USD': { pair: 'LINKUSDT', name: 'Chainlink (LINK)' },
  'MATIC-USD': { pair: 'MATICUSDT', name: 'Polygon (MATIC)' },
  'LTC-USD': { pair: 'LTCUSDT', name: 'Litecoin (LTC)' },
  'TON11419-USD': { pair: 'TONUSDT', name: 'Toncoin (TON)' },
  'SUI20947-USD': { pair: 'SUIUSDT', name: 'Sui (SUI)' },
};

const COINGECKO_ID_BY_SYMBOL: Record<string, { id: string; name: string }> = {
  'BTC-USD': { id: 'bitcoin', name: 'Bitcoin (BTC)' },
  'ETH-USD': { id: 'ethereum', name: 'Ethereum (ETH)' },
  'SOL-USD': { id: 'solana', name: 'Solana (SOL)' },
  'BNB-USD': { id: 'binancecoin', name: 'BNB (BNB)' },
  'XRP-USD': { id: 'ripple', name: 'XRP (XRP)' },
  'DOGE-USD': { id: 'dogecoin', name: 'Dogecoin (DOGE)' },
  'ADA-USD': { id: 'cardano', name: 'Cardano (ADA)' },
  'AVAX-USD': { id: 'avalanche-2', name: 'Avalanche (AVAX)' },
  'DOT-USD': { id: 'polkadot', name: 'Polkadot (DOT)' },
  'LINK-USD': { id: 'chainlink', name: 'Chainlink (LINK)' },
  'LTC-USD': { id: 'litecoin', name: 'Litecoin (LTC)' },
};

async function fetchDirectCryptoFallback(symbols: string[]): Promise<{
  quotes: StockQuote[];
  sourceLabel: string;
} | null> {
  const cryptoSyms = symbols.filter((s) => isCryptoSymbol(s));
  if (cryptoSyms.length === 0) return null;

  // 1. Binance Spot public API (CORS-enabled, no API key required)
  const binanceTargets = cryptoSyms
    .map((sym) => ({ sym, meta: BINANCE_PAIR_BY_SYMBOL[sym] }))
    .filter((x): x is { sym: string; meta: { pair: string; name: string } } => Boolean(x.meta));

  if (binanceTargets.length > 0) {
    try {
      const encodedPairs = encodeURIComponent(
        JSON.stringify(binanceTargets.map((t) => t.meta.pair))
      );
      const resp = await fetch(`https://api.binance.com/api/v3/ticker/24hr?symbols=${encodedPairs}`);
      if (resp.ok) {
        const rows = (await resp.json()) as Array<{
          symbol?: string;
          lastPrice?: string;
          openPrice?: string;
          prevClosePrice?: string;
          priceChange?: string;
          priceChangePercent?: string;
          highPrice?: string;
          lowPrice?: string;
        }>;
        const byPair = new Map(binanceTargets.map((t) => [t.meta.pair, t]));
        const quotes: StockQuote[] = [];
        for (const r of rows) {
          const target = r.symbol ? byPair.get(r.symbol) : undefined;
          const price = Number(r.lastPrice);
          const prev = Number(r.openPrice || r.prevClosePrice);
          const high = Number(r.highPrice);
          const low = Number(r.lowPrice);
          const change = Number(r.priceChange);
          const pct = Number(r.priceChangePercent);
          if (target && Number.isFinite(price) && price > 0) {
            const decimals = price < 2 ? 4 : 2;
            const safePrev = Number.isFinite(prev) && prev > 0 ? prev : price;
            const safeLow = Number.isFinite(low) && low > 0 ? low : price;
            const safeHigh = Number.isFinite(high) && high > 0 ? high : price;
            quotes.push({
              symbol: target.sym,
              name: target.meta.name,
              exchange: 'Binance Spot',
              currency: 'USD',
              price: Number(price.toFixed(decimals)),
              previousClose: Number(safePrev.toFixed(decimals)),
              change: Number((Number.isFinite(change) ? change : price - safePrev).toFixed(decimals)),
              changePercent: Number((Number.isFinite(pct) ? pct : 0).toFixed(2)),
              fiftyTwoWeekHigh: Number(safeHigh.toFixed(decimals)),
              fiftyTwoWeekLow: Number(safeLow.toFixed(decimals)),
              marketTime: Math.floor(Date.now() / 1000),
              history: [safePrev, safeLow, (safePrev + price) / 2, safeHigh, price],
            });
          }
        }
        if (quotes.length > 0) {
          return { quotes, sourceLabel: 'Binance Spot API (Direct)' };
        }
      }
    } catch {
      // Fall through to CoinGecko
    }
  }

  // 2. CoinGecko public simple price fallback
  const cgTargets = cryptoSyms
    .map((sym) => ({ sym, meta: COINGECKO_ID_BY_SYMBOL[sym] }))
    .filter((x): x is { sym: string; meta: { id: string; name: string } } => Boolean(x.meta));

  if (cgTargets.length > 0) {
    try {
      const ids = encodeURIComponent(cgTargets.map((t) => t.meta.id).join(','));
      const resp = await fetch(
        `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true`
      );
      if (resp.ok) {
        const data = (await resp.json()) as Record<
          string,
          { usd?: number; usd_24h_change?: number }
        >;
        const quotes: StockQuote[] = [];
        for (const t of cgTargets) {
          const row = data[t.meta.id];
          if (row?.usd && Number.isFinite(row.usd) && row.usd > 0) {
            const pct = Number.isFinite(row.usd_24h_change) ? Number(row.usd_24h_change) : 0;
            const prev = row.usd / (1 + pct / 100);
            const decimals = row.usd < 2 ? 4 : 2;
            quotes.push({
              symbol: t.sym,
              name: t.meta.name,
              exchange: 'CoinGecko',
              currency: 'USD',
              price: Number(row.usd.toFixed(decimals)),
              previousClose: Number(prev.toFixed(decimals)),
              change: Number((row.usd - prev).toFixed(decimals)),
              changePercent: Number(pct.toFixed(2)),
              fiftyTwoWeekHigh: null,
              fiftyTwoWeekLow: null,
              marketTime: Math.floor(Date.now() / 1000),
              history: [prev, (prev + row.usd) / 2, row.usd],
            });
          }
        }
        if (quotes.length > 0) {
          return { quotes, sourceLabel: 'CoinGecko API (Direct)' };
        }
      }
    } catch {
      // Handled by caller
    }
  }

  return null;
}

function useLiveStocks(symbols: string[], refreshIntervalMs: number | null) {
  const [quotes, setQuotes] = useState<StockQuote[]>([]);
  const [status, setStatus] = useState<'loading' | 'connected' | 'error'>('loading');
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [sourceLabel, setSourceLabel] = useState<string>('/api/stocks');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const symbolsKey = symbols.join(',');

  const fetchQuotes = useCallback(
    async (silent = false) => {
      if (!symbolsKey) return;
      const requestedSymbols = symbolsKey.split(',').filter(Boolean);
      if (!silent) setStatus((prev) => (prev === 'connected' ? 'connected' : 'loading'));
      setIsRefreshing(true);
      setErrorMsg(null);
      const startedAt = Date.now();

      try {
        const res = await fetch(`/api/stocks?symbols=${encodeURIComponent(symbolsKey)}`);
        const rawText = await res.text();
        let data: StocksApiResponse | null = null;
        try {
          data = JSON.parse(rawText) as StocksApiResponse;
        } catch {
          throw new Error('Backend market proxy unavailable (non-JSON response).');
        }

        if (!res.ok || !data || data.status === 'error' || !Array.isArray(data.quotes) || data.quotes.length === 0) {
          throw new Error(data?.message || 'Live market feed unavailable.');
        }

        setQuotes(data.quotes);
        setLatencyMs(data.latencyMs ?? Date.now() - startedAt);
        setUpdatedAt(data.updatedAt || new Date().toISOString());
        setSourceLabel('/api/stocks · Yahoo Finance');
        setStatus('connected');
      } catch (err) {
        // Automatically fail over to direct CORS-enabled Binance Spot / CoinGecko for crypto assets
        const fallback = await fetchDirectCryptoFallback(requestedSymbols);
        if (fallback && fallback.quotes.length > 0) {
          setQuotes(fallback.quotes);
          setLatencyMs(Date.now() - startedAt);
          setUpdatedAt(new Date().toISOString());
          setSourceLabel(fallback.sourceLabel);
          setStatus('connected');
          setErrorMsg(null);
        } else {
          setStatus('error');
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'Unable to reach live crypto or stock market feeds.'
          );
        }
      } finally {
        setIsRefreshing(false);
      }
    },
    [symbolsKey]
  );

  useEffect(() => {
    fetchQuotes(false);
  }, [fetchQuotes]);

  useEffect(() => {
    if (!refreshIntervalMs) return;
    const timer = setInterval(() => {
      fetchQuotes(true);
    }, refreshIntervalMs);
    return () => clearInterval(timer);
  }, [fetchQuotes, refreshIntervalMs]);

  return {
    quotes,
    status,
    latencyMs,
    updatedAt,
    sourceLabel,
    errorMsg,
    isRefreshing,
    refetch: () => fetchQuotes(false),
  };
}

const formatTimeShort = (iso: string | null) => {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
};

/* -------------------------------------------------------------------------- */
/*                       DASHBOARD COMPACT LIVE STRIP                         */
/* -------------------------------------------------------------------------- */
export const LiveStockStrip: React.FC<{ onOpenFullMarket: () => void }> = ({
  onOpenFullMarket,
}) => {
  const [stripCategory, setStripCategory] = useState<'all' | 'crypto' | 'stocks'>('all');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const activeSymbols = STRIP_PRESETS[stripCategory];

  const { quotes, status, latencyMs, updatedAt, errorMsg, isRefreshing, refetch } =
    useLiveStocks(activeSymbols, autoRefresh ? 30_000 : null);

  return (
    <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-4 space-y-3">
      {/* Live API Indication Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            {status === 'connected' ? (
              <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-600 dark:bg-emerald-400" />
              </span>
            ) : status === 'loading' ? (
              <span className="h-2.5 w-2.5 rounded-full bg-[var(--sv-accent)] animate-pulse" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
            )}

            <span className="text-xs font-semibold text-[var(--sv-text-primary)]">
              Live Crypto &amp; Stock API
            </span>
          </div>

          <span
            className={`text-[11px] font-medium px-2 py-0.5 rounded-md border ${
              status === 'connected'
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-400'
                : status === 'loading'
                ? 'bg-[var(--sv-accent-soft)] border-[var(--sv-accent-border)] text-[var(--sv-accent-text)]'
                : 'bg-red-500/10 border-red-500/25 text-red-700 dark:text-red-400'
            }`}
          >
            {status === 'connected'
              ? `Connected${latencyMs !== null ? ` · ${latencyMs}ms` : ''}`
              : status === 'loading'
              ? 'Syncing Feed...'
              : 'Feed Unavailable'}
          </span>

          {updatedAt && (
            <span className="text-[11px] font-mono-tabular text-[var(--sv-text-muted)]">
              Updated {formatTimeShort(updatedAt)}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-0.5 rounded-md bg-[var(--sv-input)] border border-[var(--sv-border)]">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'crypto', label: 'Crypto' },
                { id: 'stocks', label: 'Stocks' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStripCategory(tab.id)}
                className={`px-2.5 py-1 rounded-sm text-[11px] font-medium transition-colors cursor-pointer ${
                  stripCategory === tab.id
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
            onClick={() => setAutoRefresh((prev) => !prev)}
            className={`px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              autoRefresh
                ? 'bg-[var(--sv-accent-soft)] border-[var(--sv-accent-border)] text-[var(--sv-accent-text)]'
                : 'bg-[var(--sv-input)] border-[var(--sv-border)] text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
            }`}
          >
            Auto 30s: {autoRefresh ? 'On' : 'Off'}
          </button>

          <button
            type="button"
            onClick={refetch}
            disabled={isRefreshing}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-[11px] font-medium text-[var(--sv-text-secondary)] cursor-pointer whitespace-nowrap"
          >
            <RefreshCw
              className={`w-3 h-3 ${
                isRefreshing ? 'animate-spin text-[var(--sv-accent-text)]' : ''
              }`}
            />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={onOpenFullMarket}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-[11px] font-medium text-[var(--sv-accent-text)] cursor-pointer whitespace-nowrap"
          >
            <span>Market Watch</span>
            <ExternalLink className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Quotes Strip */}
      {status === 'error' && quotes.length === 0 ? (
        <div className="bg-[var(--sv-input)] border border-red-500/25 rounded-lg px-4 py-3 flex items-center justify-between gap-3">
          <span className="text-xs text-red-700 dark:text-red-300">{errorMsg}</span>
          <button
            type="button"
            onClick={refetch}
            className="px-3 py-1 rounded-md bg-red-500/15 text-red-700 dark:text-red-200 text-xs font-medium cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : status === 'loading' && quotes.length === 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5">
          {activeSymbols.map((sym) => (
            <div
              key={sym}
              className="bg-[var(--sv-input)] border border-[var(--sv-border-subtle)] rounded-lg p-3 space-y-2 animate-pulse"
            >
              <div className="h-3 w-12 bg-[var(--sv-surface-hover)] rounded-sm" />
              <div className="h-4 w-16 bg-[var(--sv-surface-hover)] rounded-sm" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5">
          {quotes.map((q) => {
            const positive = q.changePercent >= 0;
            const displaySymbol = DISPLAY_LABEL[q.symbol] || q.symbol;
            return (
              <button
                key={q.symbol}
                type="button"
                onClick={onOpenFullMarket}
                className="text-left bg-[var(--sv-input)] border border-[var(--sv-border-subtle)] hover:border-[var(--sv-border-strong)] rounded-lg px-3 py-2.5 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-bold text-[var(--sv-text-secondary)] truncate">
                    {displaySymbol}
                  </span>
                  <span
                    className={`inline-flex items-center text-[10px] font-mono-tabular font-semibold ${
                      positive
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {positive ? (
                      <ArrowUpRight className="w-3 h-3" />
                    ) : (
                      <ArrowDownRight className="w-3 h-3" />
                    )}
                    {Math.abs(q.changePercent).toFixed(2)}%
                  </span>
                </div>
                <div className="text-sm font-bold font-mono-tabular text-[var(--sv-text-primary)] mt-1">
                  {formatMarketPrice(q.symbol, q.price)}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*                         FULL LIVE MARKETS VIEW                             */
/* -------------------------------------------------------------------------- */
export const LiveMarketsView: React.FC<{ onNotify: (msg: string) => void }> = ({ onNotify }) => {
  const [watchlist, setWatchlist] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(WATCHLIST_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_FULL_WATCHLIST;
  });

  const [categoryFilter, setCategoryFilter] = useState<'all' | 'crypto' | 'stocks'>('all');
  const [newSymbol, setNewSymbol] = useState('');
  const [intervalMs, setIntervalMs] = useState<number | null>(15_000);

  useEffect(() => {
    try {
      localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(watchlist));
    } catch {
      // ignore
    }
  }, [watchlist]);

  const { quotes, status, latencyMs, updatedAt, sourceLabel, errorMsg, isRefreshing, refetch } =
    useLiveStocks(watchlist, intervalMs);

  const visibleQuotes = useMemo(() => {
    if (categoryFilter === 'crypto') return quotes.filter((q) => isCryptoSymbol(q.symbol));
    if (categoryFilter === 'stocks') return quotes.filter((q) => !isCryptoSymbol(q.symbol));
    return quotes;
  }, [quotes, categoryFilter]);

  const handleAddSymbol = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = newSymbol.trim().toUpperCase();
    const normalized = CRYPTO_SHORTHAND_MAP[raw] || raw;
    if (!normalized || !/^[A-Z0-9^.\-]{1,15}$/.test(normalized)) {
      onNotify('Enter a valid symbol (e.g. BTC, ETH, SOL, AAPL, GOOGL).');
      return;
    }
    if (watchlist.includes(normalized)) {
      onNotify(`${DISPLAY_LABEL[normalized] || normalized} is already tracked.`);
      return;
    }
    if (watchlist.length >= 16) {
      onNotify('Maximum 16 assets can be tracked simultaneously.');
      return;
    }
    setWatchlist((prev) => [...prev, normalized]);
    setNewSymbol('');
    onNotify(`Added ${DISPLAY_LABEL[normalized] || normalized} to live market watch.`);
  };

  const handleQuickAdd = (sym: string) => {
    if (watchlist.includes(sym)) return;
    if (watchlist.length >= 16) {
      onNotify('Maximum 16 assets can be tracked simultaneously.');
      return;
    }
    setWatchlist((prev) => [...prev, sym]);
    onNotify(`Added ${DISPLAY_LABEL[sym] || sym}.`);
  };

  const handleRemoveSymbol = (sym: string) => {
    if (watchlist.length <= 1) return;
    setWatchlist((prev) => prev.filter((s) => s !== sym));
  };

  const quickSuggestions = ['ADA-USD', 'AVAX-USD', 'LINK-USD', 'MSFT', 'TSLA', 'GOOGL'].filter(
    (s) => !watchlist.includes(s)
  );

  return (
    <div className="space-y-4">
      {/* API Telemetry & Controls */}
      <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-3">
              <Activity className="w-4 h-4 text-[var(--sv-accent-text)]" />
              <h2 className="text-sm font-semibold text-[var(--sv-text-primary)]">
                Live Crypto &amp; Stock Market API Feed
              </h2>

              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-[11px] font-semibold ${
                  status === 'connected'
                    ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-400'
                    : status === 'loading'
                    ? 'bg-[var(--sv-accent-soft)] border-[var(--sv-accent-border)] text-[var(--sv-accent-text)]'
                    : 'bg-red-500/10 border-red-500/25 text-red-700 dark:text-red-400'
                }`}
              >
                {status === 'connected' && (
                  <span className="h-2 w-2 rounded-full bg-emerald-600 dark:bg-emerald-400 animate-pulse" />
                )}
                <span>
                  {status === 'connected'
                    ? `Connected · ${latencyMs ?? 0}ms`
                    : status === 'loading'
                    ? 'Connecting...'
                    : 'Disconnected'}
                </span>
              </span>
            </div>

            <p className="text-xs text-[var(--sv-text-muted)]">
              Feed:{' '}
              <span className="font-mono-tabular text-[var(--sv-text-secondary)]">
                {sourceLabel}
              </span>{' '}
              · Last synced:{' '}
              <span className="font-mono-tabular text-[var(--sv-text-secondary)]">
                {formatTimeShort(updatedAt)}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <form onSubmit={handleAddSymbol} className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Add BTC, ETH, AAPL..."
                value={newSymbol}
                onChange={(e) => setNewSymbol(e.target.value)}
                className="w-44 bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3 py-1.5 text-xs font-mono-tabular uppercase text-[var(--sv-text-primary)] placeholder:text-[var(--sv-text-subtle)] outline-hidden"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] text-[var(--sv-accent-ink)] text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Track</span>
              </button>
            </form>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)]">
              {[
                { label: '15s', value: 15_000 },
                { label: '30s', value: 30_000 },
                { label: 'Paused', value: null },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setIntervalMs(opt.value)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                    intervalMs === opt.value
                      ? 'bg-[var(--sv-surface-elevated)] text-[var(--sv-accent-text)] font-semibold'
                      : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={refetch}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-xs font-medium text-[var(--sv-text-primary)] cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  isRefreshing ? 'animate-spin text-[var(--sv-accent-text)]' : ''
                }`}
              />
              <span>Sync Now</span>
            </button>
          </div>
        </div>

        {/* Category Filter & Quick Add Suggestions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--sv-border-subtle)]">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)]">
            {(
              [
                { id: 'all', label: 'All Assets' },
                { id: 'crypto', label: 'Crypto (BTC / ETH / SOL...)' },
                { id: 'stocks', label: 'Stocks & Indices' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategoryFilter(tab.id)}
                className={`px-3 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  categoryFilter === tab.id
                    ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)] font-bold'
                    : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {quickSuggestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-[var(--sv-text-subtle)]">Quick add:</span>
              {quickSuggestions.map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => handleQuickAdd(sym)}
                  className="px-2 py-0.5 rounded-md bg-[var(--sv-input)] hover:bg-[var(--sv-surface-elevated)] border border-[var(--sv-border)] text-[var(--sv-text-secondary)] font-mono-tabular cursor-pointer"
                >
                  + {DISPLAY_LABEL[sym] || sym}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {errorMsg && status === 'error' && (
        <div className="bg-[var(--sv-surface)] border border-red-500/30 rounded-xl p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-red-700 dark:text-red-300">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={refetch}
            className="px-3 py-1.5 rounded-lg bg-red-500/15 text-red-700 dark:text-red-200 text-xs font-semibold cursor-pointer"
          >
            Retry Feed
          </button>
        </div>
      )}

      {/* Quote Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {visibleQuotes.map((q) => {
          const positive = q.change >= 0;
          const sparkData = q.history.map((val, idx) => ({ idx, val }));
          const strokeColor = positive ? '#10B981' : '#EF4444';
          const decimals = q.price < 2 ? 4 : 2;

          return (
            <div
              key={q.symbol}
              className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold font-mono-tabular text-[var(--sv-text-primary)]">
                      {DISPLAY_LABEL[q.symbol] || q.symbol}
                    </span>
                    <span className="text-[10px] text-[var(--sv-text-subtle)] truncate">
                      {isCryptoSymbol(q.symbol) ? 'CRYPTO' : q.exchange}
                    </span>
                  </div>
                  <div className="text-xs text-[var(--sv-text-muted)] truncate mt-0.5">{q.name}</div>
                </div>

                {watchlist.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveSymbol(q.symbol)}
                    className="p-1 text-[var(--sv-text-subtle)] hover:text-red-600 dark:hover:text-red-400 rounded-md cursor-pointer"
                    aria-label={`Remove ${q.symbol}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-end justify-between gap-3">
                <div>
                  <div className="text-xl font-bold font-mono-tabular text-[var(--sv-text-primary)]">
                    {formatMarketPrice(q.symbol, q.price)}
                  </div>
                  <div
                    className={`inline-flex items-center gap-1 text-xs font-mono-tabular font-semibold mt-1 ${
                      positive
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {positive ? (
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    ) : (
                      <ArrowDownRight className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {positive ? '+' : ''}
                      {q.change.toFixed(decimals)} ({positive ? '+' : ''}
                      {q.changePercent.toFixed(2)}%)
                    </span>
                  </div>
                </div>

                <div className="w-24 h-12 shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={sparkData}>
                      <Line
                        type="monotone"
                        dataKey="val"
                        stroke={strokeColor}
                        strokeWidth={2}
                        dot={false}
                        isAnimationActive={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="pt-2.5 border-t border-[var(--sv-border-subtle)] flex items-center justify-between text-[11px] text-[var(--sv-text-muted)] font-mono-tabular">
                <span>Prev: {formatMarketPrice(q.symbol, q.previousClose)}</span>
                {q.fiftyTwoWeekHigh !== null && q.fiftyTwoWeekLow !== null ? (
                  <span className="inline-flex items-center gap-1">
                    <TrendingUp className="w-3 h-3 text-[var(--sv-accent-text)]" />
                    {q.fiftyTwoWeekLow.toFixed(q.fiftyTwoWeekLow < 2 ? 2 : 0)}–
                    {q.fiftyTwoWeekHigh.toFixed(q.fiftyTwoWeekHigh < 2 ? 2 : 0)}
                  </span>
                ) : (
                  <span>{q.currency}</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
