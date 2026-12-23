import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Link2,
  Loader2,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { db } from '../../firebase';
import { DEPOSIT_NETWORKS } from '../../data/initialState';
import { GatewayInvoiceRecord, MemberState, NavSectionId } from '../../types/dashboard';
import { useCurrency } from '../../currency/CurrencyContext';

type GatewayNetwork = 'TRC20' | 'BEP20' | 'ERC20';

interface LiveChainTelemetry {
  id: string;
  name: string;
  block: number | null;
  metricLabel: string;
  feeDisplay: string;
  status: 'Live' | 'Offline';
  latencyMs?: number | null;
  provider?: string;
}

interface TxVerifyResult {
  verified: boolean;
  status: string;
  blockNumber?: number | null;
  explorerUrl?: string;
  message: string;
}

interface CryptoGatewayViewProps {
  state: MemberState;
  ownerUid: string;
  onSubmitDeposit: (
    amount: number,
    networkLabel: string,
    txHash: string,
    onChainMeta?: { verified: boolean; blockNumber: number | null },
    invoiceId?: string
  ) => Promise<boolean>;
  onCopyText: (text: string, label: string) => void;
  onNavigate: (section: NavSectionId) => void;
  onNotify?: (message: string) => void;
}

const NETWORK_CONFIG: Record<
  GatewayNetwork,
  {
    label: string;
    asset: string;
    uriScheme: string;
    address: string;
    confirmations: string;
    feeHint: string;
    accentClass: string;
  }
> = {
  TRC20: {
    label: 'USDT (TRC-20)',
    asset: 'USDT',
    uriScheme: 'tron',
    address:
      DEPOSIT_NETWORKS.find((n) => n.id === 'usdt-trc20')?.address ||
      'TX8mK9pL2vR7wQ4nF6jZ3cH1yB5dA9sE7uN',
    confirmations: '19 confirmations (~2 min)',
    feeHint: 'Low network fee (~$1)',
    accentClass: 'text-emerald-600 dark:text-emerald-400',
  },
  BEP20: {
    label: 'USDT (BEP-20)',
    asset: 'USDT',
    uriScheme: 'ethereum',
    address:
      DEPOSIT_NETWORKS.find((n) => n.id === 'usdt-bep20')?.address ||
      '0x742d35Cc6634C0532925a3b844Bc9e7595f89aE3',
    confirmations: '15 confirmations (~1 min)',
    feeHint: 'Ultra-low gas (<$0.25)',
    accentClass: 'text-amber-600 dark:text-amber-400',
  },
  ERC20: {
    label: 'USDC (ERC-20)',
    asset: 'USDC',
    uriScheme: 'ethereum',
    address:
      DEPOSIT_NETWORKS.find((n) => n.id === 'usdc-erc20')?.address ||
      '0x742d35Cc6634C0532925a3b844Bc9e7595f89aE3',
    confirmations: '12 confirmations (~3 min)',
    feeHint: 'Standard Ethereum gas',
    accentClass: 'text-sky-600 dark:text-sky-400',
  },
};

const QUICK_AMOUNTS = [50, 150, 500, 1000, 2500];

const STATUS_BADGE_CLASS: Record<GatewayInvoiceRecord['status'], string> = {
  Pending: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30',
  Submitted: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30',
  Paid: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  Expired: 'bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/30',
  Cancelled: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30',
};

const escapeCsv = (value: unknown): string => {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
};

const generateOrderId = () => `INV-SV-${Date.now().toString().slice(-6)}`;

export const CryptoGatewayView: React.FC<CryptoGatewayViewProps> = ({
  state,
  ownerUid,
  onSubmitDeposit,
  onCopyText,
  onNavigate,
  onNotify,
}) => {
  const { formatMoney } = useCurrency();

  // Telemetry state
  const [chains, setChains] = useState<LiveChainTelemetry[]>([]);
  const [chainsLoading, setChainsLoading] = useState(true);
  const [chainsUpdatedAt, setChainsUpdatedAt] = useState<string | null>(null);
  const [chainsError, setChainsError] = useState<string | null>(null);

  // Invoice creator state
  const [orderIdInput, setOrderIdInput] = useState(generateOrderId);
  const [amountInput, setAmountInput] = useState('150.00');
  const [network, setNetwork] = useState<GatewayNetwork>('TRC20');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Active checkout invoice
  const [activeInvoice, setActiveInvoice] = useState<GatewayInvoiceRecord | null>(null);
  const [qrMode, setQrMode] = useState<'raw' | 'uri'>('uri');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedAddr, setCopiedAddr] = useState(false);

  // TX verification & submission for active invoice
  const [txHashInput, setTxHashInput] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<TxVerifyResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  // Standalone quick verifier state
  const [quickNet, setQuickNet] = useState<GatewayNetwork>('TRC20');
  const [quickHash, setQuickHash] = useState('');
  const [quickVerifying, setQuickVerifying] = useState(false);
  const [quickResult, setQuickResult] = useState<TxVerifyResult | null>(null);

  // Invoices history
  const [invoices, setInvoices] = useState<GatewayInvoiceRecord[]>([]);
  const [invoicesLoading, setInvoicesLoading] = useState(true);
  const [invoicesError, setInvoicesError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | GatewayInvoiceRecord['status']>('All');

  const fetchTelemetry = useCallback(async (force = false) => {
    setChainsLoading(true);
    setChainsError(null);
    try {
      const res = await fetch(force ? '/api/chain-telemetry?refresh=1' : '/api/chain-telemetry');
      if (!res.ok) throw new Error('Telemetry endpoint unavailable');
      const data = await res.json();
      setChains(Array.isArray(data.chains) ? data.chains : []);
      setChainsUpdatedAt(
        new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
    } catch {
      setChainsError('Live blockchain telemetry is temporarily unavailable.');
    } finally {
      setChainsLoading(false);
    }
  }, []);

  const loadInvoices = useCallback(async () => {
    setInvoicesLoading(true);
    setInvoicesError(null);
    try {
      const q = query(
        collection(db, 'gatewayInvoices'),
        where('ownerId', '==', ownerUid),
        orderBy('createdAt', 'desc'),
        limit(50)
      );
      const snap = await getDocs(q);
      const rows = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<GatewayInvoiceRecord, 'id'>),
      }));
      setInvoices(rows);
      setActiveInvoice((prev) => {
        if (!prev) return rows.find((r) => r.status === 'Pending') || null;
        return rows.find((r) => r.id === prev.id) || prev;
      });
    } catch {
      setInvoicesError('Could not load saved gateway invoices yet. Ensure Firestore indexes are deployed.');
    } finally {
      setInvoicesLoading(false);
    }
  }, [ownerUid]);

  useEffect(() => {
    fetchTelemetry();
    loadInvoices();
  }, [fetchTelemetry, loadInvoices]);

  // Build QR payload for active invoice
  const qrPayload = useMemo(() => {
    if (!activeInvoice) return '';
    if (qrMode === 'raw') return activeInvoice.address;
    const cfg = NETWORK_CONFIG[activeInvoice.network];
    const params = new URLSearchParams();
    params.set('amount', activeInvoice.amount.toFixed(2));
    params.set('label', `Solis Vault ${activeInvoice.orderId}`);
    return `${cfg.uriScheme}:${activeInvoice.address}?${params.toString()}`;
  }, [activeInvoice, qrMode]);

  useEffect(() => {
    let cancelled = false;
    if (!qrPayload) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(qrPayload, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 224,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [qrPayload]);

  const stats = useMemo(() => {
    const totalVolume = invoices
      .filter((i) => i.status !== 'Cancelled' && i.status !== 'Expired')
      .reduce((sum, i) => sum + (Number(i.amount) || 0), 0);
    const paidCount = invoices.filter((i) => i.status === 'Paid').length;
    const paidVolume = invoices
      .filter((i) => i.status === 'Paid')
      .reduce((sum, i) => sum + (Number(i.amount) || 0), 0);
    const pendingCount = invoices.filter((i) => i.status === 'Pending' || i.status === 'Submitted').length;
    return { totalVolume, paidCount, paidVolume, pendingCount };
  }, [invoices]);

  const filteredInvoices = useMemo(() => {
    const needle = searchTerm.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (statusFilter !== 'All' && inv.status !== statusFilter) return false;
      if (!needle) return true;
      return (
        inv.orderId.toLowerCase().includes(needle) ||
        inv.network.toLowerCase().includes(needle) ||
        (inv.txHash || '').toLowerCase().includes(needle) ||
        inv.address.toLowerCase().includes(needle)
      );
    });
  }, [invoices, searchTerm, statusFilter]);

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (state.isFrozen) {
      setCreateError('Your account is frozen by compliance. New invoices are disabled.');
      return;
    }
    const cleanOrder = (orderIdInput.trim() || generateOrderId()).slice(0, 64);
    const amount = Number.parseFloat(amountInput);
    if (!Number.isFinite(amount) || amount < 1 || amount > 1_000_000) {
      setCreateError('Enter an invoice amount between $1.00 and $1,000,000.00.');
      return;
    }
    if (cleanOrder.length < 2) {
      setCreateError('Order ID must be at least 2 characters.');
      return;
    }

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
    const address = NETWORK_CONFIG[network].address;
    const invoiceDocId = `gwinv-${Date.now()}`;

    setCreating(true);
    try {
      await setDoc(doc(db, 'gatewayInvoices', invoiceDocId), {
        ownerId: ownerUid,
        memberId: state.profile.memberId,
        orderId: cleanOrder,
        amount: Number(amount.toFixed(2)),
        network,
        address,
        status: 'Pending',
        createdAtLabel,
        expiresAtLabel,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const created: GatewayInvoiceRecord = {
        id: invoiceDocId,
        ownerId: ownerUid,
        memberId: state.profile.memberId,
        orderId: cleanOrder,
        amount: Number(amount.toFixed(2)),
        network,
        address,
        status: 'Pending',
        createdAtLabel,
        expiresAtLabel,
      };
      setInvoices((prev) => [created, ...prev]);
      setActiveInvoice(created);
      setTxHashInput('');
      setVerifyResult(null);
      setOrderIdInput(generateOrderId());
      onNotify?.(`Invoice ${cleanOrder} created for ${formatMoney(created.amount)}.`);
    } catch {
      setCreateError('Could not create gateway invoice. Please verify your connection and try again.');
    } finally {
      setCreating(false);
    }
  };

  const handleVerifyActiveTx = async () => {
    if (!activeInvoice) return;
    const cleaned = txHashInput.trim();
    if (!cleaned || cleaned.length < 16 || cleaned.length > 128 || !/^[a-zA-Z0-9]+$/.test(cleaned)) {
      setVerifyResult({
        verified: false,
        status: 'invalid',
        message: 'Enter a valid alphanumeric transaction hash (16–128 characters).',
      });
      return;
    }
    setVerifying(true);
    setVerifyResult(null);
    try {
      const res = await fetch(
        `/api/verify-tx?network=${encodeURIComponent(activeInvoice.network)}&txHash=${encodeURIComponent(cleaned)}`
      );
      const data = (await res.json()) as TxVerifyResult;
      setVerifyResult(data);
    } catch {
      setVerifyResult({
        verified: false,
        status: 'error',
        message: 'Unable to reach verification API. You can still submit the hash for manual review.',
      });
    } finally {
      setVerifying(false);
    }
  };

  const handleSubmitPayment = async () => {
    if (!activeInvoice || activeInvoice.status !== 'Pending') return;
    const cleaned = txHashInput.trim();
    if (!cleaned || cleaned.length < 16 || cleaned.length > 128 || !/^[a-zA-Z0-9]+$/.test(cleaned)) {
      setVerifyResult({
        verified: false,
        status: 'invalid',
        message: 'Provide a valid on-chain transaction hash (16–128 alphanumeric chars).',
      });
      return;
    }
    setSubmitting(true);
    try {
      const ok = await onSubmitDeposit(
        activeInvoice.amount,
        NETWORK_CONFIG[activeInvoice.network].label,
        cleaned,
        verifyResult
          ? { verified: Boolean(verifyResult.verified), blockNumber: verifyResult.blockNumber ?? null }
          : undefined,
        activeInvoice.id
      );
      if (ok) {
        setInvoices((prev) =>
          prev.map((inv) =>
            inv.id === activeInvoice.id ? { ...inv, status: 'Submitted', txHash: cleaned } : inv
          )
        );
        setActiveInvoice((prev) =>
          prev && prev.id === activeInvoice.id
            ? { ...prev, status: 'Submitted', txHash: cleaned }
            : prev
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelInvoice = async (inv: GatewayInvoiceRecord) => {
    if (inv.status !== 'Pending') return;
    setCancellingId(inv.id);
    try {
      await updateDoc(doc(db, 'gatewayInvoices', inv.id), {
        status: 'Cancelled',
        updatedAt: serverTimestamp(),
      });
      setInvoices((prev) =>
        prev.map((row) => (row.id === inv.id ? { ...row, status: 'Cancelled' } : row))
      );
      setActiveInvoice((prev) =>
        prev && prev.id === inv.id ? { ...prev, status: 'Cancelled' } : prev
      );
      onNotify?.(`Invoice ${inv.orderId} cancelled.`);
    } catch {
      onNotify?.('Could not cancel invoice. Please try again.');
    } finally {
      setCancellingId(null);
    }
  };

  const handleQuickVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickHash.trim();
    if (!cleaned || cleaned.length < 16 || cleaned.length > 128 || !/^[a-zA-Z0-9]+$/.test(cleaned)) {
      setQuickResult({
        verified: false,
        status: 'invalid',
        message: 'Enter a valid alphanumeric transaction hash (16–128 chars).',
      });
      return;
    }
    setQuickVerifying(true);
    setQuickResult(null);
    try {
      const res = await fetch(
        `/api/verify-tx?network=${encodeURIComponent(quickNet)}&txHash=${encodeURIComponent(cleaned)}`
      );
      const data = (await res.json()) as TxVerifyResult;
      setQuickResult(data);
    } catch {
      setQuickResult({
        verified: false,
        status: 'error',
        message: 'Could not reach the on-chain verifier service right now.',
      });
    } finally {
      setQuickVerifying(false);
    }
  };

  const handleExportCsv = () => {
    if (filteredInvoices.length === 0) return;
    const header = ['Order ID', 'Network', 'Amount (USD)', 'Status', 'TX Hash', 'Address', 'Created', 'Expires'];
    const rows = filteredInvoices.map((i) => [
      escapeCsv(i.orderId),
      escapeCsv(i.network),
      escapeCsv(i.amount.toFixed(2)),
      escapeCsv(i.status),
      escapeCsv(i.txHash || ''),
      escapeCsv(i.address),
      escapeCsv(i.createdAtLabel),
      escapeCsv(i.expiresAtLabel),
    ]);
    const csv = [header.map(escapeCsv).join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `solis-vault-gateway-invoices-${state.profile.memberId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.(`Exported ${filteredInvoices.length} invoice(s) to CSV.`);
  };

  const selectedCfg = NETWORK_CONFIG[network];

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[var(--sv-accent-soft)] border border-[var(--sv-accent-border)] flex items-center justify-center shrink-0">
            <CreditCard className="w-5 h-5 text-[var(--sv-accent-text)]" />
          </div>
          <div>
            <h2 className="text-base font-bold text-[var(--sv-text-primary)]">
              Solis Vault Crypto Gateway
            </h2>
            <p className="text-xs text-[var(--sv-text-muted)] mt-0.5 max-w-2xl">
              Generate USDT/USDC checkout invoices with scannable QR codes, verify transaction
              hashes live on-chain, and route deposits safely through admin compliance review.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('deposit')}
            className="px-3.5 py-2 rounded-xl border border-[var(--sv-border)] bg-[var(--sv-input)] hover:bg-[var(--sv-surface-hover)] text-xs font-semibold text-[var(--sv-text-primary)] cursor-pointer"
          >
            Standard Deposit
          </button>
          <button
            type="button"
            onClick={() => {
              fetchTelemetry(true);
              loadInvoices();
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] text-[var(--sv-accent-ink)] text-xs font-bold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${chainsLoading || invoicesLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-[var(--sv-text-muted)] font-semibold">
            Active Invoice Volume
          </div>
          <div className="text-xl font-bold font-mono-tabular text-[var(--sv-text-primary)] mt-1">
            {formatMoney(stats.totalVolume)}
          </div>
          <div className="text-[11px] text-[var(--sv-text-subtle)] mt-1">
            {invoices.length} total invoice{invoices.length === 1 ? '' : 's'}
          </div>
        </div>
        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-[var(--sv-text-muted)] font-semibold">
            Settled / Paid
          </div>
          <div className="text-xl font-bold font-mono-tabular text-emerald-600 dark:text-emerald-400 mt-1">
            {formatMoney(stats.paidVolume)}
          </div>
          <div className="text-[11px] text-[var(--sv-text-subtle)] mt-1">
            {stats.paidCount} reconciled
          </div>
        </div>
        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-[var(--sv-text-muted)] font-semibold">
            Open Queue
          </div>
          <div className="text-xl font-bold font-mono-tabular text-amber-600 dark:text-amber-400 mt-1">
            {stats.pendingCount}
          </div>
          <div className="text-[11px] text-[var(--sv-text-subtle)] mt-1">
            Pending or awaiting approval
          </div>
        </div>
        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-4">
          <div className="text-[11px] uppercase tracking-wider text-[var(--sv-text-muted)] font-semibold">
            Payment Rails
          </div>
          <div className="text-xl font-bold font-mono-tabular text-sky-600 dark:text-sky-400 mt-1">
            3 Chains
          </div>
          <div className="text-[11px] text-[var(--sv-text-subtle)] mt-1">
            TRC-20 · BEP-20 · ERC-20
          </div>
        </div>
      </div>

      {/* Live Multi-Chain Telemetry Strip */}
      <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--sv-text-primary)]">
              Live Blockchain Rail Status
            </h3>
          </div>
          <span className="text-[11px] font-mono-tabular text-[var(--sv-text-muted)]">
            {chainsUpdatedAt ? `Updated ${chainsUpdatedAt}` : 'Syncing...'}
          </span>
        </div>

        {chainsError ? (
          <p className="text-xs text-amber-700 dark:text-amber-300">{chainsError}</p>
        ) : chainsLoading && chains.length === 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-16 rounded-xl bg-[var(--sv-input)] animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {chains.map((ch) => (
              <div
                key={ch.id}
                className="p-3 rounded-xl bg-[var(--sv-input)] border border-[var(--sv-border)] space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--sv-text-primary)]">{ch.name}</span>
                  <span
                    className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                      ch.status === 'Live'
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {ch.status}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[var(--sv-text-muted)]">
                  <span>Block {ch.block ? ch.block.toLocaleString() : '—'}</span>
                  <span>{ch.feeDisplay}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Main Split: Create Invoice + Active QR Checkout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left: Invoice Creator */}
        <form
          onSubmit={handleCreateInvoice}
          className="xl:col-span-5 bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[var(--sv-text-primary)]">
              Create Gateway Invoice
            </h3>
            <span className="text-[11px] font-mono-tabular text-[var(--sv-text-muted)]">
              30m Lock Window
            </span>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sv-text-muted)]">
              Select Settlement Network
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['TRC20', 'BEP20', 'ERC20'] as GatewayNetwork[]).map((key) => {
                const cfg = NETWORK_CONFIG[key];
                const active = network === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setNetwork(key)}
                    className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--sv-accent-soft)] border-[var(--sv-accent-border)]'
                        : 'bg-[var(--sv-input)] border-[var(--sv-border)] hover:bg-[var(--sv-surface-hover)]'
                    }`}
                  >
                    <div className={`text-xs font-bold ${active ? 'text-[var(--sv-accent-text)]' : 'text-[var(--sv-text-primary)]'}`}>
                      {cfg.asset}
                    </div>
                    <div className="text-[10px] font-mono-tabular text-[var(--sv-text-muted)] mt-0.5">
                      {key}
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[var(--sv-text-subtle)]">
              {selectedCfg.confirmations} · {selectedCfg.feeHint}
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="cgw-order-id"
                className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sv-text-muted)]"
              >
                Order / Invoice Reference
              </label>
              <button
                type="button"
                onClick={() => setOrderIdInput(generateOrderId())}
                className="text-[11px] font-semibold text-[var(--sv-accent-text)] hover:underline cursor-pointer"
              >
                Regenerate
              </button>
            </div>
            <input
              id="cgw-order-id"
              type="text"
              required
              minLength={2}
              maxLength={64}
              value={orderIdInput}
              onChange={(e) => setOrderIdInput(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] outline-hidden text-xs font-mono-tabular text-[var(--sv-text-primary)]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="cgw-amount"
              className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sv-text-muted)]"
            >
              Amount (USD / {selectedCfg.asset})
            </label>
            <input
              id="cgw-amount"
              type="number"
              required
              min="1"
              max="1000000"
              step="0.01"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] outline-hidden text-sm font-mono-tabular font-bold text-[var(--sv-text-primary)]"
            />
            <div className="flex flex-wrap gap-1.5 pt-1">
              {QUICK_AMOUNTS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setAmountInput(amt.toFixed(2))}
                  className="px-2.5 py-1 rounded-lg bg-[var(--sv-input)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-[11px] font-mono-tabular text-[var(--sv-text-primary)] cursor-pointer"
                >
                  ${amt.toLocaleString()}
                </button>
              ))}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[var(--sv-input)] border border-[var(--sv-border)] text-[11px] text-[var(--sv-text-muted)] flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <span>
              Invoices are saved to your encrypted ledger. Balances credit strictly after on-chain
              verification and admin approval — duplicate TX hashes are blocked automatically.
            </span>
          </div>

          {createError && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{createError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={creating || state.isFrozen}
            className="w-full py-3 rounded-xl bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] text-[var(--sv-accent-ink)] text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <QrCode className="w-4 h-4" />}
            <span>{creating ? 'Creating Invoice...' : 'Generate Checkout Invoice & QR'}</span>
          </button>
        </form>

        {/* Right: Active Checkout & TX Verification */}
        <div className="xl:col-span-7 bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[var(--sv-text-primary)]">
              Active Checkout &amp; On-Chain Verification
            </h3>
            {activeInvoice && (
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${STATUS_BADGE_CLASS[activeInvoice.status]}`}
              >
                {activeInvoice.status}
              </span>
            )}
          </div>

          {!activeInvoice ? (
            <div className="py-14 text-center space-y-2 border border-dashed border-[var(--sv-border)] rounded-xl bg-[var(--sv-input)]/40">
              <QrCode className="w-8 h-8 text-[var(--sv-text-subtle)] mx-auto" />
              <p className="text-xs font-semibold text-[var(--sv-text-primary)]">
                No active invoice selected
              </p>
              <p className="text-[11px] text-[var(--sv-text-muted)]">
                Create a new invoice on the left or click any Pending invoice in your history below.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-4 items-center sm:items-start">
                {/* High-contrast scannable QR */}
                <div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-sm shrink-0 flex flex-col items-center gap-2">
                  <div className="w-[168px] h-[168px] flex items-center justify-center">
                    {qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt={`Gateway invoice ${activeInvoice.orderId} QR`}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <Loader2 className="w-5 h-5 text-slate-400 animate-spin" />
                    )}
                  </div>
                  <div className="flex items-center gap-1 bg-slate-100 rounded-md p-0.5 w-full justify-center">
                    <button
                      type="button"
                      onClick={() => setQrMode('raw')}
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                        qrMode === 'raw' ? 'bg-slate-900 text-white' : 'text-slate-600'
                      }`}
                    >
                      Address
                    </button>
                    <button
                      type="button"
                      onClick={() => setQrMode('uri')}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                        qrMode === 'uri' ? 'bg-slate-900 text-white' : 'text-slate-600'
                      }`}
                    >
                      <Link2 className="w-2.5 h-2.5" />
                      URI
                    </button>
                  </div>
                </div>

                {/* Invoice details */}
                <div className="flex-1 min-w-0 w-full space-y-3">
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="p-2.5 rounded-xl bg-[var(--sv-input)] border border-[var(--sv-border)]">
                      <div className="text-[10px] uppercase text-[var(--sv-text-subtle)]">Order ID</div>
                      <div className="text-xs font-mono-tabular font-bold text-[var(--sv-text-primary)] truncate">
                        {activeInvoice.orderId}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[var(--sv-input)] border border-[var(--sv-border)]">
                      <div className="text-[10px] uppercase text-[var(--sv-text-subtle)]">Exact Amount</div>
                      <div className="text-xs font-mono-tabular font-bold text-emerald-600 dark:text-emerald-400">
                        {activeInvoice.amount.toFixed(2)} {NETWORK_CONFIG[activeInvoice.network].asset} ({activeInvoice.network})
                      </div>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-[var(--sv-input)] border border-[var(--sv-border)] space-y-1">
                    <div className="flex items-center justify-between text-[10px] uppercase text-[var(--sv-text-subtle)]">
                      <span>Send strictly to this {activeInvoice.network} address</span>
                      <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-300">
                        <Clock className="w-3 h-3" />
                        Expires {activeInvoice.expiresAtLabel}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <code className="flex-1 text-[11px] font-mono-tabular text-[var(--sv-text-primary)] break-all">
                        {activeInvoice.address}
                      </code>
                      <button
                        type="button"
                        onClick={() => {
                          onCopyText(activeInvoice.address, `${activeInvoice.network} address`);
                          setCopiedAddr(true);
                          setTimeout(() => setCopiedAddr(false), 1800);
                        }}
                        className="p-1.5 rounded-lg bg-[var(--sv-surface)] border border-[var(--sv-border)] hover:bg-[var(--sv-surface-hover)] shrink-0 cursor-pointer"
                        aria-label="Copy address"
                      >
                        {copiedAddr ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 text-[var(--sv-accent-text)]" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {qrDataUrl && (
                      <a
                        href={qrDataUrl}
                        download={`solis-vault-${activeInvoice.orderId}-qr.png`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--sv-accent-soft)] border border-[var(--sv-accent-border)] text-[11px] font-semibold text-[var(--sv-accent-text)]"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download QR</span>
                      </a>
                    )}
                    {activeInvoice.status === 'Pending' && (
                      <button
                        type="button"
                        disabled={cancellingId === activeInvoice.id}
                        onClick={() => handleCancelInvoice(activeInvoice)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-500/15 disabled:opacity-50 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>{cancellingId === activeInvoice.id ? 'Cancelling...' : 'Cancel Invoice'}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* TX Hash submission */}
              {activeInvoice.status === 'Pending' ? (
                <div className="pt-3 border-t border-[var(--sv-border-subtle)] space-y-2.5">
                  <label
                    htmlFor="cgw-tx-hash"
                    className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--sv-text-muted)]"
                  >
                    Paste On-Chain Transaction Hash (TXID)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      id="cgw-tx-hash"
                      type="text"
                      maxLength={128}
                      value={txHashInput}
                      onChange={(e) => setTxHashInput(e.target.value)}
                      placeholder={
                        activeInvoice.network === 'TRC20'
                          ? '64-character TRON TX hash...'
                          : '0x... EVM transaction hash'
                      }
                      className="flex-1 px-3.5 py-2.5 rounded-xl bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] outline-hidden text-xs font-mono-tabular text-[var(--sv-text-primary)]"
                    />
                    <button
                      type="button"
                      disabled={verifying || !txHashInput.trim()}
                      onClick={handleVerifyActiveTx}
                      className="px-4 py-2.5 rounded-xl bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      {verifying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5 text-[var(--sv-accent-text)]" />}
                      <span>Verify On-Chain</span>
                    </button>
                  </div>

                  {verifyResult && (
                    <div
                      className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                        verifyResult.verified
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        {verifyResult.verified ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                        ) : (
                          <AlertCircle className="w-4 h-4 shrink-0" />
                        )}
                        <span>
                          {verifyResult.message}
                          {verifyResult.blockNumber ? ` (Block #${verifyResult.blockNumber})` : ''}
                        </span>
                      </div>
                      {verifyResult.explorerUrl && (
                        <a
                          href={verifyResult.explorerUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-semibold underline"
                        >
                          <span>Explorer</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={submitting || !txHashInput.trim()}
                    onClick={handleSubmitPayment}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                    <span>{submitting ? 'Submitting Payment...' : 'Submit Payment for Approval'}</span>
                  </button>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-[var(--sv-input)] border border-[var(--sv-border)] text-xs text-[var(--sv-text-muted)] space-y-1">
                  <div>
                    Status: <strong className="text-[var(--sv-text-primary)]">{activeInvoice.status}</strong>
                  </div>
                  {activeInvoice.txHash && (
                    <div className="font-mono-tabular break-all text-[11px]">
                      TX Hash: <span className="text-[var(--sv-text-primary)]">{activeInvoice.txHash}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Standalone On-Chain TX Verifier */}
      <form
        onSubmit={handleQuickVerify}
        className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-2xl p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[var(--sv-text-primary)]">
              Standalone On-Chain Transaction Verifier
            </h3>
            <p className="text-xs text-[var(--sv-text-muted)]">
              Check any TRC-20, BEP-20, or ERC-20 transaction hash against public blockchain nodes.
            </p>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <select
            value={quickNet}
            onChange={(e) => setQuickNet(e.target.value as GatewayNetwork)}
            className="px-3 py-2.5 rounded-xl bg-[var(--sv-input)] border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] outline-hidden"
          >
            <option value="TRC20">USDT (TRC-20)</option>
            <option value="BEP20">USDT (BEP-20)</option>
            <option value="ERC20">USDC (ERC-20)</option>
          </select>
          <input
            type="text"
            value={quickHash}
            onChange={(e) => setQuickHash(e.target.value)}
            placeholder="Enter TX hash to inspect on-chain..."
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] outline-hidden text-xs font-mono-tabular text-[var(--sv-text-primary)]"
          />
          <button
            type="submit"
            disabled={quickVerifying || !quickHash.trim()}
            className="px-4 py-2.5 rounded-xl bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] text-[var(--sv-accent-ink)] text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            {quickVerifying ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
            <span>Check TX</span>
          </button>
        </div>
        {quickResult && (
          <div
            className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
              quickResult.verified
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
            }`}
          >
            <span>
              {quickResult.message}
              {quickResult.blockNumber ? ` · Block #${quickResult.blockNumber}` : ''}
            </span>
            {quickResult.explorerUrl && (
              <a
                href={quickResult.explorerUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold underline"
              >
                <span>Open Explorer</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        )}
      </form>

      {/* Invoice History Table */}
      <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[var(--sv-border-subtle)] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[var(--sv-text-primary)]">
              Gateway Invoice History
            </h3>
            <p className="text-[11px] text-[var(--sv-text-muted)]">
              Click a Pending invoice to resume checkout &amp; QR scanning.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--sv-text-subtle)] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search order or TX..."
                className="pl-8 pr-3 py-1.5 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)] text-xs text-[var(--sv-text-primary)] outline-hidden focus:border-[var(--sv-accent)]"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'All' | GatewayInvoiceRecord['status'])}
              className="px-2.5 py-1.5 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)] text-xs text-[var(--sv-text-primary)] outline-hidden"
            >
              <option value="All">All Statuses</option>
              <option value="Pending">Pending</option>
              <option value="Submitted">Submitted</option>
              <option value="Paid">Paid</option>
              <option value="Cancelled">Cancelled</option>
              <option value="Expired">Expired</option>
            </select>
            <button
              type="button"
              disabled={filteredInvoices.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--sv-border)] bg-[var(--sv-input)] hover:bg-[var(--sv-surface-hover)] text-xs font-semibold text-[var(--sv-text-primary)] disabled:opacity-40 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {invoicesError && (
          <div className="p-4 text-xs text-amber-700 dark:text-amber-300 bg-amber-500/5 border-b border-[var(--sv-border-subtle)]">
            {invoicesError}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--sv-input)] text-[10px] uppercase tracking-wider text-[var(--sv-text-muted)]">
              <tr>
                <th className="px-4 py-3">Order ID</th>
                <th className="px-4 py-3">Network</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">TX Hash</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--sv-border-subtle)]">
              {invoicesLoading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[var(--sv-text-muted)]">
                    Loading gateway invoices...
                  </td>
                </tr>
              ) : filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[var(--sv-text-muted)]">
                    No matching gateway invoices yet.
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => (
                  <tr
                    key={inv.id}
                    className={`hover:bg-[var(--sv-surface-hover)]/50 transition-colors ${
                      activeInvoice?.id === inv.id ? 'bg-[var(--sv-accent-soft)]/30' : ''
                    }`}
                  >
                    <td className="px-4 py-3 font-mono-tabular font-bold text-[var(--sv-text-primary)] whitespace-nowrap">
                      {inv.orderId}
                    </td>
                    <td className="px-4 py-3 font-mono-tabular text-[var(--sv-text-primary)] whitespace-nowrap">
                      {inv.network}
                    </td>
                    <td className="px-4 py-3 font-mono-tabular font-semibold text-[var(--sv-text-primary)] whitespace-nowrap">
                      {formatMoney(inv.amount)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${STATUS_BADGE_CLASS[inv.status]}`}
                      >
                        {inv.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono-tabular text-[var(--sv-text-muted)] max-w-[180px] truncate">
                      {inv.txHash || '—'}
                    </td>
                    <td className="px-4 py-3 text-[var(--sv-text-muted)] whitespace-nowrap">
                      {inv.createdAtLabel}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveInvoice(inv);
                          setTxHashInput(inv.txHash || '');
                          setVerifyResult(null);
                        }}
                        className="px-2.5 py-1 rounded-lg border border-[var(--sv-border)] bg-[var(--sv-input)] hover:bg-[var(--sv-surface-hover)] text-[11px] font-semibold text-[var(--sv-accent-text)] cursor-pointer"
                      >
                        {inv.status === 'Pending' ? 'Open Checkout' : 'View'}
                      </button>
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
