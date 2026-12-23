import React, { useState } from 'react';
import {
  ShieldAlert,
  HandCoins,
  FileCheck2,
  Headphones,
  RefreshCw,
  CheckCircle2,
  XCircle,
  MessageSquareReply,
  Clock,
  AlertTriangle,
} from 'lucide-react';
import {
  AdminSupportTicket,
  AdminWithdrawalRecord,
  KycSubmission,
} from '../../types/dashboard';

interface AdminConsoleViewProps {
  withdrawals: AdminWithdrawalRecord[];
  kycSubmissions: KycSubmission[];
  tickets: AdminSupportTicket[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onDecideWithdrawal: (
    item: AdminWithdrawalRecord,
    decision: 'Completed' | 'Rejected',
    note: string
  ) => Promise<void>;
  onDecideKyc: (
    item: KycSubmission,
    decision: 'Approved' | 'Rejected',
    note: string
  ) => Promise<void>;
  onRespondTicket: (
    item: AdminSupportTicket,
    nextStatus: AdminSupportTicket['status'],
    reply: string
  ) => Promise<void>;
}

const formatUsd = (amount: number) =>
  `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const AdminConsoleView: React.FC<AdminConsoleViewProps> = ({
  withdrawals,
  kycSubmissions,
  tickets,
  loading,
  onRefresh,
  onDecideWithdrawal,
  onDecideKyc,
  onRespondTicket,
}) => {
  const [activeTab, setActiveTab] = useState<'withdrawals' | 'kyc' | 'tickets'>('withdrawals');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const pendingWithdrawals = withdrawals.filter(
    (w) => w.status === 'Processing' || w.status === 'Pending'
  );
  const pendingKyc = kycSubmissions.filter((k) => k.status === 'Pending');
  const openTickets = tickets.filter((t) => t.status !== 'Resolved');

  const pendingWdUsd = pendingWithdrawals.reduce((s, w) => s + Number(w.amount || 0), 0);

  const runAction = async (id: string, fn: () => Promise<void>) => {
    setBusyId(id);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--sv-accent-soft)] border border-[var(--sv-accent-border)] flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5 text-[var(--sv-accent-text)]" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[var(--sv-text-primary)]">
              Owner Admin Operations Console
            </h2>
            <p className="text-xs text-[var(--sv-text-muted)] mt-0.5">
              Restricted to verified owner administrator. Approve payouts, audit KYC packets against
              country laws, and resolve support tickets.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[var(--sv-accent-text)] ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Syncing...' : 'Refresh Queues'}</span>
        </button>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sv-text-muted)]">
            PENDING WITHDRAWALS
          </div>
          <div className="text-xl font-bold font-mono-tabular text-[var(--sv-text-primary)] mt-1">
            {pendingWithdrawals.length} · {formatUsd(pendingWdUsd)}
          </div>
        </div>
        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sv-text-muted)]">
            PENDING KYC REVIEWS
          </div>
          <div className="text-xl font-bold font-mono-tabular text-[var(--sv-accent-text)] mt-1">
            {pendingKyc.length} awaiting approval
          </div>
        </div>
        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sv-text-muted)]">
            ACTIVE SUPPORT TICKETS
          </div>
          <div className="text-xl font-bold font-mono-tabular text-sky-700 dark:text-sky-400 mt-1">
            {openTickets.length} open / in review
          </div>
        </div>
      </div>

      {/* Queue Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[var(--sv-surface)] border border-[var(--sv-border)] w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('withdrawals')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'withdrawals'
              ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)] font-bold'
              : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
          }`}
        >
          <HandCoins className="w-3.5 h-3.5" />
          <span>Withdrawals ({pendingWithdrawals.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('kyc')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'kyc'
              ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)] font-bold'
              : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
          }`}
        >
          <FileCheck2 className="w-3.5 h-3.5" />
          <span>KYC Queue ({pendingKyc.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('tickets')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === 'tickets'
              ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)] font-bold'
              : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
          }`}
        >
          <Headphones className="w-3.5 h-3.5" />
          <span>Support Tickets ({openTickets.length})</span>
        </button>
      </div>

      {/* Tab 1: Withdrawals */}
      {activeTab === 'withdrawals' && (
        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl overflow-hidden">
          {withdrawals.length === 0 ? (
            <div className="p-12 text-center text-xs text-[var(--sv-text-muted)]">
              No member withdrawal requests in the queue yet.
            </div>
          ) : (
            <div className="divide-y divide-[var(--sv-border-subtle)]">
              {withdrawals.map((wd) => {
                const isPending = wd.status === 'Processing' || wd.status === 'Pending';
                const noteVal = notes[wd.id] ?? wd.reviewerNote ?? '';
                return (
                  <div key={wd.id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold font-mono-tabular text-[var(--sv-text-primary)]">
                          {formatUsd(wd.amount)}
                        </span>
                        <span className="text-xs font-semibold text-[var(--sv-accent-text)]">
                          {wd.memberName} ({wd.memberId})
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                            wd.status === 'Completed'
                              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25'
                              : wd.status === 'Rejected'
                              ? 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/25'
                              : 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25'
                          }`}
                        >
                          {wd.status}
                        </span>
                      </div>
                      <div className="text-xs text-[var(--sv-text-muted)]">
                        {wd.memberEmail} · {wd.network} · {wd.date}
                      </div>
                      <code className="block text-[11px] font-mono-tabular text-[var(--sv-text-secondary)] break-all">
                        To: {wd.address}
                      </code>
                    </div>

                    {isPending ? (
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                        <input
                          type="text"
                          placeholder="Optional reviewer note / TxHash"
                          value={noteVal}
                          onChange={(e) => setNotes((p) => ({ ...p, [wd.id]: e.target.value }))}
                          className="bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg px-3 py-2 text-xs text-[var(--sv-text-primary)] outline-hidden sm:w-52"
                        />
                        <button
                          type="button"
                          disabled={busyId === wd.id}
                          onClick={() =>
                            runAction(wd.id, () => onDecideWithdrawal(wd, 'Completed', noteVal))
                          }
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === wd.id}
                          onClick={() =>
                            runAction(wd.id, () => onDecideWithdrawal(wd, 'Rejected', noteVal))
                          }
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600/15 hover:bg-red-600/25 border border-red-500/30 text-red-700 dark:text-red-300 text-xs font-bold disabled:opacity-50 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject &amp; Refund</span>
                        </button>
                      </div>
                    ) : (
                      wd.reviewerNote && (
                        <div className="text-xs text-[var(--sv-text-muted)] font-mono-tabular">
                          Note: {wd.reviewerNote}
                        </div>
                      )
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: KYC Queue */}
      {activeTab === 'kyc' && (
        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl overflow-hidden">
          {kycSubmissions.length === 0 ? (
            <div className="p-12 text-center text-xs text-[var(--sv-text-muted)]">
              No member KYC submissions received yet.
            </div>
          ) : (
            <div className="divide-y divide-[var(--sv-border-subtle)]">
              {kycSubmissions.map((item) => {
                const noteVal = notes[item.id] ?? item.reviewerNote ?? '';
                const isRestricted = item.jurisdictionStatus === 'Restricted';
                return (
                  <div key={item.id} className="p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[var(--sv-text-primary)]">
                            {item.legalName}
                          </span>
                          <span className="text-xs font-mono-tabular text-[var(--sv-accent-text)]">
                            {item.memberId}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                              item.status === 'Approved'
                                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25'
                                : item.status === 'Rejected'
                                ? 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/25'
                                : 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25'
                            }`}
                          >
                            {item.status === 'Pending' && <Clock className="w-3 h-3" />}
                            {item.status}
                          </span>
                          {isRestricted && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">
                              <AlertTriangle className="w-3 h-3" />
                              Restricted Jurisdiction
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[var(--sv-text-muted)]">
                          {item.email} · {item.country} ({item.jurisdictionStatus}) · DOB {item.dateOfBirth}
                        </div>
                      </div>

                      <div className="text-right text-[11px] font-mono-tabular text-[var(--sv-text-muted)] space-y-1">
                        <div>
                          {item.documentType} (*{item.documentLast4})
                          {item.taxId ? ` · TIN: ${item.taxId}` : ''}
                        </div>
                        {(item.aadhaarMasked || item.panNumber) && (
                          <div className="flex flex-wrap justify-end gap-1.5">
                            {item.aadhaarMasked && (
                              <span
                                className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${
                                  item.aadhaarApiVerified
                                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25'
                                    : 'bg-[var(--sv-input)] border-[var(--sv-border)]'
                                }`}
                              >
                                Aadhaar: {item.aadhaarMasked}
                                {item.aadhaarApiVerified ? ' ✓ API' : ''}
                              </span>
                            )}
                            {item.panNumber && (
                              <span
                                className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${
                                  item.panApiVerified
                                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25'
                                    : 'bg-[var(--sv-input)] border-[var(--sv-border)]'
                                }`}
                              >
                                PAN: {item.panNumber}
                                {item.panApiVerified ? ' ✓ API' : ''}
                              </span>
                            )}
                          </div>
                        )}
                        <div className="text-[10px] text-[var(--sv-text-subtle)]">
                          {item.documentFileName} ({item.documentFileSizeKb} KB) · SHA:{' '}
                          {item.documentChecksum}
                          {item.aadhaarRefId ? ` · Ref: ${item.aadhaarRefId}` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                      <input
                        type="text"
                        placeholder="Reviewer compliance note or rejection reason..."
                        value={noteVal}
                        onChange={(e) => setNotes((p) => ({ ...p, [item.id]: e.target.value }))}
                        className="flex-1 bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg px-3 py-2 text-xs text-[var(--sv-text-primary)] outline-hidden"
                      />
                      <button
                        type="button"
                        disabled={busyId === item.id || item.status === 'Approved'}
                        onClick={() => runAction(item.id, () => onDecideKyc(item, 'Approved', noteVal))}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Approve KYC</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === item.id || item.status === 'Rejected'}
                        onClick={() => runAction(item.id, () => onDecideKyc(item, 'Rejected', noteVal))}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600/15 hover:bg-red-600/25 border border-red-500/30 text-red-700 dark:text-red-300 text-xs font-bold disabled:opacity-40 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Support Tickets */}
      {activeTab === 'tickets' && (
        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl overflow-hidden">
          {tickets.length === 0 ? (
            <div className="p-12 text-center text-xs text-[var(--sv-text-muted)]">
              No support tickets submitted yet.
            </div>
          ) : (
            <div className="divide-y divide-[var(--sv-border-subtle)]">
              {tickets.map((tk) => {
                const replyVal = notes[tk.id] ?? tk.reply ?? '';
                return (
                  <div key={tk.id} className="p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-[var(--sv-text-primary)]">
                          {tk.subject}
                        </div>
                        <div className="text-[11px] text-[var(--sv-text-muted)] mt-0.5">
                          {tk.memberName} ({tk.memberId}) · {tk.memberEmail} · {tk.category} ·{' '}
                          {tk.priority} · {tk.createdAt}
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold border ${
                          tk.status === 'Resolved'
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25'
                            : 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25'
                        }`}
                      >
                        {tk.status}
                      </span>
                    </div>

                    <p className="text-xs text-[var(--sv-text-secondary)] bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg p-3">
                      {tk.message}
                    </p>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <input
                        type="text"
                        placeholder="Write official support desk reply..."
                        value={replyVal}
                        onChange={(e) => setNotes((p) => ({ ...p, [tk.id]: e.target.value }))}
                        className="flex-1 bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg px-3 py-2 text-xs text-[var(--sv-text-primary)] outline-hidden"
                      />
                      <button
                        type="button"
                        disabled={busyId === tk.id || !replyVal.trim()}
                        onClick={() =>
                          runAction(tk.id, () => onRespondTicket(tk, 'In Review', replyVal.trim()))
                        }
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] disabled:opacity-40 cursor-pointer"
                      >
                        <MessageSquareReply className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                        <span>Send Reply</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId === tk.id}
                        onClick={() =>
                          runAction(tk.id, () =>
                            onRespondTicket(
                              tk,
                              'Resolved',
                              replyVal.trim() || 'Resolved by Solis Vault Compliance Desk.'
                            )
                          )
                        }
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] text-[var(--sv-accent-ink)] text-xs font-bold disabled:opacity-40 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark Resolved</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
