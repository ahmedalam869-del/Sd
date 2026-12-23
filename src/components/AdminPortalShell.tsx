import React, { useState } from 'react';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Globe,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  Mail,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { ThemeSwitcher } from './ThemeSwitcher';
import { CurrencySwitcher } from './CurrencySwitcher';
import { EmailAuthPayload } from './AuthGateView';

interface AdminPortalAuthGateProps {
  loading: boolean;
  error: string | null;
  notice?: string | null;
  onGoogleSignIn: () => Promise<void>;
  onEmailAuth: (payload: EmailAuthPayload) => Promise<void>;
  onGoPublicPortal: () => void;
  onGoMemberLogin: () => void;
}

export const AdminPortalAuthGate: React.FC<AdminPortalAuthGateProps> = ({
  loading,
  error,
  notice,
  onGoogleSignIn,
  onEmailAuth,
  onGoPublicPortal,
  onGoMemberLogin,
}) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || password.length < 6) return;
    await onEmailAuth({
      mode: 'login',
      email: email.trim(),
      password,
    });
  };

  return (
    <div className="min-h-screen bg-[var(--sv-bg)] text-[var(--sv-text-primary)] flex flex-col justify-between p-4 sm:p-8">
      <header className="max-w-5xl w-full mx-auto flex flex-wrap items-center justify-between gap-3 py-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-[var(--sv-accent-soft)] border border-[var(--sv-accent-border)] flex items-center justify-center">
            <ShieldCheck className="w-5 h-5 text-[var(--sv-accent-text)]" />
          </div>
          <div>
            <div className="flex items-center gap-1.5 text-sm font-bold tracking-wide leading-none">
              <span className="text-[var(--sv-text-primary)]">SOLIS</span>
              <span className="text-[var(--sv-accent-text)]">VAULT</span>
            </div>
            <p className="text-[9px] tracking-[0.16em] text-[var(--sv-text-muted)] uppercase mt-1 leading-none">
              Admin Operations Portal
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onGoPublicPortal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[var(--sv-border)] bg-[var(--sv-surface)] hover:bg-[var(--sv-surface-hover)] text-[var(--sv-text-primary)] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Public Portal</span>
          </button>
          <button
            type="button"
            onClick={onGoMemberLogin}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[var(--sv-border)] bg-[var(--sv-surface)] hover:bg-[var(--sv-surface-hover)] text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)] transition-colors cursor-pointer"
          >
            Member Login
          </button>
          <ThemeSwitcher />
        </div>
      </header>

      <main className="max-w-md w-full mx-auto my-auto py-8">
        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-2xl p-6 sm:p-7 shadow-2xl space-y-5">
          <div className="space-y-2 text-center">
            <div className="w-12 h-12 mx-auto rounded-xl bg-[var(--sv-accent-soft)] border border-[var(--sv-accent-border)] flex items-center justify-center">
              <ShieldAlert className="w-6 h-6 text-[var(--sv-accent-text)]" />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-[var(--sv-text-primary)]">
              Administrator Sign In
            </h1>
            <p className="text-xs text-[var(--sv-text-muted)] leading-relaxed">
              Separate operations portal restricted to the verified owner administrator account.
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {notice && (
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300">
              {notice}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label
                htmlFor="admin-portal-email"
                className="block text-[11px] font-semibold text-[var(--sv-text-muted)] mb-1"
              >
                Admin Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[var(--sv-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="admin-portal-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@domain.com"
                  className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg pl-9 pr-3 py-2.5 text-sm text-[var(--sv-text-primary)] outline-hidden"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-portal-password"
                className="block text-[11px] font-semibold text-[var(--sv-text-muted)] mb-1"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[var(--sv-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="admin-portal-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg pl-9 pr-10 py-2.5 text-sm text-[var(--sv-text-primary)] outline-hidden"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--sv-text-subtle)] hover:text-[var(--sv-text-primary)] p-1 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] disabled:opacity-50 text-[var(--sv-accent-ink)] text-sm font-bold transition-colors cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>{loading ? 'Signing in...' : 'Sign In to Admin Portal'}</span>
            </button>
          </form>

          <div className="relative flex items-center py-1">
            <div className="flex-1 border-t border-[var(--sv-border)]" />
            <span className="px-3 text-[10px] uppercase tracking-wider text-[var(--sv-text-subtle)]">
              Or
            </span>
            <div className="flex-1 border-t border-[var(--sv-border)]" />
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void onGoogleSignIn()}
            className="w-full py-2.5 px-4 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] disabled:opacity-50 transition-colors cursor-pointer"
          >
            Continue with Google (Verified Owner)
          </button>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto py-3 text-center text-[11px] text-[var(--sv-text-subtle)]">
        Solis Vault Admin Portal · Protected by verified authentication and server-side security rules
      </footer>
    </div>
  );
};

interface AdminPortalAccessDeniedProps {
  email: string;
  onGoPublicPortal: () => void;
  onGoMemberPortal: () => void;
  onSignOut: () => void;
}

export const AdminPortalAccessDenied: React.FC<AdminPortalAccessDeniedProps> = ({
  email,
  onGoPublicPortal,
  onGoMemberPortal,
  onSignOut,
}) => (
  <div className="min-h-screen bg-[var(--sv-bg)] text-[var(--sv-text-primary)] flex items-center justify-center p-4">
    <div className="max-w-md w-full bg-[var(--sv-surface)] border border-red-500/30 rounded-2xl p-6 sm:p-7 shadow-2xl space-y-5 text-center">
      <div className="w-12 h-12 mx-auto rounded-xl bg-red-500/15 border border-red-500/30 flex items-center justify-center text-red-600 dark:text-red-400">
        <ShieldAlert className="w-6 h-6" />
      </div>
      <div className="space-y-1.5">
        <h1 className="text-lg font-bold text-[var(--sv-text-primary)]">
          Admin Access Restricted
        </h1>
        <p className="text-xs text-[var(--sv-text-muted)] leading-relaxed">
          Signed in as <strong className="text-[var(--sv-text-primary)]">{email}</strong>. This
          separate Admin Portal is reserved exclusively for the verified owner administrator.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={onGoMemberPortal}
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] text-[var(--sv-accent-ink)] text-xs font-bold cursor-pointer"
        >
          <LayoutDashboard className="w-3.5 h-3.5" />
          <span>Open Member CRM</span>
        </button>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onGoPublicPortal}
            className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Public Portal</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-xs font-semibold text-red-700 dark:text-red-300 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  </div>
);

interface AdminPortalShellProps {
  adminEmail: string;
  onGoPublicPortal: () => void;
  onGoMemberPortal: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

export const AdminPortalShell: React.FC<AdminPortalShellProps> = ({
  adminEmail,
  onGoPublicPortal,
  onGoMemberPortal,
  onSignOut,
  children,
}) => (
  <div className="min-h-screen bg-[var(--sv-bg)] text-[var(--sv-text-primary)] flex flex-col">
    <header className="sticky top-0 z-30 bg-[var(--sv-sidebar)]/95 backdrop-blur-md border-b border-[var(--sv-border)] px-4 sm:px-6 lg:px-8 py-3">
      <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[var(--sv-accent-soft)] border border-[var(--sv-accent-border)] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-[var(--sv-accent-text)]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold tracking-wide text-[var(--sv-text-primary)] whitespace-nowrap">
                SOLIS <span className="text-[var(--sv-accent-text)]">ADMIN PORTAL</span>
              </span>
              <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-400">
                Owner Verified
              </span>
            </div>
            <p className="text-[11px] font-mono-tabular text-[var(--sv-text-muted)] truncate">
              {adminEmail}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CurrencySwitcher />
          <ThemeSwitcher />
          <button
            type="button"
            onClick={onGoPublicPortal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            <span className="hidden sm:inline">Public Portal</span>
          </button>
          <button
            type="button"
            onClick={onGoMemberPortal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] cursor-pointer"
          >
            <LayoutDashboard className="w-3.5 h-3.5 text-[var(--sv-accent-text)]" />
            <span className="hidden sm:inline">Member CRM</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 text-xs font-semibold text-red-700 dark:text-red-300 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </div>
    </header>

    <main className="flex-1 w-full max-w-[1440px] mx-auto p-4 sm:p-6 lg:p-8">{children}</main>
  </div>
);
