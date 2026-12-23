import React from 'react';
import { X, Zap, ShieldCheck, ArrowRight, CheckCircle2 } from 'lucide-react';
import { NavSectionId } from '../types/dashboard';

interface ActivateIdModalProps {
  open: boolean;
  memberId: string;
  activationBalance: number;
  onClose: () => void;
  onActivateNow: (useBalance: boolean) => void;
  onGoToDeposit: (target: NavSectionId) => void;
}

const ACTIVATION_FEE = 50;

export const ActivateIdModal: React.FC<ActivateIdModalProps> = ({
  open,
  memberId,
  activationBalance,
  onClose,
  onActivateNow,
  onGoToDeposit,
}) => {
  if (!open) return null;

  const hasEnoughBalance = activationBalance >= ACTIVATION_FEE;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="activate-modal-title"
    >
      <div className="w-full max-w-md bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--sv-border-subtle)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[var(--sv-accent-soft)] border border-[var(--sv-accent-border)] flex items-center justify-center text-[var(--sv-accent-text)]">
              <Zap className="w-4 h-4" />
            </div>
            <h2 id="activate-modal-title" className="text-sm font-bold text-[var(--sv-text-primary)]">
              Activate Member ID ({memberId})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)] rounded-md cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-[var(--sv-text-secondary)] leading-relaxed">
            Activating your Solis Vault ID unlocks staking vaults, 5-level network commissions, and
            0.02% SLV auto-credit rewards on every active stake.
          </p>

          <div className="bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--sv-text-muted)]">Activation Requirement</span>
              <span className="font-mono-tabular font-semibold text-[var(--sv-text-primary)]">
                ${ACTIVATION_FEE.toFixed(2)} USD
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--sv-text-muted)]">Your Activation Wallet</span>
              <span
                className={`font-mono-tabular font-semibold ${
                  hasEnoughBalance
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-400'
                }`}
              >
                ${activationBalance.toFixed(2)} USD
              </span>
            </div>
          </div>

          <ul className="space-y-2 text-xs text-[var(--sv-text-secondary)]">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span>Unlocks direct referral &amp; 5-level bonus payouts</span>
            </li>
            <li className="flex items-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-sky-700 dark:text-sky-400 shrink-0" />
              <span>Instant on-chain member verification badge</span>
            </li>
          </ul>
        </div>

        <div className="px-5 py-4 bg-[var(--sv-table-head)] border-t border-[var(--sv-border-subtle)] flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-xs font-medium text-[var(--sv-text-secondary)] cursor-pointer"
          >
            Cancel
          </button>

          {!hasEnoughBalance ? (
            <>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onGoToDeposit('deposit');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 border border-sky-600/30 text-sky-700 dark:text-sky-300 text-xs font-semibold cursor-pointer"
              >
                <span>Go to Deposit</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onActivateNow(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] text-[var(--sv-accent-ink)] text-xs font-bold cursor-pointer"
              >
                <Zap className="w-3.5 h-3.5 fill-current" />
                <span>Activate Demo ID</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onActivateNow(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] text-[var(--sv-accent-ink)] text-xs font-bold cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5 fill-current" />
              <span>Activate with $50.00</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
