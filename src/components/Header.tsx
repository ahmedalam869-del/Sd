import React, { useState, useRef, useEffect } from 'react';
import { ChevronDown, Menu, User, Wallet, ShieldCheck, RotateCcw, LogOut } from 'lucide-react';
import { MemberProfile, NavSectionId } from '../types/dashboard';
import { CurrencySwitcher } from './CurrencySwitcher';
import { ThemeSwitcher } from './ThemeSwitcher';
import { VipMilestoneBadge } from './VipMilestoneBadge';

interface HeaderProps {
  title: string;
  profile: MemberProfile;
  totalStaked?: number;
  onOpenMobileMenu: () => void;
  onNavigate: (section: NavSectionId) => void;
  onResetDemo: () => void;
  onSignOut: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  title,
  profile,
  totalStaked = 0,
  onOpenMobileMenu,
  onNavigate,
  onResetDemo,
  onSignOut,
}) => {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const avatarInitial = profile.fullName.trim().charAt(0).toUpperCase() || 'S';

  return (
    <header className="h-[68px] px-4 sm:px-7 border-b border-[var(--sv-border-subtle)] bg-[var(--sv-bg)]/95 backdrop-blur-sm flex items-center justify-between gap-4 shrink-0 relative z-30">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 rounded-lg bg-[var(--sv-surface)] border border-[var(--sv-border)] text-[var(--sv-text-secondary)] hover:text-[var(--sv-text-primary)]"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>
        <h1 className="text-lg sm:text-[19px] font-bold text-[var(--sv-text-primary)] tracking-tight truncate">
          {title}
        </h1>
      </div>

      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        <CurrencySwitcher />
        <ThemeSwitcher />

        {/* User Account Trigger */}
        <div className="relative shrink-0" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setDropdownOpen((prev) => !prev)}
            className="flex items-center gap-3 pl-2 pr-3.5 py-1.5 rounded-full bg-[var(--sv-surface)] border border-[var(--sv-border)] hover:border-[var(--sv-border-strong)] transition-colors cursor-pointer"
            aria-expanded={dropdownOpen}
            aria-haspopup="menu"
          >
            <div className="w-8 h-8 rounded-full bg-[var(--sv-accent)] text-[var(--sv-accent-ink)] font-bold text-xs flex items-center justify-center shrink-0">
              {avatarInitial}
            </div>
            <div className="hidden sm:block text-left">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-[var(--sv-text-primary)] tracking-wide leading-tight whitespace-nowrap">
                  {profile.fullName}
                </span>
                <VipMilestoneBadge totalStaked={totalStaked} size="xs" />
              </div>
              <div className="text-[11px] font-medium text-[var(--sv-accent-text)] leading-tight whitespace-nowrap">
                {profile.roleLabel}
              </div>
            </div>
            <ChevronDown
              className={`w-3.5 h-3.5 text-[var(--sv-text-muted)] transition-transform duration-150 ${
                dropdownOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {dropdownOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-2 w-56 rounded-xl bg-[var(--sv-surface)] border border-[var(--sv-border)] shadow-2xl py-1.5 z-50"
            >
              <div className="px-3.5 py-2 border-b border-[var(--sv-border-subtle)] space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[var(--sv-text-primary)] truncate">
                    {profile.fullName}
                  </p>
                  <VipMilestoneBadge totalStaked={totalStaked} size="xs" />
                </div>
                <p className="text-[11px] font-mono-tabular text-[var(--sv-text-muted)]">
                  ID: {profile.memberId}
                </p>
              </div>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setDropdownOpen(false);
                  onNavigate('profile');
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[var(--sv-text-secondary)] hover:text-[var(--sv-text-primary)] hover:bg-[var(--sv-surface-elevated)] transition-colors cursor-pointer"
              >
                <User className="w-3.5 h-3.5 text-[var(--sv-text-muted)]" />
                <span>Profile Settings</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setDropdownOpen(false);
                  onNavigate('wallet-address');
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[var(--sv-text-secondary)] hover:text-[var(--sv-text-primary)] hover:bg-[var(--sv-surface-elevated)] transition-colors cursor-pointer"
              >
                <Wallet className="w-3.5 h-3.5 text-[var(--sv-text-muted)]" />
                <span>Payout Wallets</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setDropdownOpen(false);
                  onNavigate('security');
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-[var(--sv-text-secondary)] hover:text-[var(--sv-text-primary)] hover:bg-[var(--sv-surface-elevated)] transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[var(--sv-text-muted)]" />
                <span>Security &amp; 2FA</span>
              </button>

              <div className="my-1 border-t border-[var(--sv-border-subtle)]" />

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setDropdownOpen(false);
                  onResetDemo();
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-amber-700 dark:text-amber-300 hover:bg-amber-500/10 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Initial State</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setDropdownOpen(false);
                  onSignOut();
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
