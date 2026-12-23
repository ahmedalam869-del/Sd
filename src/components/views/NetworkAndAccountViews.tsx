import React, { useState } from 'react';
import {
  Users,
  Network,
  UserSquare2,
  Wallet,
  ShieldCheck,
  Headphones,
  Download,
  Copy,
  Check,
  Plus,
  Trash2,
  UserPlus,
  FileText,
  Lock,
  Palette,
  TrendingUp,
  CheckCircle2,
  KeyRound,
  History,
} from 'lucide-react';
import {
  MemberProfile,
  MemberState,
  NavSectionId,
  SavedWalletAddress,
  SecurityEventRecord,
  SupportTicket,
} from '../../types/dashboard';
import { DOWNLOAD_RESOURCES } from '../../data/initialState';
import { JURISDICTION_LAWS } from '../../data/jurisdictionLaws';
import { NetworkTreeChart } from '../NetworkTreeChart';
import { THEME_OPTIONS, useTheme } from '../../theme/ThemeContext';
import { computeTierQualifications } from '../../utils/commissions';

const formatUsd = (amount: number) =>
  `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/* -------------------------------------------------------------------------- */
/*                            DIRECT REFERRALS VIEW                           */
/* -------------------------------------------------------------------------- */
interface DirectReferralsViewProps {
  state: MemberState;
  onCopyText: (text: string, label: string) => void;
  onSimulateReferral: (level?: number, parentMemberId?: string, stakeVolume?: number) => void;
  onRecordReferralStake: (referralId: string, stakeAmount: number) => Promise<void>;
}

export const DirectReferralsView: React.FC<DirectReferralsViewProps> = ({
  state,
  onCopyText,
  onSimulateReferral,
  onRecordReferralStake,
}) => {
  const [copied, setCopied] = useState(false);
  const [levelFilter, setLevelFilter] = useState<number>(0);
  const referralUrl = `https://solisvault.site/register?ref=${state.profile.memberId}`;

  const handleCopy = () => {
    onCopyText(referralUrl, 'Referral link');
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const filteredReferrals =
    levelFilter === 0
      ? state.referrals
      : state.referrals.filter((r) => r.level === levelFilter);

  return (
    <div className="space-y-4">
      <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-[var(--sv-accent-text)]" />
            <h2 className="text-sm font-semibold text-[var(--sv-text-primary)]">
              Multi-Tier Referral Network (Levels 1–5)
            </h2>
          </div>
          <p className="text-xs text-[var(--sv-text-muted)] mt-1">
            Automated commissions credit across Levels 1–5 (8% &rarr; 4% &rarr; 2.5% &rarr; 1.5% &rarr; 1%) whenever downline stakes activate.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] text-[var(--sv-accent-ink)] text-xs font-bold cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Link Copied' : 'Copy Referral Link'}</span>
          </button>

          <button
            type="button"
            onClick={() => onSimulateReferral(1, state.profile.memberId, 500)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-[var(--sv-text-primary)] text-xs font-medium cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
            <span>Add Level 1 Member</span>
          </button>
        </div>
      </div>

      <NetworkTreeChart state={state} onAddDownline={onSimulateReferral} />

      <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--sv-border-subtle)] flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-[var(--sv-text-primary)]">
            Network Roster ({filteredReferrals.length})
          </h3>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)]">
            {[0, 1, 2, 3, 4, 5].map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setLevelFilter(lvl)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-mono-tabular font-medium cursor-pointer ${
                  levelFilter === lvl
                    ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)] font-bold'
                    : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
                }`}
              >
                {lvl === 0 ? 'All' : `L${lvl}`}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--sv-border-subtle)] bg-[var(--sv-table-head)]">
                <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
                  MEMBER ID
                </th>
                <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
                  NAME
                </th>
                <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
                  TIER / UPLINE
                </th>
                <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
                  STAKED VOLUME
                </th>
                <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
                  EARNED
                </th>
                <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase text-right">
                  ACTION
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredReferrals.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-5 py-12 text-center text-xs text-[var(--sv-text-muted)]"
                  >
                    No downline members at this tier yet. Share code{' '}
                    <span className="font-mono-tabular font-semibold text-[var(--sv-accent-text)]">
                      {state.profile.memberId}
                    </span>{' '}
                    or add a downline node in the tree above.
                  </td>
                </tr>
              ) : (
                filteredReferrals.map((ref) => (
                  <tr
                    key={ref.id}
                    className="border-b border-[var(--sv-border-subtle)] last:border-b-0"
                  >
                    <td className="px-5 py-3 text-xs font-mono-tabular font-semibold text-[var(--sv-accent-text)]">
                      {ref.memberId}
                    </td>
                    <td className="px-5 py-3 text-xs text-[var(--sv-text-primary)] font-medium">
                      <div>{ref.name}</div>
                      <div className="text-[10px] text-[var(--sv-text-subtle)]">{ref.joinedAt}</div>
                    </td>
                    <td className="px-5 py-3 text-xs font-mono-tabular text-[var(--sv-text-secondary)]">
                      <span className="px-2 py-0.5 rounded-md bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/25 text-[10px] font-semibold">
                        L{ref.level}
                      </span>
                      {ref.parentMemberId && (
                        <span className="ml-1.5 text-[10px] text-[var(--sv-text-muted)]">
                          &larr; {ref.parentMemberId}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-xs font-mono-tabular text-[var(--sv-text-secondary)]">
                      {formatUsd(ref.totalStaked)}
                    </td>
                    <td className="px-5 py-3 text-xs font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
                      +{formatUsd(ref.commissionGenerated || 0)}
                    </td>
                    <td className="px-5 py-3 text-xs text-right">
                      <button
                        type="button"
                        onClick={() => onRecordReferralStake(ref.id, 500)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-[11px] font-semibold text-[var(--sv-text-primary)] cursor-pointer"
                      >
                        <TrendingUp className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                        <span>+$500 Stake</span>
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

/* -------------------------------------------------------------------------- */
/*                             LEVEL EARNINGS VIEW                            */
/* -------------------------------------------------------------------------- */
export const LevelEarningsView: React.FC<{ state: MemberState }> = ({ state }) => {
  const tierStatuses = computeTierQualifications(
    state.accountStatus,
    state.referrals,
    state.levelEarningsBreakdown
  );
  const totalVolume = state.referrals.reduce((s, r) => s + Number(r.totalStaked || 0), 0);
  const unlockedCount = tierStatuses.filter((t) => t.qualified).length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5">
          <div className="text-[11px] font-semibold tracking-wider text-[var(--sv-text-muted)] uppercase">
            TOTAL LEVEL EARNINGS (L1–L5)
          </div>
          <div className="text-2xl font-bold text-[var(--sv-text-primary)] font-mono-tabular mt-1.5">
            {formatUsd(state.levelEarning)}
          </div>
          <div className="text-xs text-[var(--sv-text-subtle)] mt-1.5">
            Credited automatically to Income Wallet
          </div>
        </div>

        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5">
          <div className="text-[11px] font-semibold tracking-wider text-[var(--sv-text-muted)] uppercase">
            NETWORK MEMBERS &amp; VOLUME
          </div>
          <div className="text-2xl font-bold text-[var(--sv-accent-text)] font-mono-tabular mt-1.5">
            {state.referrals.length} · {formatUsd(totalVolume)}
          </div>
          <div className="text-xs text-[var(--sv-text-subtle)] mt-1.5">
            Across all 5 downline tiers
          </div>
        </div>

        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5">
          <div className="text-[11px] font-semibold tracking-wider text-[var(--sv-text-muted)] uppercase">
            UNLOCKED COMMISSION TIERS
          </div>
          <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 font-mono-tabular mt-1.5">
            {unlockedCount} / 5 Tiers
          </div>
          <div className="text-xs text-[var(--sv-text-subtle)] mt-1.5">
            Account status: {state.accountStatus}
          </div>
        </div>
      </div>

      <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl overflow-hidden">
        <div className="px-5 py-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Network className="w-4 h-4 text-[var(--sv-accent-text)]" />
            <h2 className="text-sm font-semibold text-[var(--sv-text-primary)]">
              Automated 5-Tier Commission Breakdown
            </h2>
          </div>
          <span className="text-[11px] text-[var(--sv-text-muted)]">
            Live tier tracking per payout
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-y border-[var(--sv-border-subtle)] bg-[var(--sv-table-head)]">
                <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
                  TIER
                </th>
                <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
                  RATE
                </th>
                <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
                  QUALIFICATION &amp; PROGRESS
                </th>
                <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
                  NODES / VOL
                </th>
                <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase text-right">
                  EARNED TO DATE
                </th>
              </tr>
            </thead>
            <tbody>
              {tierStatuses.map((tier) => (
                <tr
                  key={tier.level}
                  className="border-b border-[var(--sv-border-subtle)] last:border-b-0"
                >
                  <td className="px-5 py-3 text-xs font-semibold text-[var(--sv-text-primary)] whitespace-nowrap">
                    {tier.label}
                  </td>
                  <td className="px-5 py-3 text-xs font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                    {tier.commissionPercent.toFixed(1)}%
                  </td>
                  <td className="px-5 py-3 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                          tier.qualified
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25'
                            : 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25'
                        }`}
                      >
                        {tier.qualified ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <Lock className="w-3 h-3" />
                        )}
                        <span>{tier.progressLabel}</span>
                      </span>
                      <span className="text-[11px] text-[var(--sv-text-muted)]">
                        {tier.requirement}
                      </span>
                    </div>
                  </td>
                  <td className="px-5 py-3 text-xs font-mono-tabular text-[var(--sv-text-muted)] whitespace-nowrap">
                    {tier.memberCount} · {formatUsd(tier.tierVolume)}
                  </td>
                  <td className="px-5 py-3 text-xs font-mono-tabular font-bold text-[var(--sv-text-primary)] text-right whitespace-nowrap">
                    {formatUsd(tier.earnedUsd)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*                                PROFILE VIEW                                */
/* -------------------------------------------------------------------------- */
interface ProfileViewProps {
  profile: MemberProfile;
  onSaveProfile: (updated: Partial<MemberProfile>) => void;
  onOpenJurisdictions?: (section: NavSectionId) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  onSaveProfile,
  onOpenJurisdictions,
}) => {
  const { theme, setTheme } = useTheme();
  const [fullName, setFullName] = useState(profile.fullName);
  const [email, setEmail] = useState(profile.email);
  const [phone, setPhone] = useState(profile.phone);
  const [country, setCountry] = useState(profile.country);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveProfile({
      fullName: fullName.trim().toUpperCase() || profile.fullName,
      email: email.trim(),
      phone: phone.trim(),
      country: country.trim(),
    });
  };

  return (
    <div className="space-y-4 max-w-2xl">
      <form
        onSubmit={handleSubmit}
        className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-5"
      >
        <div className="flex items-center gap-2 border-b border-[var(--sv-border-subtle)] pb-4">
          <UserSquare2 className="w-4 h-4 text-[var(--sv-accent-text)]" />
          <h2 className="text-sm font-semibold text-[var(--sv-text-primary)]">
            Member Profile Details
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="profile-name"
              className="block text-xs text-[var(--sv-text-muted)] mb-1.5"
            >
              Full Name
            </label>
            <input
              id="profile-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3.5 py-2.5 text-xs text-[var(--sv-text-primary)] outline-hidden"
            />
          </div>

          <div>
            <label
              htmlFor="profile-id"
              className="block text-xs text-[var(--sv-text-muted)] mb-1.5"
            >
              Member ID
            </label>
            <input
              id="profile-id"
              type="text"
              value={profile.memberId}
              disabled
              className="w-full bg-[var(--sv-input)] border border-[var(--sv-border-subtle)] rounded-lg px-3.5 py-2.5 text-xs font-mono-tabular font-semibold text-[var(--sv-accent-text)] opacity-85"
            />
          </div>

          <div>
            <label
              htmlFor="profile-email"
              className="block text-xs text-[var(--sv-text-muted)] mb-1.5"
            >
              Email Address
            </label>
            <input
              id="profile-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3.5 py-2.5 text-xs text-[var(--sv-text-primary)] outline-hidden"
            />
          </div>

          <div>
            <label
              htmlFor="profile-phone"
              className="block text-xs text-[var(--sv-text-muted)] mb-1.5"
            >
              Phone Number
            </label>
            <input
              id="profile-phone"
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3.5 py-2.5 text-xs font-mono-tabular text-[var(--sv-text-primary)] outline-hidden"
            />
          </div>

          <div className="sm:col-span-2">
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="profile-country" className="text-xs text-[var(--sv-text-muted)]">
                Country / Jurisdiction
              </label>
              {onOpenJurisdictions && (
                <button
                  type="button"
                  onClick={() => onOpenJurisdictions('jurisdictions')}
                  className="text-[11px] text-[var(--sv-accent-text)] hover:underline cursor-pointer"
                >
                  View Country Laws &rarr;
                </button>
              )}
            </div>
            <input
              id="profile-country"
              list="solis-jurisdiction-countries"
              type="text"
              placeholder="Select or enter your country"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3.5 py-2.5 text-xs text-[var(--sv-text-primary)] outline-hidden"
            />
            <datalist id="solis-jurisdiction-countries">
              {JURISDICTION_LAWS.map((j) => (
                <option key={j.id} value={j.country} />
              ))}
            </datalist>
          </div>
        </div>

        <button
          type="submit"
          className="px-5 py-2.5 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] text-[var(--sv-accent-ink)] text-xs font-bold transition-colors cursor-pointer"
        >
          Save Profile Changes
        </button>
      </form>

      {/* Display Theme Preferences */}
      <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2 border-b border-[var(--sv-border-subtle)] pb-3">
          <Palette className="w-4 h-4 text-[var(--sv-accent-text)]" />
          <div>
            <h3 className="text-sm font-semibold text-[var(--sv-text-primary)]">
              Display Theme Preference
            </h3>
            <p className="text-[11px] text-[var(--sv-text-muted)]">
              Switch between High-Contrast Light mode and dark console palettes. Saved automatically.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {THEME_OPTIONS.map((opt) => {
            const active = opt.id === theme;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTheme(opt.id)}
                className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--sv-accent-soft)] border-[var(--sv-accent-border)]'
                    : 'bg-[var(--sv-input)] border-[var(--sv-border)] hover:border-[var(--sv-border-strong)]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="w-7 h-7 rounded-lg border border-slate-400/40 flex items-center justify-center shrink-0"
                    style={{ backgroundColor: opt.swatchBg }}
                  >
                    <span
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: opt.swatchAccent }}
                    />
                  </span>
                  <div className="min-w-0">
                    <div
                      className={`text-xs font-semibold truncate ${
                        active ? 'text-[var(--sv-accent-text)]' : 'text-[var(--sv-text-primary)]'
                      }`}
                    >
                      {opt.name}
                    </div>
                    <div className="text-[11px] text-[var(--sv-text-muted)] truncate">
                      {opt.description}
                    </div>
                  </div>
                </div>
                {active && <Check className="w-4 h-4 text-[var(--sv-accent-text)] shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*                            WALLET ADDRESS VIEW                             */
/* -------------------------------------------------------------------------- */
interface WalletAddressViewProps {
  addresses: SavedWalletAddress[];
  onAddAddress: (
    label: string,
    network: SavedWalletAddress['network'],
    address: string
  ) => void;
  onRemoveAddress: (id: string) => void;
}

export const WalletAddressView: React.FC<WalletAddressViewProps> = ({
  addresses,
  onAddAddress,
  onRemoveAddress,
}) => {
  const [label, setLabel] = useState('Primary Payout Wallet');
  const [network, setNetwork] = useState<SavedWalletAddress['network']>('USDT (TRC-20)');
  const [address, setAddress] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!address.trim() || address.trim().length < 10) return;
    onAddAddress(label.trim() || 'Payout Wallet', network, address.trim());
    setAddress('');
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      <form
        onSubmit={handleSubmit}
        className="xl:col-span-5 bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-4"
      >
        <div className="flex items-center gap-2">
          <Wallet className="w-4 h-4 text-[var(--sv-accent-text)]" />
          <h2 className="text-sm font-semibold text-[var(--sv-text-primary)]">Add Payout Wallet</h2>
        </div>

        <div>
          <label htmlFor="wa-label" className="block text-xs text-[var(--sv-text-muted)] mb-1.5">
            Wallet Label
          </label>
          <input
            id="wa-label"
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3.5 py-2.5 text-xs text-[var(--sv-text-primary)] outline-hidden"
          />
        </div>

        <div>
          <label htmlFor="wa-net" className="block text-xs text-[var(--sv-text-muted)] mb-1.5">
            Network
          </label>
          <select
            id="wa-net"
            value={network}
            onChange={(e) => setNetwork(e.target.value as SavedWalletAddress['network'])}
            className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3.5 py-2.5 text-xs text-[var(--sv-text-primary)] outline-hidden"
          >
            <option value="USDT (TRC-20)">USDT (TRC-20)</option>
            <option value="USDT (BEP-20)">USDT (BEP-20)</option>
            <option value="USDC (ERC-20)">USDC (ERC-20)</option>
            <option value="SLV Network">SLV Network</option>
          </select>
        </div>

        <div>
          <label htmlFor="wa-addr" className="block text-xs text-[var(--sv-text-muted)] mb-1.5">
            Wallet Address
          </label>
          <input
            id="wa-addr"
            type="text"
            placeholder="Paste public wallet address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3.5 py-2.5 text-xs font-mono-tabular text-[var(--sv-text-primary)] placeholder:text-[var(--sv-text-subtle)] outline-hidden"
          />
        </div>

        <button
          type="submit"
          disabled={address.trim().length < 10}
          className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] disabled:opacity-40 text-[var(--sv-accent-ink)] text-xs font-bold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Save Wallet Address</span>
        </button>
      </form>

      <div className="xl:col-span-7 bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-semibold text-[var(--sv-text-primary)]">
          Saved Withdrawal Addresses
        </h3>

        {addresses.length === 0 ? (
          <div className="py-12 text-center text-xs text-[var(--sv-text-muted)] border border-dashed border-[var(--sv-border)] rounded-lg">
            No payout wallet addresses saved yet. Add one on the left for faster withdrawals.
          </div>
        ) : (
          <div className="space-y-2.5">
            {addresses.map((item) => (
              <div
                key={item.id}
                className="bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-[var(--sv-text-primary)]">
                      {item.label}
                    </span>
                    <span className="text-[11px] font-medium text-[var(--sv-accent-text)]">
                      {item.network}
                    </span>
                  </div>
                  <div className="text-xs font-mono-tabular text-[var(--sv-text-muted)] truncate mt-1">
                    {item.address}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onRemoveAddress(item.id)}
                  className="p-2 rounded-md text-[var(--sv-text-muted)] hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                  aria-label="Delete wallet address"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*                               SECURITY VIEW                                */
/* -------------------------------------------------------------------------- */
interface SecurityViewProps {
  twoFactorEnabled: boolean;
  hasPasswordProvider: boolean;
  hasGoogleProvider: boolean;
  userEmail: string;
  securityEvents: SecurityEventRecord[];
  onToggleTwoFactor: () => Promise<void>;
  onChangePassword: (currentPw: string, newPw: string) => Promise<void>;
  onLinkPassword: (newPw: string) => Promise<void>;
  onCopyText: (text: string, label: string) => void;
}

export const SecurityView: React.FC<SecurityViewProps> = ({
  twoFactorEnabled,
  hasPasswordProvider,
  hasGoogleProvider,
  userEmail,
  securityEvents,
  onToggleTwoFactor,
  onChangePassword,
  onLinkPassword,
  onCopyText,
}) => {
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwLoading, setPwLoading] = useState(false);

  const [setup2faOpen, setSetup2faOpen] = useState(false);
  const [totpSecret] = useState('SVLT-7K9M-2Q4P-8W3X');
  const [totpCode, setTotpCode] = useState('');

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPw.length < 8 || newPw !== confirmPw) return;
    if (hasPasswordProvider && !currentPw) return;
    setPwLoading(true);
    try {
      if (hasPasswordProvider) {
        await onChangePassword(currentPw, newPw);
      } else {
        await onLinkPassword(newPw);
      }
      setCurrentPw('');
      setNewPw('');
      setConfirmPw('');
    } finally {
      setPwLoading(false);
    }
  };

  const handleConfirm2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (totpCode.trim().length !== 6) return;
    await onToggleTwoFactor();
    setSetup2faOpen(false);
    setTotpCode('');
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 2FA & Linked Auth Providers */}
        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--sv-accent-text)]" />
              <h2 className="text-sm font-semibold text-[var(--sv-text-primary)]">
                Two-Factor Authentication &amp; Providers
              </h2>
            </div>
            <div className="flex items-center gap-1.5">
              {hasGoogleProvider && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/25">
                  Google Linked
                </span>
              )}
              {hasPasswordProvider && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25">
                  Password Linked
                </span>
              )}
            </div>
          </div>

          <p className="text-xs text-[var(--sv-text-muted)] leading-relaxed">
            Protect withdrawals, wallet modifications, and P2P transfers using a TOTP authenticator
            application. Active account: <strong className="text-[var(--sv-text-primary)]">{userEmail}</strong>.
          </p>

          <div className="bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg p-4 flex items-center justify-between gap-4">
            <div>
              <div className="text-xs font-semibold text-[var(--sv-text-primary)]">
                Authenticator App Protection (TOTP)
              </div>
              <div className="text-[11px] text-[var(--sv-text-muted)] mt-0.5">
                Status:{' '}
                <span
                  className={
                    twoFactorEnabled
                      ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                      : 'font-semibold text-amber-700 dark:text-amber-400'
                  }
                >
                  {twoFactorEnabled ? 'Enabled & Verified' : 'Not Configured'}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (twoFactorEnabled) {
                  onToggleTwoFactor();
                } else {
                  setSetup2faOpen((prev) => !prev);
                }
              }}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                twoFactorEnabled
                  ? 'bg-red-500/15 border border-red-500/30 text-red-700 dark:text-red-300 hover:bg-red-500/25'
                  : 'bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] text-[var(--sv-accent-ink)]'
              }`}
            >
              {twoFactorEnabled ? 'Disable 2FA' : setup2faOpen ? 'Cancel Setup' : 'Configure 2FA'}
            </button>
          </div>

          {setup2faOpen && !twoFactorEnabled && (
            <form
              onSubmit={handleConfirm2fa}
              className="bg-[var(--sv-input)] border border-[var(--sv-accent-border)] rounded-lg p-4 space-y-3"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--sv-text-primary)] flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-[var(--sv-accent-text)]" />
                  Authenticator Setup Key
                </span>
                <button
                  type="button"
                  onClick={() => onCopyText(totpSecret, '2FA Setup Key')}
                  className="text-[11px] font-semibold text-[var(--sv-accent-text)] hover:underline cursor-pointer"
                >
                  Copy Key
                </button>
              </div>
              <code className="block px-3 py-2 rounded-md bg-[var(--sv-surface)] border border-[var(--sv-border)] text-xs font-mono-tabular text-[var(--sv-text-primary)] tracking-widest">
                {totpSecret}
              </code>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="Enter 6-digit verification code"
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="flex-1 bg-[var(--sv-surface)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3 py-2 text-xs font-mono-tabular text-[var(--sv-text-primary)] outline-hidden"
                />
                <button
                  type="submit"
                  disabled={totpCode.length !== 6}
                  className="px-4 py-2 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] disabled:opacity-40 text-[var(--sv-accent-ink)] text-xs font-bold cursor-pointer"
                >
                  Activate
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Real Firebase Password Update / Linking */}
        <form
          onSubmit={handlePasswordSubmit}
          className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[var(--sv-accent-text)]" />
            <h2 className="text-sm font-semibold text-[var(--sv-text-primary)]">
              {hasPasswordProvider ? 'Change Account Password' : 'Add Email & Password Sign-In'}
            </h2>
          </div>

          {hasPasswordProvider ? (
            <div>
              <label htmlFor="sec-curr" className="block text-xs text-[var(--sv-text-muted)] mb-1.5">
                Current Password
              </label>
              <input
                id="sec-curr"
                type="password"
                value={currentPw}
                onChange={(e) => setCurrentPw(e.target.value)}
                className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3.5 py-2 text-xs text-[var(--sv-text-primary)] outline-hidden"
              />
            </div>
          ) : (
            <p className="text-xs text-[var(--sv-text-muted)] leading-relaxed">
              Your account currently signs in with Google. Set a vault password below to link Email &amp; Password authentication to <strong>{userEmail}</strong>.
            </p>
          )}

          <div>
            <label htmlFor="sec-new" className="block text-xs text-[var(--sv-text-muted)] mb-1.5">
              New Password (min 8 characters)
            </label>
            <input
              id="sec-new"
              type="password"
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3.5 py-2 text-xs text-[var(--sv-text-primary)] outline-hidden"
            />
          </div>

          <div>
            <label htmlFor="sec-conf" className="block text-xs text-[var(--sv-text-muted)] mb-1.5">
              Confirm New Password
            </label>
            <input
              id="sec-conf"
              type="password"
              value={confirmPw}
              onChange={(e) => setConfirmPw(e.target.value)}
              className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3.5 py-2 text-xs text-[var(--sv-text-primary)] outline-hidden"
            />
          </div>

          <button
            type="submit"
            disabled={
              pwLoading ||
              (hasPasswordProvider && !currentPw) ||
              newPw.length < 8 ||
              newPw !== confirmPw
            }
            className="px-4 py-2 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] disabled:opacity-40 text-xs font-bold text-[var(--sv-accent-ink)] cursor-pointer"
          >
            {pwLoading
              ? 'Updating Auth...'
              : hasPasswordProvider
              ? 'Update Account Password'
              : 'Link Password Credential'}
          </button>
        </form>
      </div>

      {/* Persistent Security Audit Log */}
      <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl overflow-hidden">
        <div className="px-5 py-4 flex items-center gap-2 border-b border-[var(--sv-border-subtle)]">
          <History className="w-4 h-4 text-[var(--sv-accent-text)]" />
          <h3 className="text-sm font-semibold text-[var(--sv-text-primary)]">
            Security &amp; Access Audit Log
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--sv-border-subtle)] bg-[var(--sv-table-head)]">
                <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
                  EVENT
                </th>
                <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
                  DETAILS
                </th>
                <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase">
                  METHOD
                </th>
                <th className="px-5 py-2.5 text-[11px] font-semibold tracking-wider text-[var(--sv-table-col)] uppercase text-right">
                  DATE
                </th>
              </tr>
            </thead>
            <tbody>
              {securityEvents.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-5 py-8 text-center text-xs text-[var(--sv-text-muted)]">
                    No recorded security events yet.
                  </td>
                </tr>
              ) : (
                securityEvents.map((ev) => (
                  <tr key={ev.id} className="border-b border-[var(--sv-border-subtle)] last:border-b-0">
                    <td className="px-5 py-3 text-xs font-semibold text-[var(--sv-text-primary)] whitespace-nowrap">
                      {ev.action}
                    </td>
                    <td className="px-5 py-3 text-xs text-[var(--sv-text-secondary)]">
                      {ev.detail}
                    </td>
                    <td className="px-5 py-3 text-xs font-mono-tabular text-[var(--sv-accent-text)] whitespace-nowrap">
                      {ev.provider}
                    </td>
                    <td className="px-5 py-3 text-xs font-mono-tabular text-[var(--sv-text-muted)] text-right whitespace-nowrap">
                      {ev.date}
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

/* -------------------------------------------------------------------------- */
/*                            SUPPORT TICKETS VIEW                            */
/* -------------------------------------------------------------------------- */
interface SupportTicketsViewProps {
  tickets: SupportTicket[];
  onCreateTicket: (
    subject: string,
    category: SupportTicket['category'],
    priority: SupportTicket['priority'],
    message: string
  ) => void;
}

export const SupportTicketsView: React.FC<SupportTicketsViewProps> = ({
  tickets,
  onCreateTicket,
}) => {
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<SupportTicket['category']>('Account & Activation');
  const [priority, setPriority] = useState<SupportTicket['priority']>('Normal');
  const [message, setMessage] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) return;
    onCreateTicket(subject.trim(), category, priority, message.trim());
    setSubject('');
    setMessage('');
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      <form
        onSubmit={handleSubmit}
        className="xl:col-span-5 bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-4"
      >
        <div className="flex items-center gap-2">
          <Headphones className="w-4 h-4 text-[var(--sv-accent-text)]" />
          <h2 className="text-sm font-semibold text-[var(--sv-text-primary)]">
            Open Support Ticket
          </h2>
        </div>

        <div>
          <label htmlFor="tk-subject" className="block text-xs text-[var(--sv-text-muted)] mb-1.5">
            Subject
          </label>
          <input
            id="tk-subject"
            type="text"
            placeholder="Brief summary of your inquiry"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3.5 py-2.5 text-xs text-[var(--sv-text-primary)] placeholder:text-[var(--sv-text-subtle)] outline-hidden"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="tk-cat" className="block text-xs text-[var(--sv-text-muted)] mb-1.5">
              Category
            </label>
            <select
              id="tk-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value as SupportTicket['category'])}
              className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg px-3 py-2 text-xs text-[var(--sv-text-primary)] outline-hidden"
            >
              <option value="Account & Activation">Account &amp; Activation</option>
              <option value="Deposits & Withdrawals">Deposits &amp; Withdrawals</option>
              <option value="Staking & SLV">Staking &amp; SLV</option>
              <option value="Security">Security</option>
              <option value="General">General</option>
            </select>
          </div>
          <div>
            <label htmlFor="tk-pri" className="block text-xs text-[var(--sv-text-muted)] mb-1.5">
              Priority
            </label>
            <select
              id="tk-pri"
              value={priority}
              onChange={(e) => setPriority(e.target.value as SupportTicket['priority'])}
              className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg px-3 py-2 text-xs text-[var(--sv-text-primary)] outline-hidden"
            >
              <option value="Normal">Normal</option>
              <option value="High">High</option>
              <option value="Urgent">Urgent</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="tk-msg" className="block text-xs text-[var(--sv-text-muted)] mb-1.5">
            Message
          </label>
          <textarea
            id="tk-msg"
            rows={4}
            placeholder="Describe your question or transaction ID..."
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3.5 py-2.5 text-xs text-[var(--sv-text-primary)] placeholder:text-[var(--sv-text-subtle)] outline-hidden resize-none"
          />
        </div>

        <button
          type="submit"
          disabled={!subject.trim() || !message.trim()}
          className="w-full py-2.5 px-4 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] disabled:opacity-40 text-[var(--sv-accent-ink)] text-xs font-bold cursor-pointer"
        >
          Submit Ticket
        </button>
      </form>

      <div className="xl:col-span-7 bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-semibold text-[var(--sv-text-primary)]">
          Your Support Tickets
        </h3>

        {tickets.length === 0 ? (
          <div className="py-12 text-center text-xs text-[var(--sv-text-muted)] border border-dashed border-[var(--sv-border)] rounded-lg">
            No support tickets submitted yet. Our member desk responds within 2 hours.
          </div>
        ) : (
          <div className="space-y-3">
            {tickets.map((tk) => (
              <div
                key={tk.id}
                className="bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-[var(--sv-text-primary)]">
                    {tk.subject}
                  </div>
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/25">
                    {tk.status}
                  </span>
                </div>
                <div className="text-[11px] text-[var(--sv-text-muted)]">
                  {tk.category} · {tk.priority} · {tk.createdAt}
                </div>
                <p className="text-xs text-[var(--sv-text-secondary)]">{tk.message}</p>
                {tk.reply && (
                  <div className="mt-2 p-3 rounded-md bg-[var(--sv-surface)] border border-[var(--sv-accent-border)] text-xs space-y-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--sv-accent-text)]">
                      Compliance &amp; Admin Desk Response
                    </div>
                    <p className="text-[var(--sv-text-primary)]">{tk.reply}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*                               DOWNLOADS VIEW                               */
/* -------------------------------------------------------------------------- */
export const DownloadsView: React.FC<{ onDownload: (title: string) => void }> = ({
  onDownload,
}) => {
  const triggerTextDownload = (title: string, summary: string) => {
    const content = `SOLIS VAULT CRM — ${title}\n\n${summary}\n\nGenerated from Member Portal.\n`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    onDownload(title);
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {DOWNLOAD_RESOURCES.map((res) => (
        <div
          key={res.id}
          className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 flex flex-col justify-between gap-4"
        >
          <div>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-[var(--sv-accent-text)] font-medium">
                <FileText className="w-4 h-4" />
                <span>{res.category}</span>
              </div>
              <span className="text-[11px] font-mono-tabular text-[var(--sv-text-muted)]">
                {res.format} · {res.size}
              </span>
            </div>
            <h3 className="text-sm font-bold text-[var(--sv-text-primary)] mt-2">{res.title}</h3>
            <p className="text-xs text-[var(--sv-text-muted)] mt-1.5 leading-relaxed">
              {res.summary}
            </p>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-[var(--sv-border-subtle)]">
            <span className="text-[11px] text-[var(--sv-text-subtle)]">Updated {res.updated}</span>
            <button
              type="button"
              onClick={() => triggerTextDownload(res.title, res.summary)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[var(--sv-accent-text)]" />
              <span>Download</span>
            </button>
          </div>
        </div>
      ))}
    </div>
  );
};
