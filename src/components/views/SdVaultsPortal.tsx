import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Building,
  Building2,
  CheckCircle2,
  Coins,
  Copy,
  CreditCard,
  Database,
  Download,
  ExternalLink,
  Gem,
  Globe,
  GraduationCap,
  Home,
  Info,
  Instagram,
  Layers,
  Linkedin,
  Mail,
  Menu,
  MessageCircle,
  Phone,
  RefreshCw,
  Search,
  Send,
  Share2,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Store,
  TrendingUp,
  Twitter,
  Wallet,
  X,
  Youtube,
  Zap,
} from 'lucide-react';
import QRCode from 'qrcode';
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  YAxis,
} from 'recharts';
import {
  GLOBAL_LAWS,
  LAW_REGIONS,
  LawRegion,
} from '../../data/globalLaws';
import { DEPOSIT_NETWORKS } from '../../data/initialState';
import { db } from '../../firebase';
import {
  GatewayInvoiceRecord,
  MemberState,
  NavSectionId,
  SupportTicket,
} from '../../types/dashboard';
import { useCurrency } from '../../currency/CurrencyContext';
import { AnimatedMoney, AnimatedSlv } from '../AnimatedNumber';

export interface LiveChainTelemetry {
  id: 'tron' | 'bsc' | 'eth' | 'sol' | 'btc';
  name: string;
  block: number | null;
  metricLabel: string;
  feeDisplay: string;
  status: 'Live' | 'Offline';
  latencyMs: number;
  provider: string;
}

export interface SdVaultsPortalProps {
  /** Signed-in member state; omit when rendering as public visitor portal */
  state?: MemberState;
  ownerUid?: string;
  isAdmin?: boolean;
  onNavigate?: (section: NavSectionId) => void;
  onOpenActivateModal?: () => void;
  onOpenQuickDepositModal?: () => void;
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
  onCopyText?: (text: string, label: string) => void;
  /** Used in public visitor mode to switch to the real Firebase Auth gate */
  onRequestAuth?: () => void;
  /** Opens the separate standalone Admin Operations Portal (/admin) */
  onRequestAdmin?: () => void;
  /** Used when signed in inside the portal if user wants to sign out */
  onSignOut?: () => void;
  /** True when embedded inside the authenticated dashboard shell */
  embedded?: boolean;
}

interface MarketAsset {
  symbol: string;
  name: string;
  price: number;
  prev: number;
  base: number;
  high24h?: number;
  low24h?: number;
  changePercent?: number;
  history: number[];
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const INITIAL_CRYPTO: Record<string, MarketAsset> = {
  BTC: { symbol: 'BTC', name: 'Bitcoin', price: 96420.5, prev: 96420.5, base: 95200.0, history: [] },
  ETH: { symbol: 'ETH', name: 'Ethereum', price: 3420.8, prev: 3420.8, base: 3380.0, history: [] },
  SOL: { symbol: 'SOL', name: 'Solana', price: 214.35, prev: 214.35, base: 209.0, history: [] },
  SLV: { symbol: 'SLV', name: 'Solis Vault', price: 1.48, prev: 1.48, base: 1.42, history: [] },
};

const INITIAL_STOCKS: Record<string, MarketAsset> = {
  AAPL: { symbol: 'AAPL', name: 'Apple Inc.', price: 248.6, prev: 248.6, base: 245.1, history: [] },
  NVDA: { symbol: 'NVDA', name: 'NVIDIA Corp.', price: 142.3, prev: 142.3, base: 138.9, history: [] },
  TSLA: { symbol: 'TSLA', name: 'Tesla Inc.', price: 368.15, prev: 368.15, base: 362.0, history: [] },
  MSFT: { symbol: 'MSFT', name: 'Microsoft', price: 446.8, prev: 446.8, base: 441.5, history: [] },
};

type NetworkKey = 'TRC20' | 'BEP20' | 'ERC20';

const GATEWAY_NETWORK_ADDRS: Record<NetworkKey, string> = {
  TRC20:
    DEPOSIT_NETWORKS.find((n) => n.id === 'usdt-trc20')?.address ||
    'TX8mK9pL2vR7wQ4nF6jZ3cH1yB5dA9sE7uN',
  BEP20:
    DEPOSIT_NETWORKS.find((n) => n.id === 'usdt-bep20')?.address ||
    '0x742d35Cc6634C0532925a3b844Bc9e7595f89aE3',
  ERC20:
    DEPOSIT_NETWORKS.find((n) => n.id === 'usdc-erc20')?.address ||
    '0x742d35Cc6634C0532925a3b844Bc9e7595f89aE3',
};

function seedHistory(map: Record<string, MarketAsset>): Record<string, MarketAsset> {
  const next: Record<string, MarketAsset> = {};
  for (const [key, item] of Object.entries(map)) {
    const history: number[] = [];
    let p = item.price * 0.992;
    for (let i = 0; i < 40; i++) {
      p = Math.max(0.05, p + (Math.random() - 0.49) * (item.price * 0.005));
      history.push(p);
    }
    next[key] = {
      ...item,
      history,
      price: history[history.length - 1],
      prev: history[history.length - 2],
    };
  }
  return next;
}

export const SdVaultsPortal: React.FC<SdVaultsPortalProps> = ({
  state,
  ownerUid,
  isAdmin = false,
  onNavigate,
  onOpenActivateModal,
  onOpenQuickDepositModal,
  onCreateTicket,
  onSubmitDeposit,
  onCopyText,
  onRequestAuth,
  onRequestAdmin,
  onSignOut,
  embedded = false,
}) => {
  const { currency, activeRate, currencySymbol, formatMoney } = useCurrency();
  const isAuthenticated = Boolean(state);

  // Refs for scrolling & hero canvas
  const shellRef = useRef<HTMLDivElement | null>(null);
  const heroCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Navigation & view mode state
  const [nativeView, setNativeView] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeNav, setActiveNav] = useState<string>('home');

  // Modals
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [walletTab, setWalletTab] = useState<'deposit' | 'withdraw'>('deposit');
  const [walletNet, setWalletNet] = useState<NetworkKey>('TRC20');
  const [walletMsg, setWalletMsg] = useState<string | null>(null);

  const [dbModalOpen, setDbModalOpen] = useState(false);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [appModalOpen, setAppModalOpen] = useState(false);
  const [pwaInstallStatus, setPwaInstallStatus] = useState<string | null>(null);
  const deferredPromptRef = useRef<BeforeInstallPromptEvent | null>(null);

  // Market tracker state
  const [activeMarket, setActiveMarket] = useState<'crypto' | 'stocks'>('crypto');
  const [activeSymbol, setActiveSymbol] = useState<string>('BTC');
  const [cryptoMap, setCryptoMap] = useState<Record<string, MarketAsset>>(() =>
    seedHistory(INITIAL_CRYPTO)
  );
  const [stocksMap, setStocksMap] = useState<Record<string, MarketAsset>>(() =>
    seedHistory(INITIAL_STOCKS)
  );
  const [cryptoFeedStatus, setCryptoFeedStatus] = useState<'connecting' | 'live' | 'fallback'>(
    'connecting'
  );
  const [cryptoFeedSource, setCryptoFeedSource] = useState<string>('Binance Spot');
  const [cryptoUpdatedAt, setCryptoUpdatedAt] = useState<string | null>(null);
  const [marketRefreshing, setMarketRefreshing] = useState(false);
  const [stockFeedStatus, setStockFeedStatus] = useState<'connecting' | 'live' | 'fallback'>(
    'connecting'
  );

  // Global Laws filter state
  const [lawsRegion, setLawsRegion] = useState<LawRegion>('All');
  const [lawsQuery, setLawsQuery] = useState('');

  // Contact form state
  const [contactName, setContactName] = useState(state?.profile.fullName || '');
  const [contactEmail, setContactEmail] = useState(state?.profile.email || '');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSubmitting, setContactSubmitting] = useState(false);
  const [contactStatus, setContactStatus] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);

  // Real public Blockchain Telemetry & Crypto Payment Gateway state
  const [chains, setChains] = useState<LiveChainTelemetry[]>([]);
  const [chainsLoading, setChainsLoading] = useState(true);
  const [chainsUpdatedAt, setChainsUpdatedAt] = useState<string | null>(null);
  const [chainsError, setChainsError] = useState<string | null>(null);

  const [gwOrderId, setGwOrderId] = useState('INV-SV-2026');
  const [gwAmount, setGwAmount] = useState('150.00');
  const [gwNetwork, setGwNetwork] = useState<NetworkKey>('TRC20');
  const [gwCreating, setGwCreating] = useState(false);
  const [gwInvoice, setGwInvoice] = useState<{
    id?: string;
    orderId: string;
    amount: number;
    network: NetworkKey;
    address: string;
    expiresAtLabel: string;
    status: GatewayInvoiceRecord['status'];
  } | null>(null);
  const [gwQrDataUrl, setGwQrDataUrl] = useState<string>('');
  const [gwTxHash, setGwTxHash] = useState('');
  const [gwVerifying, setGwVerifying] = useState(false);
  const [gwVerifyResult, setGwVerifyResult] = useState<{
    verified: boolean;
    status: string;
    blockNumber?: number | null;
    explorerUrl?: string;
    message: string;
  } | null>(null);
  const [gwSubmittingTx, setGwSubmittingTx] = useState(false);
  const [savedInvoices, setSavedInvoices] = useState<GatewayInvoiceRecord[]>([]);

  // Copy helper (safe clipboard API with toast fallback)
  const copySafe = useCallback(
    (value: string, label: string) => {
      if (onCopyText) {
        onCopyText(value, label);
      } else if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(value).catch(() => {});
      }
      setWalletMsg(`${label} copied!`);
      setTimeout(() => {
        setWalletMsg((prev) => (prev === `${label} copied!` ? null : prev));
      }, 2400);
    },
    [onCopyText]
  );

  const scrollToSection = useCallback((id: string) => {
    setActiveNav(id);
    setMobileMenuOpen(false);
    const el = shellRef.current?.querySelector(`#sd-portal-${id}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  // PWA install prompt listener
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      deferredPromptRef.current = e as BeforeInstallPromptEvent;
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleTriggerPwaInstall = async () => {
    const promptEvt = deferredPromptRef.current;
    if (promptEvt) {
      await promptEvt.prompt();
      const choice = await promptEvt.userChoice;
      deferredPromptRef.current = null;
      setPwaInstallStatus(
        choice.outcome === 'accepted'
          ? 'Solis Vault App installed!'
          : 'Install dismissed. You can install anytime from your browser menu.'
      );
    } else {
      setPwaInstallStatus(
        'Use your browser menu (Add to Home Screen / Install App) to install Solis Vault.'
      );
    }
  };

  // Hero animated node-network canvas
  useEffect(() => {
    const canvas = heroCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let nodes: { x: number; y: number; vx: number; vy: number }[] = [];

    const resize = () => {
      canvas.width = canvas.offsetWidth || 640;
      canvas.height = canvas.offsetHeight || 420;
      nodes = Array.from({ length: 30 }, () => ({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        vx: (Math.random() - 0.5) * 0.42,
        vy: (Math.random() - 0.5) * 0.42,
      }));
    };

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (!prefersReduced) {
          n.x += n.vx;
          n.y += n.vy;
          if (n.x < 0 || n.x > canvas.width) n.vx *= -1;
          if (n.y < 0 || n.y > canvas.height) n.vy *= -1;
        }
        ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
        ctx.beginPath();
        ctx.arc(n.x, n.y, 1.8, 0, Math.PI * 2);
        ctx.fill();
        for (let j = i + 1; j < nodes.length; j++) {
          const m = nodes[j];
          const dist = Math.hypot(n.x - m.x, n.y - m.y);
          if (dist < 130) {
            ctx.strokeStyle = `rgba(16, 185, 129, ${(1 - dist / 130) * 0.25})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(n.x, n.y);
            ctx.lineTo(m.x, m.y);
            ctx.stroke();
          }
        }
      }
      if (!prefersReduced) {
        rafId = requestAnimationFrame(draw);
      }
    };

    resize();
    draw();
    window.addEventListener('resize', resize);
    return () => {
      window.removeEventListener('resize', resize);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [nativeView]);

  // Live server-proxied crypto feed (/api/crypto-feed with direct Binance/CoinGecko failover for static hosts)
  const fetchLiveCrypto = useCallback(async (force = false) => {
    const applyPriceMap = (
      prices: Record<
        string,
        {
          symbol: string;
          name: string;
          price: number;
          previousClose: number;
          high24h?: number;
          low24h?: number;
          changePercent: number;
          history?: number[];
        }
      >,
      source: string,
      updatedIso?: string
    ) => {
      setCryptoMap((prev) => {
        const next = { ...prev };
        for (const [sym, q] of Object.entries(prices)) {
          if (!next[sym] || !Number.isFinite(q.price) || q.price <= 0) continue;
          const cur = next[sym];
          const base =
            Number.isFinite(q.previousClose) && q.previousClose > 0
              ? q.previousClose
              : q.price / (1 + (q.changePercent || 0) / 100);
          const history =
            Array.isArray(q.history) && q.history.length >= 6
              ? q.history.slice(-45)
              : [...cur.history, q.price].slice(-45);
          next[sym] = {
            ...cur,
            name: q.name || cur.name,
            prev: cur.price,
            price: q.price,
            base,
            high24h: q.high24h,
            low24h: q.low24h,
            changePercent: q.changePercent,
            history,
          };
        }
        return next;
      });
      setCryptoFeedSource(source);
      setCryptoUpdatedAt(
        new Date(updatedIso || Date.now()).toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
      setCryptoFeedStatus('live');
    };

    try {
      const res = await fetch(force ? '/api/crypto-feed?refresh=1' : '/api/crypto-feed');
      const raw = await res.text();
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = JSON.parse(raw) as {
        source?: string;
        updatedAt?: string;
        prices?: Record<
          string,
          {
            symbol: string;
            name: string;
            price: number;
            previousClose: number;
            high24h?: number;
            low24h?: number;
            changePercent: number;
            history?: number[];
          }
        >;
      };
      if (!data.prices || Object.keys(data.prices).length === 0) throw new Error('empty');
      applyPriceMap(data.prices, data.source || 'Binance Spot', data.updatedAt);
      return;
    } catch {
      // Fallback 1: Direct Binance Spot API (works on static-only hosts too)
      try {
        const resp = await fetch(
          'https://api.binance.com/api/v3/ticker/24hr?symbols=%5B%22BTCUSDT%22,%22ETHUSDT%22,%22SOLUSDT%22%5D'
        );
        if (!resp.ok) throw new Error('binance');
        const rows = (await resp.json()) as Array<{
          symbol?: string;
          lastPrice?: string;
          openPrice?: string;
          prevClosePrice?: string;
          highPrice?: string;
          lowPrice?: string;
          priceChangePercent?: string;
        }>;
        const map: Record<string, { sym: string; name: string }> = {
          BTCUSDT: { sym: 'BTC', name: 'Bitcoin' },
          ETHUSDT: { sym: 'ETH', name: 'Ethereum' },
          SOLUSDT: { sym: 'SOL', name: 'Solana' },
        };
        const prices: Record<
          string,
          {
            symbol: string;
            name: string;
            price: number;
            previousClose: number;
            high24h?: number;
            low24h?: number;
            changePercent: number;
          }
        > = {};
        for (const row of rows) {
          const meta = row.symbol ? map[row.symbol] : undefined;
          const price = Number(row.lastPrice);
          const open = Number(row.openPrice || row.prevClosePrice);
          const high = Number(row.highPrice);
          const low = Number(row.lowPrice);
          const pct = Number(row.priceChangePercent);
          if (meta && Number.isFinite(price) && price > 0) {
            prices[meta.sym] = {
              symbol: meta.sym,
              name: meta.name,
              price,
              previousClose: Number.isFinite(open) && open > 0 ? open : price,
              high24h: Number.isFinite(high) && high > 0 ? high : price,
              low24h: Number.isFinite(low) && low > 0 ? low : price,
              changePercent: Number.isFinite(pct) ? Number(pct.toFixed(2)) : 0,
            };
          }
        }
        if (Object.keys(prices).length > 0) {
          applyPriceMap(prices, 'Binance Spot');
          return;
        }
      } catch {
        // Fallback 2: CoinGecko
      }

      try {
        const resp = await fetch(
          'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana&vs_currencies=usd&include_24hr_change=true'
        );
        if (!resp.ok) throw new Error('cg');
        const data = (await resp.json()) as Record<string, { usd?: number; usd_24h_change?: number }>;
        const prices: Record<
          string,
          { symbol: string; name: string; price: number; previousClose: number; changePercent: number }
        > = {};
        const defs = [
          { id: 'bitcoin', sym: 'BTC', name: 'Bitcoin' },
          { id: 'ethereum', sym: 'ETH', name: 'Ethereum' },
          { id: 'solana', sym: 'SOL', name: 'Solana' },
        ];
        for (const d of defs) {
          const row = data[d.id];
          if (row?.usd && Number.isFinite(row.usd) && row.usd > 0) {
            const pct = Number.isFinite(row.usd_24h_change) ? Number(Number(row.usd_24h_change).toFixed(2)) : 0;
            prices[d.sym] = {
              symbol: d.sym,
              name: d.name,
              price: row.usd,
              previousClose: row.usd / (1 + pct / 100),
              changePercent: pct,
            };
          }
        }
        if (Object.keys(prices).length > 0) {
          applyPriceMap(prices, 'CoinGecko');
          return;
        }
      } catch {
        // Handled below
      }

      setCryptoFeedStatus('fallback');
    }
  }, []);

  const fetchLiveStocks = useCallback(async () => {
    try {
      const res = await fetch('/api/stocks?symbols=AAPL,NVDA,TSLA,MSFT');
      if (!res.ok) throw new Error('stocks offline');
      const data = (await res.json()) as {
        quotes?: {
          symbol: string;
          name: string;
          price: number;
          previousClose: number;
          changePercent?: number;
          history?: number[];
        }[];
      };
      if (!Array.isArray(data.quotes) || data.quotes.length === 0) {
        throw new Error('empty');
      }
      setStocksMap((prev) => {
        const next = { ...prev };
        for (const q of data.quotes!) {
          if (!next[q.symbol] || typeof q.price !== 'number') continue;
          const cur = next[q.symbol];
          const hist =
            Array.isArray(q.history) && q.history.length >= 6
              ? q.history.slice(-45)
              : [...cur.history, q.price].slice(-45);
          next[q.symbol] = {
            ...cur,
            name: q.name || cur.name,
            prev: cur.price,
            price: q.price,
            base: q.previousClose > 0 ? q.previousClose : cur.base,
            changePercent: q.changePercent,
            history: hist,
          };
        }
        return next;
      });
      setStockFeedStatus('live');
    } catch {
      setStockFeedStatus('fallback');
    }
  }, []);

  const handleManualMarketRefresh = useCallback(async () => {
    setMarketRefreshing(true);
    try {
      await Promise.all([fetchLiveCrypto(true), fetchLiveStocks()]);
    } finally {
      setMarketRefreshing(false);
    }
  }, [fetchLiveCrypto, fetchLiveStocks]);

  useEffect(() => {
    void fetchLiveCrypto(false);
    void fetchLiveStocks();

    const cryptoTimer = window.setInterval(() => {
      void fetchLiveCrypto(false);
    }, 12_000);
    const stockTimer = window.setInterval(() => {
      void fetchLiveStocks();
    }, 30_000);

    // Subtle micro-interpolation ONLY for the internal SLV reference token (never drifts real API coins)
    const tickTimer = window.setInterval(() => {
      setCryptoMap((prev) => {
        const slv = prev.SLV;
        if (!slv) return prev;
        const delta = (Math.random() - 0.5) * (slv.price * 0.0012);
        const price = Math.max(0.1, Number((slv.price + delta).toFixed(4)));
        return {
          ...prev,
          SLV: {
            ...slv,
            prev: slv.price,
            price,
            history: [...slv.history, price].slice(-45),
          },
        };
      });
    }, 3000);

    return () => {
      window.clearInterval(cryptoTimer);
      window.clearInterval(stockTimer);
      window.clearInterval(tickTimer);
    };
  }, [fetchLiveCrypto, fetchLiveStocks]);

  // Real public blockchain telemetry (on mount + every 30s)
  const fetchChainTelemetry = useCallback(async (forceRefresh = false) => {
    setChainsLoading(true);
    try {
      const res = await fetch(
        forceRefresh ? '/api/chain-telemetry?refresh=1' : '/api/chain-telemetry'
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as {
        updatedAt: string;
        chains: LiveChainTelemetry[];
      };
      if (Array.isArray(data.chains)) {
        setChains(data.chains);
        setChainsUpdatedAt(data.updatedAt);
        setChainsError(null);
      }
    } catch {
      setChainsError('Public RPC endpoints temporarily unreachable.');
    } finally {
      setChainsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchChainTelemetry(false);
    const timer = window.setInterval(() => {
      fetchChainTelemetry(false);
    }, 30000);
    return () => window.clearInterval(timer);
  }, [fetchChainTelemetry]);

  // Generate scannable QR code whenever active gateway invoice changes
  useEffect(() => {
    let active = true;
    if (!gwInvoice?.address) {
      setGwQrDataUrl('');
      return;
    }
    QRCode.toDataURL(gwInvoice.address, {
      width: 220,
      margin: 2,
      color: { dark: '#0B1526', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setGwQrDataUrl(url);
      })
      .catch(() => {
        if (active) setGwQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [gwInvoice?.address]);

  // Load recent gateway invoices for signed-in member
  const loadSavedInvoices = useCallback(async () => {
    if (!ownerUid || !state) {
      setSavedInvoices([]);
      return;
    }
    try {
      const q = query(
        collection(db, 'gatewayInvoices'),
        where('ownerId', '==', ownerUid),
        orderBy('createdAt', 'desc'),
        limit(10)
      );
      const snap = await getDocs(q);
      setSavedInvoices(
        snap.docs.map(
          (d) => ({ id: d.id, ...(d.data() as Omit<GatewayInvoiceRecord, 'id'>) })
        )
      );
    } catch {
      // Non-fatal if composite index is still building
    }
  }, [ownerUid, state]);

  useEffect(() => {
    loadSavedInvoices();
  }, [loadSavedInvoices]);

  // Format market prices honoring global multi-currency switcher (USD, EUR, GBP, JPY, INR)
  const formatMarketPrice = useCallback(
    (usdPrice: number) => {
      const val = usdPrice * activeRate;
      const isZeroDec = currency === 'JPY';
      const locale =
        currency === 'INR'
          ? 'en-IN'
          : currency === 'EUR'
          ? 'de-DE'
          : currency === 'GBP'
          ? 'en-GB'
          : currency === 'JPY'
          ? 'ja-JP'
          : 'en-US';
      if (usdPrice < 10) {
        return `${currencySymbol}${val.toFixed(isZeroDec ? 0 : currency === 'INR' ? 2 : 4)}`;
      }
      return `${currencySymbol}${val.toLocaleString(locale, {
        minimumFractionDigits: isZeroDec ? 0 : 2,
        maximumFractionDigits: isZeroDec ? 0 : 2,
      })}`;
    },
    [currency, activeRate, currencySymbol]
  );

  const activeMap = activeMarket === 'stocks' ? stocksMap : cryptoMap;
  const currentAsset = activeMap[activeSymbol] || Object.values(activeMap)[0];
  const pairSuffix = activeMarket === 'stocks' ? 'USD' : 'USDT';
  const currentPct =
    typeof currentAsset?.changePercent === 'number' && Number.isFinite(currentAsset.changePercent)
      ? currentAsset.changePercent
      : currentAsset && currentAsset.base > 0
      ? ((currentAsset.price - currentAsset.base) / currentAsset.base) * 100
      : 0;
  const isCurrentUp = currentPct >= 0;
  const currentHigh =
    typeof currentAsset?.high24h === 'number' && currentAsset.high24h > 0
      ? currentAsset.high24h
      : currentAsset?.history.length
      ? Math.max(...currentAsset.history)
      : currentAsset?.price || 0;
  const currentLow =
    typeof currentAsset?.low24h === 'number' && currentAsset.low24h > 0
      ? currentAsset.low24h
      : currentAsset?.history.length
      ? Math.min(...currentAsset.history)
      : currentAsset?.price || 0;

  const chartData = useMemo(
    () =>
      (currentAsset?.history || []).map((val, idx) => ({
        idx,
        value:
          currency === 'JPY'
            ? Math.round(val * activeRate)
            : Number((val * activeRate).toFixed(currency === 'INR' ? 2 : 4)),
      })),
    [currentAsset?.history, currency, activeRate]
  );

  const filteredLaws = useMemo(() => {
    const q = lawsQuery.trim().toLowerCase();
    return GLOBAL_LAWS.filter((item) => {
      const matchRegion = lawsRegion === 'All' || item.region === lawsRegion;
      const matchQ =
        !q ||
        item.country.toLowerCase().includes(q) ||
        item.regulator.toLowerCase().includes(q) ||
        item.status.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q);
      return matchRegion && matchQ;
    });
  }, [lawsRegion, lawsQuery]);

  const handleSwitchMarketTab = (tab: 'crypto' | 'stocks') => {
    setActiveMarket(tab);
    setActiveSymbol(tab === 'stocks' ? 'AAPL' : 'BTC');
  };

  const handleAdminClick = () => {
    if (onRequestAdmin) {
      onRequestAdmin();
      return;
    }
    if (isAdmin && onNavigate) {
      onNavigate('admin');
      return;
    }
    setAdminModalOpen(true);
  };

  const handleWalletOpen = (tab: 'deposit' | 'withdraw' = 'deposit') => {
    setWalletTab(tab);
    setWalletMsg(null);
    setWalletModalOpen(true);
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = contactName.trim().slice(0, 100);
    const email = contactEmail.trim().slice(0, 160);
    const msg = contactMessage.trim().slice(0, 2000);
    if (name.length < 2) {
      setContactStatus({ type: 'error', text: 'Please enter your full name (at least 2 characters).' });
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      setContactStatus({ type: 'error', text: 'Please enter a valid email address.' });
      return;
    }
    if (msg.length < 5) {
      setContactStatus({ type: 'error', text: 'Please enter a message of at least 5 characters.' });
      return;
    }

    setContactSubmitting(true);
    try {
      if (isAuthenticated && onCreateTicket) {
        onCreateTicket(
          `Portal Inquiry from ${name}`,
          'General',
          'Normal',
          `From: ${name} (${email})\n\n${msg}`
        );
        setContactStatus({
          type: 'success',
          text: 'Message submitted to Support Tickets! Our team will reply directly inside your portal.',
        });
      } else {
        const refNum = `${Date.now()}`;
        const inquiryId = `inq-${refNum}`;
        const createdAtLabel = new Date().toLocaleString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
        await setDoc(doc(db, 'publicInquiries', inquiryId), {
          name,
          email,
          message: msg,
          source: 'Solis Vault Portal',
          status: 'New',
          createdAtLabel,
          createdAt: serverTimestamp(),
        });
        const displayRef = `INQ-${refNum.slice(-6)}`;
        setContactStatus({
          type: 'success',
          text: `Inquiry received (Ref: ${displayRef}). Our team will follow up at ${email}.`,
        });
      }
      setContactMessage('');
    } catch {
      setContactStatus({
        type: 'error',
        text: 'Could not send your inquiry right now. Please try again in a moment.',
      });
    } finally {
      setContactSubmitting(false);
      setTimeout(() => setContactStatus(null), 8000);
    }
  };

  const handleGatewayCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    const orderId = (gwOrderId.trim() || `INV-SV-${Date.now().toString().slice(-6)}`).slice(0, 64);
    const amount = Number.parseFloat(gwAmount) || 0;
    if (amount < 1 || amount > 1_000_000) return;

    const now = new Date();
    const expires = new Date(now.getTime() + 30 * 60 * 1000);
    const createdAtLabel = now.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    const expiresAtLabel = expires.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const address = GATEWAY_NETWORK_ADDRS[gwNetwork];

    setGwVerifyResult(null);
    setGwTxHash('');

    if (ownerUid && state) {
      setGwCreating(true);
      try {
        const invoiceDocId = `gwinv-${Date.now()}`;
        const payload = {
          ownerId: ownerUid,
          memberId: state.profile.memberId,
          orderId,
          amount,
          network: gwNetwork,
          address,
          status: 'Pending' as const,
          createdAtLabel,
          expiresAtLabel,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await setDoc(doc(db, 'gatewayInvoices', invoiceDocId), payload);
        const createdInvoice = {
          id: invoiceDocId,
          orderId,
          amount,
          network: gwNetwork,
          address,
          expiresAtLabel,
          status: 'Pending' as const,
        };
        setGwInvoice(createdInvoice);
        setSavedInvoices((prev) => [
          {
            id: invoiceDocId,
            ownerId: ownerUid,
            memberId: state.profile.memberId,
            orderId,
            amount,
            network: gwNetwork,
            address,
            status: 'Pending',
            createdAtLabel,
            expiresAtLabel,
          },
          ...prev.slice(0, 9),
        ]);
      } catch {
        setGwInvoice({
          orderId,
          amount,
          network: gwNetwork,
          address,
          expiresAtLabel,
          status: 'Pending',
        });
      } finally {
        setGwCreating(false);
      }
    } else {
      setGwInvoice({
        orderId,
        amount,
        network: gwNetwork,
        address,
        expiresAtLabel,
        status: 'Pending',
      });
    }
  };

  const handleVerifyGatewayTx = async () => {
    if (!gwInvoice) return;
    const cleaned = gwTxHash.trim();
    if (!cleaned || cleaned.length < 16 || !/^[a-zA-Z0-9]+$/.test(cleaned)) {
      setGwVerifyResult({
        verified: false,
        status: 'invalid',
        message: 'Enter a valid alphanumeric transaction hash (16–128 chars).',
      });
      return;
    }
    setGwVerifying(true);
    setGwVerifyResult(null);
    try {
      const res = await fetch(
        `/api/verify-tx?network=${encodeURIComponent(gwInvoice.network)}&txHash=${encodeURIComponent(cleaned)}`
      );
      const data = await res.json();
      setGwVerifyResult(data);
    } catch {
      setGwVerifyResult({
        verified: false,
        status: 'error',
        message: 'Could not reach verification API. You can still submit for manual review.',
      });
    } finally {
      setGwVerifying(false);
    }
  };

  const handleSubmitGatewayPayment = async () => {
    if (!gwInvoice || !onSubmitDeposit) return;
    const cleaned = gwTxHash.trim();
    if (!cleaned || cleaned.length < 16 || cleaned.length > 128 || !/^[a-zA-Z0-9]+$/.test(cleaned)) {
      setGwVerifyResult({
        verified: false,
        status: 'invalid',
        message: 'Provide a valid on-chain transaction hash (16–128 alphanumeric chars).',
      });
      return;
    }
    setGwSubmittingTx(true);
    try {
      const ok = await onSubmitDeposit(
        gwInvoice.amount,
        `USDT (${gwInvoice.network})`,
        cleaned,
        gwVerifyResult
          ? { verified: Boolean(gwVerifyResult.verified), blockNumber: gwVerifyResult.blockNumber ?? null }
          : undefined,
        gwInvoice.id
      );
      if (ok !== false) {
        setGwInvoice((prev) => (prev ? { ...prev, status: 'Submitted' } : null));
        if (gwInvoice.id) {
          setSavedInvoices((prev) =>
            prev.map((inv) =>
              inv.id === gwInvoice.id ? { ...inv, status: 'Submitted', txHash: cleaned } : inv
            )
          );
        }
        setGwTxHash('');
      }
    } finally {
      setGwSubmittingTx(false);
    }
  };

  const handleExportMemberJson = () => {
    if (!state) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      memberId: state.profile.memberId,
      accountStatus: state.accountStatus,
      balances: {
        incomeWallet: state.incomeWallet,
        activationWallet: state.activationWallet,
        totalEarning: state.totalEarning,
        totalStaked: state.totalStaked,
        levelEarning: state.levelEarning,
        slvBalance: state.slvBalance,
      },
      transactions: state.transactions.slice(0, 50),
      withdrawals: state.withdrawals.slice(0, 50),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `solisvault-${state.profile.memberId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const currentFeedStatus = activeMarket === 'stocks' ? stockFeedStatus : cryptoFeedStatus;
  const referralUrl = state
    ? `${typeof window !== 'undefined' ? window.location.origin : 'https://solisvault.site'}/?ref=${state.profile.memberId}`
    : 'https://solisvault.site';

  const lawBadgeClass = (color: 'emerald' | 'sky' | 'rose') => {
    if (color === 'emerald') return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
    if (color === 'rose') return 'bg-rose-500/15 text-rose-400 border-rose-500/30';
    return 'bg-sky-500/15 text-sky-400 border-sky-500/30';
  };

  const outerWrapperClass = nativeView
    ? 'w-full min-h-[calc(100vh-4rem)] flex items-start justify-center py-6 px-3 bg-[#02050b] rounded-2xl border border-slate-800/70'
    : embedded
    ? 'w-full rounded-2xl overflow-hidden border border-slate-800/80 shadow-2xl'
    : 'w-full min-h-screen';

  const shellClass = nativeView
    ? 'w-[412px] max-w-full h-[840px] max-h-[calc(100vh-6rem)] rounded-[38px] border-[6px] border-slate-800 shadow-[0_30px_80px_rgba(0,0,0,0.75),0_0_0_1px_rgba(16,185,129,0.3)] overflow-y-auto overflow-x-hidden relative bg-[#050B14] text-slate-100 pb-20'
    : 'w-full min-h-[calc(100vh-6rem)] relative bg-[#050B14] text-slate-100 overflow-x-hidden pb-16 md:pb-0';

  const navLinks = [
    { id: 'home', label: 'Home' },
    { id: 'about', label: 'About Us' },
    { id: 'ecosystem', label: 'Ecosystem' },
    { id: 'partnerships', label: 'Partnerships' },
    { id: 'news', label: 'News' },
    { id: 'contact', label: 'Contact Us' },
  ];

  return (
    <div className={outerWrapperClass}>
      <div
        ref={shellRef}
        className={`${shellClass} bg-[radial-gradient(circle_at_12%_10%,rgba(16,185,129,0.09),transparent_36%),radial-gradient(circle_at_88%_18%,rgba(56,189,248,0.08),transparent_34%)]`}
      >
        {/* STICKY NAVBAR */}
        <header className="sticky top-0 z-40 bg-[#050B14]/88 backdrop-blur-xl border-b border-slate-800/80">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
            {/* Brand */}
            <button
              type="button"
              onClick={() => scrollToSection('home')}
              className="flex items-center gap-2.5 shrink-0 cursor-pointer"
            >
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400/15 to-sky-500/15 border border-emerald-400/40 flex items-center justify-center shadow-lg shadow-emerald-500/20">
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M12 2.5L20 7.2V16.8L12 21.5L4 16.8V7.2L12 2.5Z"
                    stroke="#34D399"
                    strokeWidth="1.75"
                  />
                  <path
                    d="M12 6.5L16.5 9.2V14.8L12 17.5L7.5 14.8V9.2L12 6.5Z"
                    fill="#0284C7"
                    fillOpacity="0.28"
                    stroke="#38BDF8"
                    strokeWidth="1.4"
                  />
                  <circle cx="12" cy="12" r="1.8" fill="#34D399" />
                </svg>
              </div>
              <span className="text-base font-extrabold tracking-tight text-white whitespace-nowrap">
                SOLIS<span className="text-emerald-400"> VAULT</span>
              </span>
            </button>

            {/* Desktop Links */}
            {!nativeView && (
              <nav className="hidden xl:flex items-center gap-1">
                {navLinks.map((link) => (
                  <button
                    key={link.id}
                    type="button"
                    onClick={() => scrollToSection(link.id)}
                    className={`px-3.5 py-1.5 rounded-full text-xs transition cursor-pointer whitespace-nowrap ${
                      activeNav === link.id
                        ? 'font-bold bg-gradient-to-r from-emerald-400 to-sky-500 text-slate-950'
                        : 'font-semibold text-slate-300 hover:text-white'
                    }`}
                  >
                    {link.label}
                  </button>
                ))}
              </nav>
            )}

            {/* Desktop Actions */}
            {!nativeView && (
              <div className="hidden md:flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => scrollToSection('trading')}
                  className="px-3 py-1.5 rounded-full text-xs font-bold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 hover:bg-emerald-500/20 transition inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>Live Prices</span>
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('gateway')}
                  className="px-3 py-1.5 rounded-full text-xs font-bold text-sky-300 bg-sky-500/10 border border-sky-500/30 hover:bg-sky-500/20 transition inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Gateway</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleWalletOpen('deposit')}
                  className="px-3 py-1.5 rounded-full text-xs font-bold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 hover:bg-emerald-500/20 transition inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Wallet className="w-3.5 h-3.5" />
                  <span>Wallet</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDbModalOpen(true)}
                  className="px-3 py-1.5 rounded-full text-xs font-bold text-cyan-300 bg-cyan-500/10 border border-cyan-500/30 hover:bg-cyan-500/20 transition inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Database className="w-3.5 h-3.5" />
                  <span>Database</span>
                </button>
                <button
                  type="button"
                  onClick={handleAdminClick}
                  className="px-3 py-1.5 rounded-full text-xs font-bold text-amber-300 bg-amber-500/10 border border-amber-500/30 hover:bg-amber-500/20 transition inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>Admin</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPwaInstallStatus(null);
                    setAppModalOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-full text-xs font-bold text-teal-300 bg-teal-500/10 border border-teal-500/30 hover:bg-teal-500/20 transition inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Get App</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNativeView((prev) => !prev)}
                  className="px-3 py-1.5 rounded-full text-xs font-bold text-sky-300 bg-sky-500/10 border border-sky-500/30 hover:bg-sky-500/20 transition inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Native View</span>
                </button>
                {isAuthenticated && state ? (
                  <button
                    type="button"
                    onClick={() => onNavigate?.('dashboard')}
                    className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-gradient-to-r from-emerald-400 to-sky-500 text-slate-950 hover:from-emerald-300 hover:to-sky-400 transition cursor-pointer whitespace-nowrap"
                  >
                    {state.profile.fullName.split(' ')[0]} · Dashboard
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onRequestAuth?.()}
                    className="px-3.5 py-1.5 rounded-full text-xs font-bold bg-gradient-to-r from-emerald-400 to-sky-500 text-slate-950 hover:from-emerald-300 hover:to-sky-400 transition cursor-pointer whitespace-nowrap"
                  >
                    Login / Sign Up
                  </button>
                )}
              </div>
            )}

            {/* Mobile / Native View Right Controls */}
            <div className={nativeView ? 'flex items-center gap-1.5' : 'flex xl:hidden items-center gap-1.5'}>
              {nativeView && (
                <button
                  type="button"
                  onClick={() => setNativeView(false)}
                  className="px-2.5 py-1.5 rounded-full text-[11px] font-bold text-sky-300 bg-sky-500/15 border border-sky-500/30 cursor-pointer"
                >
                  Desktop View
                </button>
              )}
              <button
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white cursor-pointer"
                aria-label="Toggle menu"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {/* Mobile / Native Dropdown */}
          {mobileMenuOpen && (
            <div className="px-4 pb-4 pt-2 border-t border-slate-800/80 bg-[#070E1A] space-y-1">
              {navLinks.map((link) => (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => scrollToSection(link.id)}
                  className="w-full text-left px-4 py-2 rounded-xl text-sm font-semibold text-slate-200 hover:bg-slate-900 cursor-pointer"
                >
                  {link.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => scrollToSection('trading')}
                className="w-full text-left px-4 py-2 rounded-xl text-sm font-bold text-emerald-400 hover:bg-slate-900 cursor-pointer"
              >
                Live Prices
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleWalletOpen('deposit');
                }}
                className="w-full text-left px-4 py-2 rounded-xl text-sm font-bold text-emerald-300 hover:bg-slate-900 cursor-pointer"
              >
                Deposit &amp; Withdraw
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setDbModalOpen(true);
                }}
                className="w-full text-left px-4 py-2 rounded-xl text-sm font-bold text-cyan-300 hover:bg-slate-900 cursor-pointer"
              >
                Database Explorer
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleAdminClick();
                }}
                className="w-full text-left px-4 py-2 rounded-xl text-sm font-bold text-amber-300 hover:bg-slate-900 cursor-pointer"
              >
                Admin Console
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setPwaInstallStatus(null);
                  setAppModalOpen(true);
                }}
                className="w-full text-left px-4 py-2 rounded-xl text-sm font-bold text-teal-300 hover:bg-slate-900 cursor-pointer"
              >
                Install App (Mobile / Desktop)
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setNativeView((prev) => !prev);
                }}
                className="w-full text-left px-4 py-2 rounded-xl text-sm font-bold text-sky-400 hover:bg-slate-900 cursor-pointer"
              >
                {nativeView ? 'Switch to Desktop View' : 'Toggle Native Mobile View'}
              </button>
              {isAuthenticated && onSignOut ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onSignOut();
                  }}
                  className="w-full text-left px-4 py-2 rounded-xl text-sm font-bold text-rose-400 hover:bg-slate-900 cursor-pointer"
                >
                  Sign Out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onRequestAuth?.();
                  }}
                  className="w-full text-left px-4 py-2 rounded-xl text-sm font-bold text-emerald-300 hover:bg-slate-900 cursor-pointer"
                >
                  Login / Sign Up
                </button>
              )}
            </div>
          )}
        </header>

        {/* HERO SECTION */}
        <section
          id="sd-portal-home"
          className="relative overflow-hidden border-b border-slate-800/60 bg-[#050B14] bg-[radial-gradient(circle_at_20%_20%,rgba(16,185,129,0.14),transparent_45%),radial-gradient(circle_at_80%_35%,rgba(56,189,248,0.14),transparent_48%)]"
        >
          <canvas
            ref={heroCanvasRef}
            className="absolute inset-0 w-full h-full pointer-events-none opacity-65"
          />
          <div
            className={`relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 ${
              nativeView
                ? 'grid grid-cols-1 gap-8'
                : 'lg:pt-20 lg:pb-24 grid grid-cols-1 lg:grid-cols-12 gap-10'
            } items-center`}
          >
            {/* Left Copy */}
            <div className={nativeView ? 'space-y-5' : 'lg:col-span-7 space-y-6'}>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>Global Digital Assets Ecosystem</span>
              </div>
              <h1
                className={`${
                  nativeView ? 'text-3xl' : 'text-4xl sm:text-5xl lg:text-6xl'
                } font-black tracking-tight leading-[1.08] text-white`}
              >
                Building the Future of{' '}
                <span className="bg-gradient-to-r from-emerald-400 to-sky-400 bg-clip-text text-transparent">
                  Digital Assets
                </span>
                , Real Estate &amp; Global Commerce.
              </h1>
              <p className="text-sm sm:text-base text-slate-300 max-w-xl leading-relaxed">
                Welcome to <strong className="text-white">Solis Vault</strong> — a worldwide crypto
                solutions ecosystem connecting digital assets, real-world infrastructure, and global
                e-commerce powered by innovation, utility, and sustainable growth.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => scrollToSection('ecosystem')}
                  className="px-6 py-3 rounded-full bg-gradient-to-r from-emerald-400 to-sky-500 text-slate-950 font-extrabold text-sm shadow-lg shadow-emerald-500/20 hover:from-emerald-300 hover:to-sky-400 transition inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>Explore Our Ecosystem</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleWalletOpen('deposit')}
                  className="px-6 py-3 rounded-full bg-slate-900/80 border border-emerald-500/40 text-emerald-300 font-bold text-sm hover:bg-slate-800 transition inline-flex items-center gap-2 cursor-pointer"
                >
                  <Wallet className="w-4 h-4" />
                  <span>Deposit / Withdraw</span>
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('trading')}
                  className="px-6 py-3 rounded-full bg-slate-900/80 border border-sky-500/40 text-sky-300 font-bold text-sm hover:bg-slate-800 transition inline-flex items-center gap-2 cursor-pointer"
                >
                  <Activity className="w-4 h-4" />
                  <span>Live Price Feed</span>
                </button>
              </div>
            </div>

            {/* Right Coin Graphic */}
            <div className={nativeView ? 'flex justify-center' : 'lg:col-span-5 flex items-center justify-center'}>
              <div
                className={`relative ${
                  nativeView ? 'w-56 h-56' : 'w-64 h-64 sm:w-80 sm:h-80'
                } flex items-center justify-center sv-float-coin`}
              >
                <div className="absolute inset-0 rounded-full bg-gradient-to-br from-emerald-500/25 via-sky-500/20 to-transparent blur-3xl" />
                <div
                  className={`relative ${
                    nativeView ? 'w-44 h-44' : 'w-48 h-48 sm:w-60 sm:h-60'
                  } rounded-full bg-gradient-to-br from-emerald-400 via-sky-500 to-blue-600 p-1.5 shadow-2xl shadow-sky-500/30`}
                >
                  <div className="w-full h-full rounded-full bg-[#070E1A] flex flex-col items-center justify-center border border-emerald-400/40">
                    <div
                      className={`${
                        nativeView ? 'w-14 h-14' : 'w-16 h-16 sm:w-20 sm:h-20'
                      } rounded-2xl bg-gradient-to-br from-emerald-400/20 to-sky-500/20 border border-emerald-400/50 flex items-center justify-center shadow-lg`}
                    >
                      <svg
                        className={nativeView ? 'w-9 h-9' : 'w-11 h-11 sm:w-12 sm:h-12'}
                        viewBox="0 0 24 24"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M12 2.5L20 7.2V16.8L12 21.5L4 16.8V7.2L12 2.5Z"
                          stroke="#34D399"
                          strokeWidth="1.75"
                        />
                        <path
                          d="M12 6.5L16.5 9.2V14.8L12 17.5L7.5 14.8V9.2L12 6.5Z"
                          fill="#0284C7"
                          fillOpacity="0.32"
                          stroke="#38BDF8"
                          strokeWidth="1.4"
                        />
                        <circle cx="12" cy="12" r="1.9" fill="#34D399" />
                      </svg>
                    </div>
                    <span className="mt-3 text-xs font-mono font-bold tracking-[0.2em] text-emerald-400">
                      SOLIS VAULT
                    </span>
                    <span className="text-[10px] font-mono text-sky-300 mt-0.5">
                      500M MAX SUPPLY
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Stat KPI Ribbon */}
          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-12">
            <div
              className={`bg-[#070E1A]/85 backdrop-blur-md border border-slate-800/80 rounded-2xl p-5 sm:p-6 grid ${
                nativeView
                  ? 'grid-cols-2 gap-4'
                  : 'grid-cols-2 lg:grid-cols-4 gap-6 lg:divide-x divide-slate-800/80'
              }`}
            >
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                  <Coins className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xl font-black text-white">500M</div>
                  <div className="text-[11px] text-slate-400">Max SLV Supply</div>
                </div>
              </div>
              <div className={`flex items-center gap-3.5 ${nativeView ? '' : 'lg:pl-6'}`}>
                <div className="w-11 h-11 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0">
                  <Layers className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xl font-black text-white">3 Pillars</div>
                  <div className="text-[11px] text-slate-400">Integrated Ecosystem</div>
                </div>
              </div>
              <div className={`flex items-center gap-3.5 ${nativeView ? '' : 'lg:pl-6'}`}>
                <div className="w-11 h-11 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-400 shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xl font-black text-white">Global</div>
                  <div className="text-[11px] text-slate-400">Town Development</div>
                </div>
              </div>
              <div className={`flex items-center gap-3.5 ${nativeView ? '' : 'lg:pl-6'}`}>
                <div className="w-11 h-11 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
                  <ShoppingCart className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xl font-black text-white">24/7</div>
                  <div className="text-[11px] text-slate-400">E-Commerce Utility</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* REAL-TIME CRYPTO & STOCK MARKET TRACKER */}
        <section
          id="sd-portal-trading"
          className="py-14 sm:py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full space-y-6"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-emerald-400">
                Live Market API
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-white mt-1">
                Real-Time Crypto &amp; Stock Market
              </h2>
              <p className="text-xs sm:text-sm text-slate-400 mt-1">
                Live server-cached Crypto Feed (Yahoo / Binance / CoinGecko failover) + live stock quotes (view-only).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex p-1 rounded-full bg-[#070E1A] border border-slate-800 gap-1">
                <button
                  type="button"
                  onClick={() => handleSwitchMarketTab('crypto')}
                  className={`px-3.5 py-1.5 rounded-full text-[11px] font-bold transition cursor-pointer ${
                    activeMarket === 'crypto'
                      ? 'bg-gradient-to-r from-emerald-400 to-sky-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Crypto
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchMarketTab('stocks')}
                  className={`px-3.5 py-1.5 rounded-full text-[11px] font-bold transition cursor-pointer ${
                    activeMarket === 'stocks'
                      ? 'bg-gradient-to-r from-emerald-400 to-sky-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Stocks
                </button>
              </div>
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-mono font-bold">
                <span
                  className={`w-2 h-2 rounded-full animate-pulse ${
                    currentFeedStatus === 'live' ? 'bg-emerald-400' : 'bg-sky-400'
                  }`}
                />
                <span>
                  {currentFeedStatus === 'live'
                    ? activeMarket === 'crypto'
                      ? `Live · ${cryptoFeedSource}${cryptoUpdatedAt ? ` (${cryptoUpdatedAt})` : ''}`
                      : 'Live · Yahoo Finance'
                    : currentFeedStatus === 'connecting'
                    ? 'Connecting API...'
                    : 'Live Feed (Retrying...)'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleManualMarketRefresh()}
                disabled={marketRefreshing}
                aria-label="Refresh live market prices"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#070E1A] border border-slate-700 hover:border-emerald-400/60 text-xs font-semibold text-slate-200 hover:text-white transition cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${marketRefreshing ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {/* Ticker Grid */}
          <div className={`grid ${nativeView ? 'grid-cols-2' : 'grid-cols-2 lg:grid-cols-4'} gap-3 sm:gap-4`}>
            {Object.values(activeMap).map((asset) => {
              const pct =
                typeof asset.changePercent === 'number' && Number.isFinite(asset.changePercent)
                  ? asset.changePercent
                  : asset.base > 0
                  ? ((asset.price - asset.base) / asset.base) * 100
                  : 0;
              const isUp = pct >= 0;
              const isActive = asset.symbol === activeSymbol;
              return (
                <button
                  key={asset.symbol}
                  type="button"
                  onClick={() => setActiveSymbol(asset.symbol)}
                  className={`text-left p-4 rounded-2xl border transition cursor-pointer ${
                    isActive
                      ? 'bg-slate-900 border-emerald-400/70 shadow-lg shadow-emerald-500/10'
                      : 'bg-[#070E1A]/85 border-slate-800/80 hover:border-sky-500/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-white">
                      {asset.symbol}/{pairSuffix}
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                        isUp
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : 'bg-rose-500/15 text-rose-400'
                      }`}
                    >
                      {isUp ? '▲' : '▼'} {Math.abs(pct).toFixed(2)}%
                    </span>
                  </div>
                  <div
                    className={`text-lg sm:text-xl font-mono font-bold mt-2 ${
                      asset.price >= asset.prev ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {formatMarketPrice(asset.price)}
                  </div>
                  <div className="text-[10px] text-slate-500 mt-0.5">{asset.name}</div>
                </button>
              );
            })}
          </div>

          {/* Live Area Chart */}
          <div className="bg-[#070E1A]/85 backdrop-blur-md border border-slate-800/80 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/80 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg sm:text-xl font-black text-white">
                    {activeSymbol} / {pairSuffix}
                  </h3>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-bold ${
                      isCurrentUp
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-rose-500/15 text-rose-400'
                    }`}
                  >
                    {isCurrentUp ? '▲ +' : '▼ '}
                    {currentPct.toFixed(2)}%
                  </span>
                </div>
                <div className="text-2xl sm:text-3xl font-mono font-extrabold text-white mt-1">
                  {formatMarketPrice(currentAsset?.price || 0)}
                </div>
              </div>
              <div className="flex items-center gap-6 text-xs">
                <div>
                  <div className="text-slate-500">24h High</div>
                  <div className="font-mono font-bold text-emerald-400 mt-0.5">
                    {formatMarketPrice(currentHigh)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">24h Low</div>
                  <div className="font-mono font-bold text-rose-400 mt-0.5">
                    {formatMarketPrice(currentLow)}
                  </div>
                </div>
              </div>
            </div>

            <div className="w-full h-64 sm:h-72">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 8, bottom: 4 }}>
                  <defs>
                    <linearGradient id="sdPortalAreaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="5%"
                        stopColor={isCurrentUp ? '#34D399' : '#FB7185'}
                        stopOpacity={0.32}
                      />
                      <stop
                        offset="95%"
                        stopColor={isCurrentUp ? '#34D399' : '#FB7185'}
                        stopOpacity={0}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(148,163,184,0.1)" vertical={false} />
                  <YAxis domain={['auto', 'auto']} hide />
                  <Tooltip
                    formatter={(val: unknown) => {
                      const num = Number(val) || 0;
                      const sym = currency === 'INR' ? '₹' : '$';
                      return [
                        `${sym}${num.toLocaleString(currency === 'INR' ? 'en-IN' : 'en-US', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 4,
                        })}`,
                        `${activeSymbol}/${pairSuffix}`,
                      ];
                    }}
                    labelFormatter={() => ''}
                    contentStyle={{
                      backgroundColor: '#0B1526',
                      border: '1px solid #1E293B',
                      borderRadius: '10px',
                      color: '#F8FAFC',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke={isCurrentUp ? '#34D399' : '#FB7185'}
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#sdPortalAreaGrad)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>

        {/* ABOUT US */}
        <section
          id="sd-portal-about"
          className="py-14 sm:py-20 bg-[#070E1A]/60 border-y border-slate-800/60"
        >
          <div
            className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid ${
              nativeView ? 'grid-cols-1 gap-6' : 'grid-cols-1 lg:grid-cols-2 gap-10'
            } items-center`}
          >
            <div className="space-y-4">
              <span className="text-xs font-bold uppercase tracking-widest text-sky-400">
                About Solis Vault
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-white">
                Connecting Blockchain Utility with Real-World Value
              </h2>
              <p className="text-sm text-slate-300 leading-relaxed">
                Solis Vault is designed to bridge next-generation digital asset management with
                tangible infrastructure and global commerce. Our ecosystem prioritizes security,
                transparent reporting, and sustainable long-term utility.
              </p>
              <div className="grid grid-cols-2 gap-3 pt-2">
                <div className="p-4 rounded-xl bg-[#050B14] border border-slate-800">
                  <div className="text-emerald-400 font-bold text-sm">Heavy Security</div>
                  <div className="text-xs text-slate-400 mt-1">
                    PIN, 2FA, Anti-Phishing &amp; Audit Logs
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-[#050B14] border border-slate-800">
                  <div className="text-sky-400 font-bold text-sm">Global Utility</div>
                  <div className="text-xs text-slate-400 mt-1">
                    USDT-ready infrastructure &amp; payouts
                  </div>
                </div>
              </div>
            </div>
            <div className="bg-[#050B14]/80 border border-slate-800/80 rounded-2xl p-6 sm:p-8 space-y-4">
              <h3 className="text-lg font-bold text-white">Why Choose Solis Vault?</h3>
              <ul className="space-y-3 text-sm text-slate-300">
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  <span>Unified member CRM, referral tracking, and real-time analytics.</span>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
                  <span>Transparent wallet allocation with multi-layer security controls.</span>
                </li>
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  <span>Designed for both desktop command centers and native mobile access.</span>
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* 3 ECOSYSTEM PILLARS */}
        <section
          id="sd-portal-ecosystem"
          className="py-14 sm:py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8"
        >
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs font-bold uppercase tracking-widest text-emerald-400">
              Ecosystem
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-white">Our 3 Core Pillars</h2>
            <p className="text-sm text-slate-400">
              Built to deliver sustainable value across digital finance, real assets, and commerce.
            </p>
          </div>
          <div className={`grid ${nativeView ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-3'} gap-5`}>
            <div className="bg-[#070E1A]/85 border border-slate-800/80 rounded-2xl p-6 space-y-3 hover:border-emerald-500/40 transition">
              <div className="w-12 h-12 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                <Wallet className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-white">1. Digital Assets</h3>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                Secure USDT-focused vaults, staking rewards, and live market price visibility in one
                clean portal.
              </p>
            </div>
            <div className="bg-[#070E1A]/85 border border-slate-800/80 rounded-2xl p-6 space-y-3 hover:border-sky-500/40 transition">
              <div className="w-12 h-12 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400">
                <Building className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-white">2. Real Estate &amp; Infra</h3>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                Long-term town development and infrastructure projects backed by transparent
                treasury tracking.
              </p>
            </div>
            <div className="bg-[#070E1A]/85 border border-slate-800/80 rounded-2xl p-6 space-y-3 hover:border-teal-500/40 transition">
              <div className="w-12 h-12 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-400">
                <Globe className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-white">3. Global Commerce</h3>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                Borderless e-commerce utility, partner referral programs, and instant digital
                settlements.
              </p>
            </div>
          </div>
        </section>

        {/* OUR MOTIVE OF DEVELOPMENT */}
        <section
          id="sd-portal-motive"
          className="py-14 sm:py-20 bg-[#050B14] border-t border-slate-800/60"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="text-center max-w-2xl mx-auto space-y-2">
              <span className="text-xs font-bold uppercase tracking-widest text-sky-400">
                Our Mission &amp; Impact
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-white">
                Our Motive of Development
              </h2>
              <p className="text-sm text-slate-400">
                Driving sustainable, real-world progress by empowering communities and entrepreneurs
                across four key sectors.
              </p>
            </div>

            <div
              className={`grid ${
                nativeView ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
              } gap-5`}
            >
              <div className="bg-[#070E1A]/85 border border-slate-800/80 rounded-2xl p-6 space-y-3 hover:border-emerald-500/40 transition">
                <div className="w-12 h-12 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                  <GraduationCap className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold text-white">Education</h3>
                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                  Expanding access to modern digital literacy, skill development programs, and
                  career-ready training for the next generation.
                </p>
              </div>
              <div className="bg-[#070E1A]/85 border border-slate-800/80 rounded-2xl p-6 space-y-3 hover:border-sky-500/40 transition">
                <div className="w-12 h-12 rounded-xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400">
                  <Building2 className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold text-white">Infrastructure</h3>
                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                  Building resilient roads, commercial spaces, and smart town infrastructure to
                  connect growing regional hubs.
                </p>
              </div>
              <div className="bg-[#070E1A]/85 border border-slate-800/80 rounded-2xl p-6 space-y-3 hover:border-teal-500/40 transition">
                <div className="w-12 h-12 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-400">
                  <ShoppingBag className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold text-white">E-Commerce</h3>
                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                  Creating borderless digital marketplaces that link local producers with global
                  buyers and fast, transparent settlements.
                </p>
              </div>
              <div className="bg-[#070E1A]/85 border border-slate-800/80 rounded-2xl p-6 space-y-3 hover:border-blue-500/40 transition">
                <div className="w-12 h-12 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400">
                  <Store className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold text-white">Small Businesses</h3>
                <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                  Supporting MSMEs and local entrepreneurs with accessible growth tools, digital
                  payment rails, and scalable commerce support.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* GLOBAL COMPLIANCE & CRYPTO LAWS WORLDWIDE */}
        <section
          id="sd-portal-laws"
          className="py-14 sm:py-20 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1.5 max-w-2xl">
              <span className="text-xs font-bold uppercase tracking-widest text-emerald-400">
                Global Compliance &amp; Legal
              </span>
              <h2 className="text-2xl sm:text-3xl font-black text-white">
                Crypto &amp; Digital Asset Laws Worldwide
              </h2>
              <p className="text-xs sm:text-sm text-slate-400">
                Summary of regulatory status, licensing bodies, and KYC/AML rules across major
                countries and regions.
              </p>
            </div>
            <div className="w-full sm:w-72 relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={lawsQuery}
                onChange={(e) => setLawsQuery(e.target.value)}
                placeholder="Search country or regulator..."
                className="w-full pl-10 pr-4 py-2 rounded-full bg-[#070E1A] border border-slate-700 text-xs text-white focus:border-emerald-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {LAW_REGIONS.map((region) => (
              <button
                key={region.id}
                type="button"
                onClick={() => setLawsRegion(region.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs transition cursor-pointer ${
                  lawsRegion === region.id
                    ? 'font-bold bg-gradient-to-r from-emerald-400 to-sky-500 text-slate-950'
                    : 'font-semibold bg-[#070E1A] border border-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                {region.label}
              </button>
            ))}
          </div>

          <div
            className={`grid ${
              nativeView ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
            } gap-4`}
          >
            {filteredLaws.length === 0 ? (
              <div className="col-span-full text-center text-sm text-slate-500 py-8">
                No matching countries or regulators found.
              </div>
            ) : (
              filteredLaws.map((item) => (
                <div
                  key={item.country}
                  className="bg-[#070E1A]/85 border border-slate-800/80 rounded-2xl p-5 space-y-2.5 hover:border-emerald-500/40 transition"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-white">{item.country}</h3>
                      <div className="text-[11px] font-mono text-sky-400">
                        {item.region} • {item.regulator}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${lawBadgeClass(
                        item.color
                      )}`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">{item.summary}</p>
                </div>
              ))
            )}
          </div>

          <p className="text-[11px] text-slate-500 text-center pt-2">
            Disclaimer: Regulatory information is for educational summary only and does not
            constitute legal or tax advice. Users are responsible for complying with their local
            laws.
          </p>
        </section>

        {/* PARTNERSHIPS & NEWS */}
        <section
          id="sd-portal-partnerships"
          className="py-14 bg-[#070E1A]/60 border-y border-slate-800/60"
        >
          <div
            className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid ${
              nativeView ? 'grid-cols-1 gap-8' : 'grid-cols-1 lg:grid-cols-2 gap-8'
            }`}
          >
            <div className="space-y-4">
              <span className="text-xs font-bold uppercase tracking-widest text-sky-400">
                Partnerships
              </span>
              <h2 className="text-2xl font-black text-white">Global Alliances &amp; Growth</h2>
              <p className="text-sm text-slate-400 leading-relaxed">
                We collaborate with forward-thinking merchants, infrastructure developers, and
                technology partners worldwide.
              </p>
              <div className="grid grid-cols-2 gap-3">
                {[
                  'Strategic Exchanges',
                  'Infra Developers',
                  'Payment Gateways',
                  'E-Commerce Hubs',
                ].map((label) => (
                  <div
                    key={label}
                    className="p-4 rounded-xl bg-[#050B14] border border-slate-800 text-xs font-bold text-slate-300"
                  >
                    {label}
                  </div>
                ))}
              </div>
            </div>

            <div id="sd-portal-news" className="space-y-4">
              <span className="text-xs font-bold uppercase tracking-widest text-emerald-400">
                News &amp; Updates
              </span>
              <h2 className="text-2xl font-black text-white">Latest Announcements</h2>
              <div className="space-y-3">
                <div className="bg-[#050B14]/85 border border-slate-800/80 rounded-xl p-4">
                  <div className="text-[10px] font-mono text-emerald-400">DEC 2026</div>
                  <div className="text-sm font-bold text-white mt-0.5">
                    Solis Vault Live Market Tracker &amp; Native Mobile View Released
                  </div>
                </div>
                <div className="bg-[#050B14]/85 border border-slate-800/80 rounded-xl p-4">
                  <div className="text-[10px] font-mono text-sky-400">NOV 2026</div>
                  <div className="text-sm font-bold text-white mt-0.5">
                    Heavy Security Suite with 2FA, PIN Lock &amp; OTP Verification Live
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* CONTACT SECTION */}
        <section id="sd-portal-contact" className="py-14 sm:py-20 max-w-3xl mx-auto px-4 sm:px-6">
          <div className="bg-[#070E1A]/85 border border-slate-800/80 rounded-2xl p-6 sm:p-8 space-y-5">
            <div className="text-center space-y-1">
              <span className="text-xs font-bold uppercase tracking-widest text-emerald-400">
                Contact Us
              </span>
              <h2 className="text-2xl font-black text-white">Connect With Solis Vault</h2>
              <p className="text-xs text-slate-400">
                Have questions about our ecosystem or partnerships? Send us a message.
              </p>
            </div>
            <form onSubmit={handleContactSubmit} className="space-y-3.5">
              <div className={`grid ${nativeView ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'} gap-3.5`}>
                <input
                  type="text"
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Your Full Name"
                  className="w-full px-4 py-2.5 rounded-xl bg-[#050B14] border border-slate-700 text-sm text-white focus:border-emerald-400 focus:outline-none"
                />
                <input
                  type="email"
                  required
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="Email Address"
                  className="w-full px-4 py-2.5 rounded-xl bg-[#050B14] border border-slate-700 text-sm text-white focus:border-emerald-400 focus:outline-none"
                />
              </div>
              <textarea
                rows={3}
                required
                value={contactMessage}
                onChange={(e) => setContactMessage(e.target.value)}
                placeholder="How can we help?"
                className="w-full px-4 py-2.5 rounded-xl bg-[#050B14] border border-slate-700 text-sm text-white focus:border-emerald-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={contactSubmitting}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-400 to-sky-500 text-slate-950 font-extrabold text-sm hover:from-emerald-300 hover:to-sky-400 transition disabled:opacity-60 cursor-pointer"
              >
                {contactSubmitting ? 'Sending...' : 'Send Message'}
              </button>
              {contactStatus && (
                <div
                  className={`text-center text-xs font-semibold px-3 py-2 rounded-lg border ${
                    contactStatus.type === 'success'
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                      : contactStatus.type === 'error'
                      ? 'bg-red-500/15 border-red-500/30 text-red-300'
                      : 'bg-sky-500/15 border-sky-500/30 text-sky-300'
                  }`}
                >
                  {contactStatus.text}
                </div>
              )}
            </form>
          </div>
        </section>

        {/* DATA FEED & CRYPTO GATEWAY */}
        <section
          id="sd-portal-gateway"
          className="py-14 sm:py-20 bg-[#070E1A]/60 border-y border-slate-800/60"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-1.5 max-w-2xl">
                <span className="text-xs font-bold uppercase tracking-widest text-sky-400">
                  Infrastructure &amp; API
                </span>
                <h2 className="text-2xl sm:text-3xl font-black text-white">
                  Live Data Feed &amp; Crypto Gateway
                </h2>
                <p className="text-xs sm:text-sm text-slate-400">
                  Real-time blockchain network telemetry and instant USDT payment gateway for
                  merchants and e-commerce.
                </p>
              </div>
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-mono font-bold">
                <span className={`w-2 h-2 rounded-full ${chains.some((c) => c.status === 'Live') ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                <span>
                  {chains.length > 0
                    ? `${chains.filter((c) => c.status === 'Live').length}/${chains.length} Networks Live`
                    : 'Connecting Public RPCs...'}
                </span>
              </span>
            </div>

            <div className={`grid ${nativeView ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12'} gap-6`}>
              {/* Left: Real Public Blockchain Data Feed */}
              <div
                className={`${
                  nativeView ? '' : 'lg:col-span-7'
                } bg-[#050B14]/85 border border-slate-800/80 rounded-2xl overflow-hidden`}
              >
                <div className="px-5 py-4 border-b border-slate-800/80 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <Database className="w-4 h-4 text-sky-400" />
                    <span>Blockchain Data Feed</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    {chainsUpdatedAt && (
                      <span className="text-[10px] font-mono text-slate-400 hidden sm:inline">
                        {new Date(chainsUpdatedAt).toLocaleTimeString('en-US', {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => fetchChainTelemetry(true)}
                      disabled={chainsLoading}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-[11px] font-semibold text-sky-300 border border-slate-700/80 disabled:opacity-60 cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${chainsLoading ? 'animate-spin' : ''}`} />
                      <span>Refresh</span>
                    </button>
                  </div>
                </div>
                {chainsError && (
                  <div className="px-5 py-2.5 bg-amber-500/10 border-b border-amber-500/20 text-[11px] text-amber-300">
                    {chainsError}
                  </div>
                )}
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="text-[10px] uppercase tracking-wider text-slate-500 bg-[#070E1A]">
                      <tr>
                        <th className="px-4 py-3">Network</th>
                        <th className="px-4 py-3">Block Height</th>
                        <th className="px-4 py-3">Fee / Gas</th>
                        <th className="px-4 py-3">Latency</th>
                        <th className="px-4 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60 font-mono">
                      {chains.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-5 py-8 text-center font-sans text-slate-400">
                            {chainsLoading
                              ? 'Querying public mainnet RPC nodes...'
                              : 'No telemetry returned.'}
                          </td>
                        </tr>
                      ) : (
                        chains.map((ch) => (
                          <tr key={ch.id}>
                            <td className="px-4 py-3 font-sans whitespace-nowrap">
                              <div className="font-bold text-white">{ch.name}</div>
                              <div className="text-[10px] text-slate-500">{ch.provider}</div>
                            </td>
                            <td className="px-4 py-3 text-sky-300 whitespace-nowrap">
                              {ch.block !== null ? `#${ch.block.toLocaleString('en-US')}` : '—'}
                            </td>
                            <td className="px-4 py-3 text-emerald-400 whitespace-nowrap">
                              <div>{ch.feeDisplay}</div>
                              <div className="text-[10px] text-slate-500 font-sans">
                                {ch.metricLabel}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-slate-300 whitespace-nowrap">
                              {ch.latencyMs}ms
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-sans font-bold ${
                                  ch.status === 'Live'
                                    ? 'bg-emerald-500/15 text-emerald-400'
                                    : 'bg-red-500/15 text-red-400'
                                }`}
                              >
                                {ch.status}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Right: Crypto Payment Gateway Checkout */}
              <div
                className={`${
                  nativeView ? '' : 'lg:col-span-5'
                } bg-[#050B14]/85 border border-slate-800/80 rounded-2xl p-5 sm:p-6 space-y-4`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <CreditCard className="w-4 h-4 text-emerald-400" />
                    <span>Crypto Payment Gateway</span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                    USDT ONLY
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Generate a scannable USDT invoice via TRC20, BEP20, or ERC20 and verify your
                  on-chain payment hash for review.
                </p>
                <form onSubmit={handleGatewayCheckout} className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                      Merchant / Order ID
                    </label>
                    <input
                      type="text"
                      value={gwOrderId}
                      onChange={(e) => setGwOrderId(e.target.value)}
                      required
                      className="w-full px-3.5 py-2 rounded-xl bg-[#070E1A] border border-slate-700 text-xs font-mono text-white focus:border-emerald-400 focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                        Amount (USDT)
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="0.01"
                        value={gwAmount}
                        onChange={(e) => setGwAmount(e.target.value)}
                        required
                        className="w-full px-3.5 py-2 rounded-xl bg-[#070E1A] border border-slate-700 text-xs font-mono text-white focus:border-emerald-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                        Network
                      </label>
                      <select
                        value={gwNetwork}
                        onChange={(e) => setGwNetwork(e.target.value as NetworkKey)}
                        className="w-full px-3.5 py-2 rounded-xl bg-[#070E1A] border border-slate-700 text-xs font-bold text-white focus:border-emerald-400 focus:outline-none"
                      >
                        <option value="TRC20">TRC20 (Low fee)</option>
                        <option value="BEP20">BEP20 (BNB Chain)</option>
                        <option value="ERC20">ERC20 (Ethereum)</option>
                      </select>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={gwCreating}
                    className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-sky-500 text-slate-950 font-extrabold text-xs hover:from-emerald-300 hover:to-sky-400 transition disabled:opacity-60 cursor-pointer"
                  >
                    {gwCreating ? 'Creating Invoice...' : 'Create Payment Invoice'}
                  </button>
                </form>

                {gwInvoice && (
                  <div className="p-3.5 rounded-xl bg-[#070E1A] border border-emerald-500/30 space-y-3 text-xs">
                    <div className="flex items-center justify-between gap-2 text-emerald-400 font-bold">
                      <button
                        type="button"
                        onClick={() => copySafe(gwInvoice.orderId, 'Order ID')}
                        className="inline-flex items-center gap-1 hover:underline cursor-pointer truncate"
                      >
                        <span>{gwInvoice.orderId}</span>
                        <Copy className="w-3 h-3 shrink-0" />
                      </button>
                      <span className="shrink-0">${gwInvoice.amount.toFixed(2)} USDT</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>
                        Network: <strong className="text-sky-400">{gwInvoice.network}</strong>
                      </span>
                      <span>Expires {gwInvoice.expiresAtLabel}</span>
                    </div>

                    {gwQrDataUrl && (
                      <div className="flex justify-center py-1">
                        <img
                          src={gwQrDataUrl}
                          alt={`${gwInvoice.network} payment QR code`}
                          className="w-36 h-36 rounded-lg bg-white p-1.5 border border-slate-700"
                        />
                      </div>
                    )}

                    <div className="flex items-center gap-2 bg-[#0B1526] p-2 rounded-lg border border-slate-800">
                      <span className="text-[10px] font-mono text-slate-300 break-all flex-1">
                        {gwInvoice.address}
                      </span>
                      <button
                        type="button"
                        onClick={() => copySafe(gwInvoice.address, `${gwInvoice.network} address`)}
                        className="shrink-0 p-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-emerald-300 cursor-pointer"
                        aria-label="Copy invoice address"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {gwInvoice.status === 'Submitted' ? (
                      <div className="p-2.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-semibold text-center">
                        Payment submitted for verification. Funds credit after approval.
                      </div>
                    ) : isAuthenticated && onSubmitDeposit ? (
                      <div className="space-y-2 pt-1 border-t border-slate-800">
                        <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                          Submit Payment TX Hash
                        </label>
                        <input
                          type="text"
                          value={gwTxHash}
                          onChange={(e) => {
                            setGwTxHash(e.target.value);
                            setGwVerifyResult(null);
                          }}
                          placeholder="Paste real on-chain tx hash..."
                          className="w-full px-3 py-2 rounded-lg bg-[#050B14] border border-slate-700 text-[11px] font-mono text-white focus:border-emerald-400 focus:outline-none"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={handleVerifyGatewayTx}
                            disabled={gwVerifying || !gwTxHash.trim()}
                            className="flex-1 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                          >
                            {gwVerifying ? 'Checking...' : 'Verify On-Chain'}
                          </button>
                          <button
                            type="button"
                            onClick={handleSubmitGatewayPayment}
                            disabled={gwSubmittingTx || !gwTxHash.trim()}
                            className="flex-1 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                          >
                            {gwSubmittingTx ? 'Submitting...' : 'Submit Payment'}
                          </button>
                        </div>
                        {gwVerifyResult && (
                          <div
                            className={`text-[10px] p-2 rounded-lg border ${
                              gwVerifyResult.verified
                                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                                : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                            }`}
                          >
                            <span>{gwVerifyResult.message}</span>
                            {gwVerifyResult.explorerUrl && (
                              <a
                                href={gwVerifyResult.explorerUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 ml-1.5 underline font-semibold"
                              >
                                Explorer
                                <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-400 text-center">
                        <button
                          type="button"
                          onClick={onRequestAuth}
                          className="text-sky-400 font-semibold hover:underline cursor-pointer"
                        >
                          Sign in
                        </button>{' '}
                        to submit your TX hash and track this invoice.
                      </div>
                    )}
                  </div>
                )}

                {isAuthenticated && savedInvoices.length > 0 && (
                  <div className="pt-2 border-t border-slate-800/80 space-y-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Recent Invoices
                    </div>
                    <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                      {savedInvoices.slice(0, 5).map((inv) => (
                        <div
                          key={inv.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#070E1A] border border-slate-800 text-[11px]"
                        >
                          <div className="min-w-0">
                            <div className="font-mono font-bold text-white truncate">
                              {inv.orderId}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              ${inv.amount.toFixed(2)} · {inv.network} · {inv.createdAtLabel}
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                              inv.status === 'Paid'
                                ? 'bg-emerald-500/15 text-emerald-400'
                                : inv.status === 'Submitted'
                                ? 'bg-sky-500/15 text-sky-400'
                                : inv.status === 'Cancelled' || inv.status === 'Expired'
                                ? 'bg-red-500/15 text-red-400'
                                : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {inv.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* COMMUNITY FOOTER */}
        <footer className="border-t border-slate-800/80 py-10 px-4 text-center space-y-5 bg-[#050B14]">
          <div className="max-w-4xl mx-auto space-y-3">
            <div className="text-xs font-bold uppercase tracking-widest text-emerald-400">
              Connect With Our Community
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {[
                { label: 'Telegram', href: 'https://t.me/', icon: Send, hover: 'hover:border-sky-400/60 hover:text-sky-400' },
                { label: 'X / Twitter', href: 'https://x.com/', icon: Twitter, hover: 'hover:border-slate-500 hover:text-white' },
                { label: 'Instagram', href: 'https://www.instagram.com/', icon: Instagram, hover: 'hover:border-pink-400/60 hover:text-pink-400' },
                { label: 'YouTube', href: 'https://www.youtube.com/', icon: Youtube, hover: 'hover:border-rose-400/60 hover:text-rose-400' },
                { label: 'Discord', href: 'https://discord.com/', icon: MessageCircle, hover: 'hover:border-indigo-400/60 hover:text-indigo-400' },
                { label: 'LinkedIn', href: 'https://www.linkedin.com/', icon: Linkedin, hover: 'hover:border-blue-400/60 hover:text-blue-400' },
                { label: 'WhatsApp', href: 'https://whatsapp.com/', icon: Phone, hover: 'hover:border-emerald-400/60 hover:text-emerald-400' },
              ].map((social) => {
                const Icon = social.icon;
                return (
                  <a
                    key={social.label}
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`px-3.5 py-2 rounded-full bg-[#070E1A] border border-slate-800 text-xs font-semibold text-slate-300 transition inline-flex items-center gap-1.5 ${social.hover}`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{social.label}</span>
                  </a>
                );
              })}
            </div>
          </div>
          <div className="text-xs text-slate-500">
            &copy; 2026 <span className="text-emerald-400 font-bold">SOLIS VAULT</span>. All rights
            reserved. Market fallback ticks and network telemetry are illustrative when live APIs
            are rate-limited.
          </div>
        </footer>

        {/* NATIVE MOBILE BOTTOM NAVIGATION DOCK */}
        <nav
          className={`${
            nativeView ? 'flex sticky bottom-0' : 'md:hidden fixed bottom-0'
          } inset-x-0 z-40 h-16 px-2 bg-[#070E1A]/95 backdrop-blur-xl border-t border-slate-800/90 items-center justify-around`}
        >
          <button
            type="button"
            onClick={() => scrollToSection('home')}
            className={`flex flex-col items-center justify-center gap-1 flex-1 text-[10px] font-semibold cursor-pointer ${
              activeNav === 'home' ? 'text-emerald-400' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Home className="w-5 h-5" />
            <span>Home</span>
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('about')}
            className={`flex flex-col items-center justify-center gap-1 flex-1 text-[10px] font-semibold cursor-pointer ${
              activeNav === 'about' ? 'text-emerald-400' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Info className="w-5 h-5" />
            <span>About</span>
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('trading')}
            className="flex flex-col items-center justify-center gap-1 flex-1 text-[10px] font-semibold text-emerald-300 cursor-pointer"
          >
            <div className="w-10 h-10 -mt-5 rounded-full bg-gradient-to-br from-emerald-400 to-sky-500 text-slate-950 flex items-center justify-center shadow-lg shadow-emerald-500/30 border-4 border-[#070E1A]">
              <Activity className="w-5 h-5" />
            </div>
            <span>Live</span>
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('ecosystem')}
            className={`flex flex-col items-center justify-center gap-1 flex-1 text-[10px] font-semibold cursor-pointer ${
              activeNav === 'ecosystem' ? 'text-emerald-400' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Layers className="w-5 h-5" />
            <span>Ecosystem</span>
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('contact')}
            className={`flex flex-col items-center justify-center gap-1 flex-1 text-[10px] font-semibold cursor-pointer ${
              activeNav === 'contact' ? 'text-emerald-400' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Mail className="w-5 h-5" />
            <span>Contact</span>
          </button>
        </nav>

        {/* MEMBER WALLET CRM MODAL */}
        {walletModalOpen && (
          <div className="fixed inset-0 z-[75] bg-[#03070F]/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4">
            <div className="w-full max-w-4xl bg-[#070E1A] rounded-2xl p-5 sm:p-6 border border-emerald-500/30 shadow-2xl space-y-5 relative max-h-[92vh] overflow-y-auto">
              <button
                type="button"
                onClick={() => setWalletModalOpen(false)}
                className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 cursor-pointer"
                aria-label="Close wallet modal"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex flex-wrap items-center justify-between gap-3 pr-8">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-sky-500 flex items-center justify-center text-slate-950 shadow-lg shadow-emerald-500/20">
                    <Wallet className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-black text-white">
                      SOLIS <span className="text-emerald-400">VAULT</span> Member Wallet
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Withdrawable Balance:{' '}
                      <strong className="font-mono text-emerald-300">
                        {formatMoney(state?.incomeWallet || 0)}
                      </strong>
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-sky-500/15 text-sky-400 border border-sky-500/30">
                  CRM PANEL
                </span>
              </div>

              {!isAuthenticated || !state ? (
                <div className="py-10 text-center space-y-4">
                  <p className="text-sm text-slate-300 max-w-md mx-auto">
                    Sign in with your verified account to view live wallet balances, activate your
                    Member ID, deposit via QR, or request withdrawals.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setWalletModalOpen(false);
                      onRequestAuth?.();
                    }}
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-sky-500 text-slate-950 font-extrabold text-xs cursor-pointer"
                  >
                    Sign In / Create Account
                  </button>
                </div>
              ) : (
                <>
                  {/* Member ID & Status Banner */}
                  <div className="p-3.5 rounded-xl bg-[#050B14] border border-slate-800 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5 text-xs">
                      <span className="text-slate-400">
                        Member ID:{' '}
                        <strong className="font-mono text-emerald-400">
                          {state.profile.memberId}
                        </strong>
                      </span>
                      <span className="text-slate-700 hidden sm:inline">|</span>
                      <span className="text-slate-400">Status:</span>
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                          state.accountStatus === 'Active'
                            ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                            : 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            state.accountStatus === 'Active' ? 'bg-emerald-400' : 'bg-rose-400'
                          }`}
                        />
                        {state.accountStatus}
                      </span>
                    </div>
                    {state.accountStatus !== 'Active' && (
                      <button
                        type="button"
                        onClick={() => {
                          setWalletModalOpen(false);
                          onOpenActivateModal?.();
                        }}
                        className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-emerald-400 to-sky-500 hover:from-emerald-300 hover:to-sky-400 text-slate-950 font-bold text-[11px] inline-flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <Zap className="w-3.5 h-3.5" />
                        <span>Activate ID</span>
                      </button>
                    )}
                  </div>

                  {/* 6 KPI Stat Cards (3x2 Grid with Tweened Numbers) */}
                  <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
                    <div className="p-3.5 rounded-xl bg-[#050B14] border border-slate-800 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Income Wallet
                        </div>
                        <div className="text-base sm:text-lg font-mono font-bold text-white mt-0.5">
                          <AnimatedMoney usdAmount={state.incomeWallet} />
                        </div>
                        <div className="text-[10px] text-slate-500">Available to withdraw</div>
                      </div>
                      <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                        <Wallet className="w-4 h-4" />
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#050B14] border border-slate-800 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Activation Wallet
                        </div>
                        <div className="text-base sm:text-lg font-mono font-bold text-white mt-0.5">
                          <AnimatedMoney usdAmount={state.activationWallet} />
                        </div>
                        <div className="text-[10px] text-slate-500">Deposits &amp; staking only</div>
                      </div>
                      <div className="w-9 h-9 rounded-lg bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400 shrink-0">
                        <Zap className="w-4 h-4" />
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#050B14] border border-slate-800 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Total Earning
                        </div>
                        <div className="text-base sm:text-lg font-mono font-bold text-white mt-0.5">
                          <AnimatedMoney usdAmount={state.totalEarning} />
                        </div>
                        <div className="text-[10px] text-slate-500">Total earnings to date</div>
                      </div>
                      <div className="w-9 h-9 rounded-lg bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-400 shrink-0">
                        <TrendingUp className="w-4 h-4" />
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#050B14] border border-slate-800 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Total Staked
                        </div>
                        <div className="text-base sm:text-lg font-mono font-bold text-white mt-0.5">
                          <AnimatedMoney usdAmount={state.totalStaked} />
                        </div>
                        <div className="text-[10px] text-slate-500">Active staked balance</div>
                      </div>
                      <div className="w-9 h-9 rounded-lg bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shrink-0">
                        <Coins className="w-4 h-4" />
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#050B14] border border-slate-800 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Level Earning
                        </div>
                        <div className="text-base sm:text-lg font-mono font-bold text-white mt-0.5">
                          <AnimatedMoney usdAmount={state.levelEarning} />
                        </div>
                        <div className="text-[10px] text-slate-500">Network level earnings</div>
                      </div>
                      <div className="w-9 h-9 rounded-lg bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
                        <Layers className="w-4 h-4" />
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-[#050B14] border border-slate-800 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Available SLV
                        </div>
                        <div className="text-base sm:text-lg font-mono font-bold text-white mt-0.5">
                          <AnimatedSlv amount={state.slvBalance} />
                        </div>
                        <div className="text-[10px] text-slate-500">0.02% auto-credit</div>
                      </div>
                      <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                        <Gem className="w-4 h-4" />
                      </div>
                    </div>
                  </div>

                  {/* Personal Referral Link Strip */}
                  <div className="p-3.5 rounded-xl bg-[#050B14] border border-slate-800 flex flex-col sm:flex-row sm:items-center gap-2.5">
                    <div className="flex-1 min-w-0">
                      <div className="text-[10px] font-bold text-slate-400 mb-1 flex items-center gap-1.5">
                        <Share2 className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Your Personal Referral Link</span>
                      </div>
                      <input
                        type="text"
                        readOnly
                        value={referralUrl}
                        className="w-full px-3 py-1.5 rounded-lg bg-[#0B1526] border border-slate-800 text-[11px] font-mono text-slate-300 focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => copySafe(referralUrl, 'Referral link')}
                      className="shrink-0 sm:mt-4 px-4 py-2 rounded-lg bg-gradient-to-r from-emerald-400 to-sky-500 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy Link</span>
                    </button>
                  </div>

                  {/* Deposit / Withdraw Tabs */}
                  <div className="grid grid-cols-2 p-1 rounded-xl bg-[#050B14] border border-slate-800 gap-1">
                    <button
                      type="button"
                      onClick={() => setWalletTab('deposit')}
                      className={`py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                        walletTab === 'deposit'
                          ? 'bg-gradient-to-r from-emerald-400 to-sky-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Deposit
                    </button>
                    <button
                      type="button"
                      onClick={() => setWalletTab('withdraw')}
                      className={`py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                        walletTab === 'withdraw'
                          ? 'bg-gradient-to-r from-sky-400 to-emerald-400 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Withdraw
                    </button>
                  </div>

                  {walletMsg && (
                    <div className="text-center text-xs font-semibold px-3 py-2 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                      {walletMsg}
                    </div>
                  )}

                  {walletTab === 'deposit' ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['TRC20', 'BEP20', 'ERC20'] as NetworkKey[]).map((net) => (
                          <button
                            key={net}
                            type="button"
                            onClick={() => setWalletNet(net)}
                            className={`py-1.5 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                              walletNet === net
                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                : 'bg-[#050B14] text-slate-400 border-slate-800'
                            }`}
                          >
                            {net}
                          </button>
                        ))}
                      </div>
                      <div className="p-3 rounded-xl bg-[#050B14] border border-slate-800 space-y-1.5">
                        <div className="text-[10px] text-slate-500">
                          Deposit Address (
                          <span className="text-sky-400 font-bold">{walletNet}</span>)
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-mono text-white truncate">
                            {GATEWAY_NETWORK_ADDRS[walletNet]}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              copySafe(GATEWAY_NETWORK_ADDRS[walletNet], `${walletNet} address`)
                            }
                            className="shrink-0 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-emerald-300 cursor-pointer"
                          >
                            Copy
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setWalletModalOpen(false);
                            onOpenQuickDepositModal?.();
                          }}
                          className="py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-sky-500 text-slate-950 font-extrabold text-xs hover:from-emerald-300 hover:to-sky-400 transition cursor-pointer"
                        >
                          Open Crypto Deposit QR
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setWalletModalOpen(false);
                            onNavigate?.('deposit');
                          }}
                          className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs transition cursor-pointer"
                        >
                          Go to Full Deposit Page
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-xs text-slate-400">
                        Withdrawals are protected by your 6-digit PIN, 2FA authenticator, and
                        saved payout wallet rules.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setWalletModalOpen(false);
                          onNavigate?.('withdrawals');
                        }}
                        className="w-full py-2.5 rounded-xl bg-gradient-to-r from-sky-400 to-emerald-400 text-slate-950 font-extrabold text-sm hover:from-sky-300 hover:to-emerald-300 transition cursor-pointer"
                      >
                        Open Secure Withdrawal Form
                      </button>
                    </div>
                  )}

                  {/* Recent Withdrawals */}
                  <div className="pt-2 border-t border-slate-800/80 space-y-2">
                    <div className="text-[11px] font-bold text-slate-400">
                      Recent Payouts &amp; Withdrawals
                    </div>
                    <div className="space-y-1.5 max-h-36 overflow-y-auto text-[11px]">
                      {state.withdrawals.length === 0 ? (
                        <div className="text-slate-500 text-center py-2">
                          No withdrawals recorded yet.
                        </div>
                      ) : (
                        state.withdrawals.slice(0, 6).map((w) => (
                          <div
                            key={w.id}
                            className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#050B14] border border-slate-800/80"
                          >
                            <span className="font-semibold text-sky-400">
                              Withdraw ({w.network}) · {w.status}
                            </span>
                            <span className="font-mono text-white">{formatMoney(w.amount)}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* FIRESTORE RECORDS EXPLORER MODAL */}
        {dbModalOpen && (
          <div className="fixed inset-0 z-[80] bg-[#03070F]/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4">
            <div className="w-full max-w-4xl bg-[#070E1A] rounded-2xl p-5 sm:p-6 border border-cyan-500/30 shadow-2xl space-y-4 relative max-h-[90vh] overflow-y-auto">
              <button
                type="button"
                onClick={() => setDbModalOpen(false)}
                className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 cursor-pointer"
                aria-label="Close database modal"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex flex-wrap items-center justify-between gap-3 pr-8">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-400 to-emerald-400 flex items-center justify-center text-slate-950 shadow-lg">
                    <Database className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-black text-white">
                      SOLIS <span className="text-cyan-400">VAULT</span> Live Records
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Live Firestore collections isolated strictly to your authenticated account.
                    </p>
                  </div>
                </div>
                {isAuthenticated && (
                  <button
                    type="button"
                    onClick={handleExportMemberJson}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold hover:bg-emerald-500/25 transition inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export JSON</span>
                  </button>
                )}
              </div>

              {!isAuthenticated || !state ? (
                <div className="py-10 text-center space-y-4">
                  <p className="text-sm text-slate-300">
                    Sign in to view and export your real Firestore wallet ledger, stakes,
                    withdrawals, and support tickets.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setDbModalOpen(false);
                      onRequestAuth?.();
                    }}
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 text-slate-950 font-extrabold text-xs cursor-pointer"
                  >
                    Sign In
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    <div className="p-3 rounded-xl bg-[#050B14] border border-slate-800">
                      <div className="text-slate-500 text-[10px] uppercase font-bold">
                        Active Stakes
                      </div>
                      <div className="text-lg font-mono font-bold text-white mt-0.5">
                        {state.activeStakes.length}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-[#050B14] border border-slate-800">
                      <div className="text-slate-500 text-[10px] uppercase font-bold">
                        Transactions
                      </div>
                      <div className="text-lg font-mono font-bold text-emerald-400 mt-0.5">
                        {state.transactions.length}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-[#050B14] border border-slate-800">
                      <div className="text-slate-500 text-[10px] uppercase font-bold">
                        Withdrawals
                      </div>
                      <div className="text-lg font-mono font-bold text-sky-400 mt-0.5">
                        {state.withdrawals.length}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-[#050B14] border border-slate-800">
                      <div className="text-slate-500 text-[10px] uppercase font-bold">
                        Support Tickets
                      </div>
                      <div className="text-lg font-mono font-bold text-cyan-400 mt-0.5">
                        {state.supportTickets.length}
                      </div>
                    </div>
                  </div>

                  <div className="bg-[#050B14] border border-slate-800 rounded-xl overflow-hidden">
                    <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between text-[11px]">
                      <span className="font-bold text-slate-300">Recent Account Ledger</span>
                      <button
                        type="button"
                        onClick={() => {
                          setDbModalOpen(false);
                          onNavigate?.('transactions');
                        }}
                        className="font-semibold text-cyan-400 hover:underline cursor-pointer"
                      >
                        Open Full Transactions →
                      </button>
                    </div>
                    <div className="overflow-x-auto max-h-64 overflow-y-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="text-[10px] uppercase tracking-wider text-slate-500 bg-[#070E1A]">
                          <tr>
                            <th className="px-4 py-2.5">Type</th>
                            <th className="px-4 py-2.5">Description</th>
                            <th className="px-4 py-2.5">Amount</th>
                            <th className="px-4 py-2.5">Status</th>
                            <th className="px-4 py-2.5">Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/60">
                          {state.transactions.length === 0 ? (
                            <tr>
                              <td
                                colSpan={5}
                                className="px-4 py-6 text-center text-slate-500 text-xs"
                              >
                                No ledger records yet.
                              </td>
                            </tr>
                          ) : (
                            state.transactions.slice(0, 12).map((tx) => (
                              <tr key={tx.id}>
                                <td className="px-4 py-2.5">
                                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/15 text-cyan-300 uppercase">
                                    {tx.type}
                                  </span>
                                </td>
                                <td className="px-4 py-2.5 text-slate-200 max-w-xs truncate">
                                  {tx.description}
                                </td>
                                <td className="px-4 py-2.5 font-mono text-white">
                                  {tx.currency === 'SLV'
                                    ? `${tx.amount.toFixed(4)} SLV`
                                    : formatMoney(tx.amount)}
                                </td>
                                <td className="px-4 py-2.5 text-emerald-400">{tx.status}</td>
                                <td className="px-4 py-2.5 font-mono text-[10px] text-slate-500">
                                  {tx.date}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* RESTRICTED ADMIN NOTICE MODAL (Uses Verified Firebase Admin Only) */}
        {adminModalOpen && (
          <div className="fixed inset-0 z-[85] bg-[#03070F]/90 backdrop-blur-md flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-[#070E1A] rounded-2xl p-6 border border-amber-500/30 shadow-2xl space-y-4 relative text-center">
              <button
                type="button"
                onClick={() => setAdminModalOpen(false)}
                className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 cursor-pointer"
                aria-label="Close admin dialog"
              >
                <X className="w-5 h-5" />
              </button>
              <div className="w-11 h-11 mx-auto rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-slate-950 shadow-lg shadow-amber-500/20">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-black text-white">
                SOLIS <span className="text-amber-400">VAULT</span> Admin Access
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                Administrator controls are protected by verified Firebase Authentication and
                server-enforced Firestore security rules. Demo credentials are disabled in
                production.
              </p>
              {!isAuthenticated && (
                <button
                  type="button"
                  onClick={() => {
                    setAdminModalOpen(false);
                    onRequestAuth?.();
                  }}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-extrabold text-sm cursor-pointer"
                >
                  Sign In with Verified Account
                </button>
              )}
              <button
                type="button"
                onClick={() => setAdminModalOpen(false)}
                className="w-full py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 font-bold text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}

        {/* GET APP / PWA INSTALL MODAL */}
        {appModalOpen && (
          <div className="fixed inset-0 z-[90] bg-[#03070F]/85 backdrop-blur-md flex items-center justify-center p-4">
            <div className="w-full max-w-md bg-[#070E1A] rounded-2xl p-6 border border-teal-500/30 shadow-2xl space-y-5 relative">
              <button
                type="button"
                onClick={() => setAppModalOpen(false)}
                className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 cursor-pointer"
                aria-label="Close app install modal"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="text-center space-y-1.5">
                <div className="w-12 h-12 mx-auto rounded-2xl bg-gradient-to-br from-emerald-400/20 to-sky-500/20 border border-emerald-400/40 flex items-center justify-center shadow-lg shadow-emerald-500/25">
                  <svg className="w-7 h-7" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M12 2.5L20 7.2V16.8L12 21.5L4 16.8V7.2L12 2.5Z"
                      stroke="#34D399"
                      strokeWidth="1.75"
                    />
                    <path
                      d="M12 6.5L16.5 9.2V14.8L12 17.5L7.5 14.8V9.2L12 6.5Z"
                      fill="#0284C7"
                      fillOpacity="0.28"
                      stroke="#38BDF8"
                      strokeWidth="1.4"
                    />
                    <circle cx="12" cy="12" r="1.8" fill="#34D399" />
                  </svg>
                </div>
                <h3 className="text-lg font-black text-white">
                  SOLIS <span className="text-emerald-400">VAULT</span> App &amp; Web
                </h3>
                <p className="text-xs text-slate-400">
                  Install as a native-style app on Android, iOS, or Desktop — or continue on Web.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-2.5 text-xs">
                <div className="p-3.5 rounded-xl bg-[#050B14] border border-slate-800 flex items-start gap-3">
                  <Smartphone className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-white">Android / Chrome App</div>
                    <div className="text-slate-400 mt-0.5">
                      Tap browser menu (<strong className="text-white">⋮</strong>) →{' '}
                      <strong className="text-emerald-300">
                        Add to Home screen / Install App
                      </strong>
                      .
                    </div>
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#050B14] border border-slate-800 flex items-start gap-3">
                  <Globe className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-white">iPhone / Safari App</div>
                    <div className="text-slate-400 mt-0.5">
                      Tap <strong className="text-white">Share</strong> →{' '}
                      <strong className="text-sky-300">Add to Home Screen</strong>.
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={handleTriggerPwaInstall}
                  className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-sky-500 text-slate-950 font-extrabold text-xs hover:from-emerald-300 hover:to-sky-400 transition cursor-pointer"
                >
                  Install App Now
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAppModalOpen(false);
                    setNativeView((prev) => !prev);
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-slate-800 border border-slate-700 text-sky-300 font-bold text-xs hover:bg-slate-700 transition cursor-pointer"
                >
                  {nativeView ? 'Desktop View' : 'Preview App View'}
                </button>
              </div>
              {pwaInstallStatus && (
                <div className="text-center text-[11px] font-semibold text-emerald-400">
                  {pwaInstallStatus}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
