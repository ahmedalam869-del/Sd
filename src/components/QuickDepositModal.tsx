import React, { useEffect, useState } from 'react';
import { ArrowDownCircle, ArrowRight, Check, Copy, X } from 'lucide-react';
import { DEPOSIT_NETWORKS } from '../data/initialState';
import { useCurrency } from '../currency/CurrencyContext';
import { NavSectionId } from '../types/dashboard';
import { DepositQrCard } from './DepositQrCard';

interface QuickDepositModalProps {
  open: boolean;
  activationWallet: number;
  onClose: () => void;
  onCopyText: (text: string, label: string) => void;
  onGoToDeposit: (section: NavSectionId) => void;
}

export const QuickDepositModal: React.FC<QuickDepositModalProps> = ({
  open,
  activationWallet,
  onClose,
  onCopyText,
  onGoToDeposit,
}) => {
  const { formatMoney, currency, activeRate, currencySymbol } = useCurrency();
  const [selectedNetworkId, setSelectedNetworkId] = useState(DEPOSIT_NETWORKS[0].id);
  const [amount, setAmount] = useState('100');
  const [copiedAddr, setCopiedAddr] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const network =
    DEPOSIT_NETWORKS.find((n) => n.id === selectedNetworkId) || DEPOSIT_NETWORKS[0];
  const parsedAmount = parseFloat(amount) || 0;

  const handleCopyAddress = () => {
    onCopyText(network.address, `${network.label} deposit address`);
    setCopiedAddr(true);
    setTimeout(() => setCopiedAddr(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-deposit-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-2xl shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--sv-border-subtle)] flex items-center justify-between gap-3 sticky top-0 bg-[var(--sv-surface)] z-10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-600 dark:text-sky-400 shrink-0">
              <ArrowDownCircle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="quick-deposit-modal-title"
                className="text-sm font-bold text-[var(--sv-text-primary)] truncate"
              >
                Quick Crypto Deposit
              </h2>
              <p className="text-[11px] text-[var(--sv-text-muted)] font-mono-tabular">
                Activation Wallet: {formatMoney(activationWallet)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close quick deposit modal"
            className="p-2 rounded-lg border border-transparent hover:border-[var(--sv-border)] text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Network Selector */}
          <div className="space-y-2">
            <div className="text-[11px] font-semibold text-[var(--sv-text-secondary)]">
              Select Network
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {DEPOSIT_NETWORKS.map((net) => {
                const active = net.id === selectedNetworkId;
                return (
                  <button
                    key={net.id}
                    type="button"
                    onClick={() => setSelectedNetworkId(net.id)}
                    className={`px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--sv-accent-soft)] border-[var(--sv-accent-border)] text-[var(--sv-accent-text)]'
                        : 'bg-[var(--sv-input)] border-[var(--sv-border)] text-[var(--sv-text-secondary)] hover:border-[var(--sv-border-strong)]'
                    }`}
                  >
                    <div className="text-xs font-bold truncate">{net.asset}</div>
                    <div className="text-[10px] opacity-80 truncate">
                      {net.label.replace(`${net.asset} `, '').replace(/[()]/g, '')}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Optional Amount for Payment URI */}
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1">
              <div className="flex items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="quick-deposit-amount"
                  className="text-[11px] text-[var(--sv-text-muted)]"
                >
                  Deposit Amount (USD · optional for URI QR)
                </label>
                {currency !== 'USD' && (
                  <span className="text-[11px] font-mono-tabular text-[var(--sv-accent-text)]">
                    ≈ {formatMoney(parsedAmount)} (@ {currencySymbol}
                    {activeRate.toFixed(currency === 'EUR' || currency === 'GBP' ? 4 : 2)}/USD)
                  </span>
                )}
              </div>
              <input
                id="quick-deposit-amount"
                type="number"
                min={network.minDeposit}
                step="10"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3 py-2 text-xs font-mono-tabular text-[var(--sv-text-primary)] outline-hidden"
              />
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {[50, 100, 500, 1000].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAmount(String(preset))}
                  className="px-2.5 py-2 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-[11px] font-mono-tabular font-semibold text-[var(--sv-text-secondary)] cursor-pointer"
                >
                  ${preset}
                </button>
              ))}
            </div>
          </div>

          {/* Copyable Treasury Address */}
          <div className="flex items-center gap-2">
            <div className="flex-1 min-w-0 bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg px-3 py-2 text-xs font-mono-tabular text-[var(--sv-text-primary)] truncate select-all">
              {network.address}
            </div>
            <button
              type="button"
              onClick={handleCopyAddress}
              className="px-3 py-2 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] text-[var(--sv-accent-ink)] text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              {copiedAddr ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedAddr ? 'Copied' : 'Copy'}</span>
            </button>
          </div>

          {/* Instant QR Generator */}
          <DepositQrCard
            networkLabel={network.label}
            asset={network.asset}
            uriScheme={network.uriScheme}
            treasuryAddress={network.address}
            usdAmount={parsedAmount}
            onCopyText={onCopyText}
          />

          {/* Footer */}
          <div className="pt-2 border-t border-[var(--sv-border-subtle)] flex flex-wrap items-center justify-between gap-2.5">
            <p className="text-[11px] text-[var(--sv-text-subtle)]">
              Min: {formatMoney(network.minDeposit)} · {network.confirmations}
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onGoToDeposit('deposit');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] cursor-pointer"
            >
              <span>Submit TX Hash &amp; Confirm</span>
              <ArrowRight className="w-3.5 h-3.5 text-[var(--sv-accent-text)]" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
