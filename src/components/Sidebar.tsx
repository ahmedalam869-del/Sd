import React from 'react';
import {
  LayoutDashboard,
  Layers,
  ArrowDownCircle,
  HandCoins,
  ArrowLeftRight,
  ReceiptText,
  Users,
  Network,
  UserSquare2,
  Wallet,
  ShieldCheck,
  Headphones,
  Download,
  Activity,
  GitBranch,
  FileCheck2,
  ShieldAlert,
  MessageSquareText,
  LogOut,
  UserCheck,
  CreditCard,
  X,
} from 'lucide-react';
import { KycStatus, NavSectionId } from '../types/dashboard';

interface SidebarProps {
  activeSection: NavSectionId;
  isAdmin: boolean;
  kycStatus: KycStatus;
  onSelectSection: (section: NavSectionId) => void;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavGroup {
  label: string;
  items: {
    id: NavSectionId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'OVERVIEW',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'customer-portal', label: 'Customer Portal', icon: UserCheck },
      { id: 'staking', label: 'Staking', icon: Layers },
      { id: 'live-markets', label: 'Live Markets', icon: Activity },
      { id: 'ai-advisor', label: 'Gemini Advisor', icon: MessageSquareText },
    ],
  },
  {
    label: 'WALLET & EARNINGS',
    items: [
      { id: 'deposit', label: 'Deposit', icon: ArrowDownCircle },
      { id: 'crypto-gateway', label: 'Crypto Gateway', icon: CreditCard },
      { id: 'withdrawals', label: 'Withdrawals', icon: HandCoins },
      { id: 'transfer', label: 'Transfer', icon: ArrowLeftRight },
      { id: 'transactions', label: 'Transactions', icon: ReceiptText },
    ],
  },
  {
    label: 'NETWORK',
    items: [
      { id: 'direct-referrals', label: 'Direct Referrals', icon: Users },
      { id: 'level-earnings', label: 'Level Earnings', icon: Network },
      { id: 'network-tree', label: 'Network Tree', icon: GitBranch },
    ],
  },
  {
    label: 'ACCOUNT & SUPPORT',
    items: [
      { id: 'profile', label: 'Profile', icon: UserSquare2 },
      { id: 'kyc', label: 'KYC Verification', icon: FileCheck2 },
      { id: 'wallet-address', label: 'Wallet Address', icon: Wallet },
      { id: 'security', label: 'Security', icon: ShieldCheck },
      { id: 'support-tickets', label: 'Support Tickets', icon: Headphones },
      { id: 'downloads', label: 'Downloads', icon: Download },
    ],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  isAdmin,
  kycStatus,
  onSelectSection,
  onSignOut,
  mobileOpen,
  onCloseMobile,
}) => {
  const handleSelect = (id: NavSectionId) => {
    onSelectSection(id);
    onCloseMobile();
  };

  const groups: NavGroup[] = isAdmin
    ? [
        ...NAV_GROUPS,
        {
          label: 'ADMINISTRATION',
          items: [{ id: 'admin', label: 'Admin Console', icon: ShieldAlert }],
        },
      ]
    : NAV_GROUPS;

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-xs lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-[248px] bg-[var(--sv-sidebar)] border-r border-[var(--sv-border-subtle)] flex flex-col transition-transform duration-200 ease-out lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="h-[68px] px-4 border-b border-[var(--sv-border-subtle)] flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => handleSelect('dashboard')}
            className="flex items-center gap-2.5 text-left focus:outline-hidden group cursor-pointer"
          >
            <div className="w-8 h-8 rounded-lg bg-[var(--sv-surface-elevated)] border border-[var(--sv-border)] flex items-center justify-center shrink-0">
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" aria-hidden="true">
                <path
                  d="M12 2.5L20 7.2V16.8L12 21.5L4 16.8V7.2L12 2.5Z"
                  stroke="var(--sv-accent-text)"
                  strokeWidth="1.75"
                />
                <path
                  d="M12 6.5L16.5 9.2V14.8L12 17.5L7.5 14.8V9.2L12 6.5Z"
                  fill="#0284C7"
                  fillOpacity="0.22"
                  stroke="#0284C7"
                  strokeWidth="1.4"
                />
                <circle cx="12" cy="12" r="1.8" fill="var(--sv-accent-text)" />
              </svg>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-[13px] font-bold tracking-wide leading-none">
                <span className="text-[var(--sv-text-primary)]">SOLIS</span>
                <span className="text-[var(--sv-accent-text)]">VAULT</span>
              </div>
              <p className="text-[7.5px] tracking-[0.14em] text-[var(--sv-text-muted)] uppercase mt-1 leading-none whitespace-nowrap">
                Worldwide Crypto Solutions
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1.5">
            <span className="px-2 py-0.5 text-[10px] font-semibold tracking-wider text-sky-700 dark:text-[#60A5FA] bg-sky-500/10 border border-sky-600/30 dark:border-[#1E3A6D] rounded-full">
              CRM
            </span>
            <button
              type="button"
              onClick={onCloseMobile}
              className="lg:hidden p-1 text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)] rounded-md"
              aria-label="Close navigation menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Member navigation">
          {groups.map((group) => (
            <div key={group.label}>
              <div className="px-3 mb-2 text-[10px] font-semibold tracking-[0.12em] text-[var(--sv-text-subtle)] uppercase">
                {group.label}
              </div>
              <ul className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeSection === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => handleSelect(item.id)}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-[13px] font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                          isActive
                            ? 'bg-[var(--sv-accent-soft)] border-[var(--sv-accent-border)] text-[var(--sv-accent-text)] font-semibold'
                            : 'bg-transparent border-transparent text-[var(--sv-text-secondary)] hover:text-[var(--sv-text-primary)] hover:bg-[var(--sv-surface-elevated)]'
                        }`}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              isActive ? 'text-[var(--sv-accent-text)]' : 'text-[var(--sv-text-muted)]'
                            }`}
                          />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.id === 'kyc' && kycStatus !== 'Approved' && (
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              kycStatus === 'Pending'
                                ? 'bg-sky-400'
                                : kycStatus === 'Rejected'
                                ? 'bg-red-400'
                                : 'bg-amber-400'
                            }`}
                          />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* Bottom Sign Out */}
        <div className="p-3 border-t border-[var(--sv-border-subtle)] shrink-0">
          <button
            type="button"
            onClick={onSignOut}
            className="w-full flex items-center gap-3 px-3 py-2.5 text-[13px] font-medium text-red-600 dark:text-[#F87171] hover:text-red-700 dark:hover:text-red-300 hover:bg-red-500/10 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>
    </>
  );
};
