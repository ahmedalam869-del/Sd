import React, { useState } from 'react';
import {
  ShieldCheck,
  ArrowRight,
  UserPlus,
  LogIn,
  Layers,
  Wallet,
  Mail,
  Lock,
  Eye,
  EyeOff,
  RefreshCw,
  CheckCircle2,
  LogOut,
  KeyRound,
} from 'lucide-react';
import { ThemeSwitcher } from './ThemeSwitcher';

export interface EmailAuthPayload {
  mode: 'login' | 'register';
  email: string;
  password: string;
  fullName?: string;
  referralCode?: string;
}

interface AuthGateViewProps {
  loading: boolean;
  error: string | null;
  notice?: string | null;
  onGoogleSignIn: (mode: 'login' | 'register', referralCode?: string) => Promise<void>;
  onEmailAuth: (payload: EmailAuthPayload) => Promise<void>;
  onPasswordReset: (email: string) => Promise<void>;
}

export const AuthGateView: React.FC<AuthGateViewProps> = ({
  loading,
  error,
  notice,
  onGoogleSignIn,
  onEmailAuth,
  onPasswordReset,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [referralCode, setReferralCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (forgotMode) {
      if (!email.trim()) return;
      await onPasswordReset(email.trim());
      return;
    }
    if (!email.trim() || password.length < 6) return;
    await onEmailAuth({
      mode,
      email: email.trim(),
      password,
      fullName: fullName.trim() || undefined,
      referralCode: referralCode.trim().toUpperCase() || undefined,
    });
  };

  return (
    <div className="min-h-screen bg-[var(--sv-bg)] text-[var(--sv-text-primary)] flex flex-col justify-between p-4 sm:p-8">
      {/* Minimal Header Brand */}
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-3 py-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-[var(--sv-surface-elevated)] border border-[var(--sv-border)] flex items-center justify-center">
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
          <div>
            <div className="flex items-center gap-1 text-sm font-bold tracking-wide leading-none">
              <span className="text-[var(--sv-text-primary)]">SOLIS</span>
              <span className="text-[var(--sv-accent-text)]">VAULT</span>
            </div>
            <p className="text-[8px] tracking-[0.14em] text-[var(--sv-text-muted)] uppercase mt-1 leading-none">
              Worldwide Crypto Solutions
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <ThemeSwitcher />
          <span className="px-2.5 py-1 text-[11px] font-semibold tracking-wider text-sky-700 dark:text-[#60A5FA] bg-sky-500/10 border border-sky-600/30 dark:border-[#1E3A6D] rounded-full">
            CRM PORTAL
          </span>
        </div>
      </header>

      {/* Main Auth Split Container */}
      <main className="max-w-5xl w-full mx-auto my-auto py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left Informational Panel */}
        <div className="lg:col-span-6 space-y-6">
          <div className="space-y-3">
            <h1 className="text-3xl sm:text-4xl font-bold text-[var(--sv-text-primary)] tracking-tight leading-tight text-balance">
              Member Vault &amp; Staking Console
            </h1>
            <p className="text-sm text-[var(--sv-text-muted)] leading-relaxed max-w-md">
              Sign in with Email &amp; Password or Google to manage staking vaults, jurisdiction-linked
              KYC compliance, 0.02% SLV auto-credits, and 5-tier network payouts.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-4 space-y-1.5">
              <Wallet className="w-4 h-4 text-[var(--sv-accent-text)]" />
              <div className="text-xs font-semibold text-[var(--sv-text-primary)]">
                KYC &amp; Compliance Gating
              </div>
              <p className="text-[11px] text-[var(--sv-text-muted)]">
                Identity verification tied directly to 20 country regulatory frameworks.
              </p>
            </div>
            <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-4 space-y-1.5">
              <Layers className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              <div className="text-xs font-semibold text-[var(--sv-text-primary)]">
                5-Tier Network Sync
              </div>
              <p className="text-[11px] text-[var(--sv-text-muted)]">
                Automated multi-level commission attribution and admin payout controls.
              </p>
            </div>
          </div>
        </div>

        {/* Right Sign In / Register Card */}
        <div className="lg:col-span-6">
          <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-2xl p-6 sm:p-7 shadow-2xl space-y-5">
            {/* Segmented Mode Tabs */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--sv-input)] border border-[var(--sv-border)]">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setForgotMode(false);
                }}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  mode === 'login'
                    ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)] font-bold'
                    : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
                }`}
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setForgotMode(false);
                }}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  mode === 'register'
                    ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)] font-bold'
                    : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Create Account</span>
              </button>
            </div>

            <div className="space-y-1">
              <h2 className="text-lg font-bold text-[var(--sv-text-primary)]">
                {forgotMode
                  ? 'Reset Account Password'
                  : mode === 'login'
                  ? 'Sign in to Member Dashboard'
                  : 'Register New Member ID'}
              </h2>
              <p className="text-xs text-[var(--sv-text-muted)]">
                {forgotMode
                  ? 'Enter your member email to receive a secure password reset link.'
                  : mode === 'login'
                  ? 'Access your Solis Vault wallets, KYC status, and referral network.'
                  : 'Create your Solis Vault account with verified email credentials.'}
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === 'register' && !forgotMode && (
                <div>
                  <label
                    htmlFor="auth-fullname"
                    className="block text-xs text-[var(--sv-text-muted)] mb-1.5"
                  >
                    Full Legal Name
                  </label>
                  <input
                    id="auth-fullname"
                    type="text"
                    required
                    placeholder="e.g. Samsul Alam"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3.5 py-2.5 text-xs text-[var(--sv-text-primary)] placeholder:text-[var(--sv-text-subtle)] outline-hidden"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-xs text-[var(--sv-text-muted)] mb-1.5"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-3.5 h-3.5 text-[var(--sv-text-subtle)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    placeholder="name@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg pl-9 pr-3.5 py-2.5 text-xs text-[var(--sv-text-primary)] placeholder:text-[var(--sv-text-subtle)] outline-hidden"
                  />
                </div>
              </div>

              {!forgotMode && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="auth-password"
                      className="text-xs text-[var(--sv-text-muted)]"
                    >
                      Password {mode === 'register' && '(min 6 characters)'}
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => setForgotMode(true)}
                        className="text-[11px] text-[var(--sv-accent-text)] hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-3.5 h-3.5 text-[var(--sv-text-subtle)] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg pl-9 pr-10 py-2.5 text-xs text-[var(--sv-text-primary)] placeholder:text-[var(--sv-text-subtle)] outline-hidden"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--sv-text-subtle)] hover:text-[var(--sv-text-primary)] cursor-pointer"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              )}

              {mode === 'register' && !forgotMode && (
                <div>
                  <label
                    htmlFor="auth-ref-code"
                    className="block text-xs text-[var(--sv-text-muted)] mb-1.5"
                  >
                    Referral Code (Optional)
                  </label>
                  <input
                    id="auth-ref-code"
                    type="text"
                    placeholder="e.g. TT4V58"
                    maxLength={24}
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value)}
                    className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3.5 py-2.5 text-xs font-mono-tabular uppercase text-[var(--sv-text-primary)] placeholder:text-[var(--sv-text-subtle)] outline-hidden"
                  />
                </div>
              )}

              {error && (
                <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300 leading-relaxed">
                  {error}
                </div>
              )}

              {notice && (
                <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 leading-relaxed">
                  {notice}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] disabled:opacity-50 text-[var(--sv-accent-ink)] text-xs font-bold transition-colors cursor-pointer"
              >
                {forgotMode ? (
                  <KeyRound className="w-3.5 h-3.5" />
                ) : mode === 'login' ? (
                  <LogIn className="w-3.5 h-3.5" />
                ) : (
                  <UserPlus className="w-3.5 h-3.5" />
                )}
                <span>
                  {loading
                    ? 'Please wait...'
                    : forgotMode
                    ? 'Send Password Reset Email'
                    : mode === 'login'
                    ? 'Sign In with Email'
                    : 'Create Verified Account'}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              {forgotMode && (
                <button
                  type="button"
                  onClick={() => setForgotMode(false)}
                  className="w-full text-center text-xs text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)] cursor-pointer"
                >
                  Back to Sign In
                </button>
              )}
            </form>

            {/* Divider */}
            <div className="relative flex items-center">
              <div className="flex-1 border-t border-[var(--sv-border-subtle)]" />
              <span className="px-3 text-[10px] font-semibold uppercase tracking-wider text-[var(--sv-text-subtle)]">
                Or continue with
              </span>
              <div className="flex-1 border-t border-[var(--sv-border-subtle)]" />
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={() => onGoogleSignIn(mode, referralCode.trim().toUpperCase())}
              className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-xl bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] disabled:opacity-50 text-[var(--sv-text-primary)] text-xs font-semibold transition-colors cursor-pointer"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                />
              </svg>
              <span>
                {mode === 'login' ? 'Sign In with Google' : 'Sign Up with Google'}
              </span>
            </button>

            <div className="pt-2 border-t border-[var(--sv-border-subtle)] flex items-center gap-2 text-[11px] text-[var(--sv-text-muted)]">
              <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span>Protected by verified authentication and isolated member records.</span>
            </div>
          </div>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto text-center text-[11px] text-[var(--sv-text-subtle)] py-2">
        Solis Vault CRM · Secure Member Portal
      </footer>
    </div>
  );
};

interface EmailVerificationGateProps {
  email: string;
  loading: boolean;
  onResendVerification: () => Promise<void>;
  onRefreshVerification: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const EmailVerificationGate: React.FC<EmailVerificationGateProps> = ({
  email,
  loading,
  onResendVerification,
  onRefreshVerification,
  onSignOut,
}) => {
  return (
    <div className="min-h-screen bg-[var(--sv-bg)] text-[var(--sv-text-primary)] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-2xl p-6 sm:p-7 shadow-2xl space-y-5">
        <div className="flex items-center justify-between">
          <div className="w-11 h-11 rounded-xl bg-[var(--sv-accent-soft)] border border-[var(--sv-accent-border)] flex items-center justify-center">
            <Mail className="w-5 h-5 text-[var(--sv-accent-text)]" />
          </div>
          <ThemeSwitcher />
        </div>

        <div className="space-y-1.5">
          <h1 className="text-lg font-bold text-[var(--sv-text-primary)]">
            Verify Your Email Address
          </h1>
          <p className="text-xs text-[var(--sv-text-muted)] leading-relaxed">
            A verification link was sent to{' '}
            <span className="font-semibold text-[var(--sv-text-primary)]">{email}</span>. Security
            rules require a verified email before opening your Solis Vault ledger or submitting KYC.
          </p>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={loading}
            onClick={onRefreshVerification}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] disabled:opacity-50 text-[var(--sv-accent-ink)] text-xs font-bold cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{loading ? 'Checking...' : "I've Verified — Continue to Vault"}</span>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={onResendVerification}
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Resend Verification Email</span>
          </button>

          <button
            type="button"
            onClick={onSignOut}
            className="w-full inline-flex items-center justify-center gap-2 py-2 px-4 rounded-xl text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out / Switch Account</span>
          </button>
        </div>
      </div>
    </div>
  );
};
