import {
  AccountStatus,
  LevelEarningsBreakdown,
  ReferralMember,
} from '../types/dashboard';
import { LEVEL_COMMISSION_TIERS, INITIAL_LEVEL_BREAKDOWN } from '../data/initialState';

export interface TierQualificationStatus {
  level: number;
  label: string;
  commissionPercent: number;
  requirement: string;
  qualified: boolean;
  progressLabel: string;
  earnedUsd: number;
  memberCount: number;
  tierVolume: number;
}

export function normalizeBreakdown(
  raw: unknown,
  fallbackTotal: number
): LevelEarningsBreakdown {
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    const l1 = Number(obj.l1 || 0);
    const l2 = Number(obj.l2 || 0);
    const l3 = Number(obj.l3 || 0);
    const l4 = Number(obj.l4 || 0);
    const l5 = Number(obj.l5 || 0);
    const sum = l1 + l2 + l3 + l4 + l5;
    if (sum > 0 || fallbackTotal === 0) {
      return { l1, l2, l3, l4, l5 };
    }
  }
  return { ...INITIAL_LEVEL_BREAKDOWN, l1: Number(fallbackTotal || 0) };
}

export function getBreakdownForLevel(
  breakdown: LevelEarningsBreakdown,
  level: number
): number {
  switch (level) {
    case 1:
      return breakdown.l1;
    case 2:
      return breakdown.l2;
    case 3:
      return breakdown.l3;
    case 4:
      return breakdown.l4;
    case 5:
      return breakdown.l5;
    default:
      return 0;
  }
}

export function addToBreakdown(
  breakdown: LevelEarningsBreakdown,
  level: number,
  amount: number
): LevelEarningsBreakdown {
  const next = { ...breakdown };
  if (level === 1) next.l1 = Number((next.l1 + amount).toFixed(2));
  else if (level === 2) next.l2 = Number((next.l2 + amount).toFixed(2));
  else if (level === 3) next.l3 = Number((next.l3 + amount).toFixed(2));
  else if (level === 4) next.l4 = Number((next.l4 + amount).toFixed(2));
  else if (level === 5) next.l5 = Number((next.l5 + amount).toFixed(2));
  return next;
}

export function computeTierQualifications(
  accountStatus: AccountStatus,
  referrals: ReferralMember[],
  breakdown: LevelEarningsBreakdown
): TierQualificationStatus[] {
  const activeDirects = referrals.filter((r) => r.level === 1 && r.status === 'Active').length;
  const totalNetworkVolume = referrals.reduce((sum, r) => sum + Number(r.totalStaked || 0), 0);

  return LEVEL_COMMISSION_TIERS.map((tier) => {
    const levelMembers = referrals.filter((r) => r.level === tier.level);
    const tierVolume = levelMembers.reduce((s, r) => s + Number(r.totalStaked || 0), 0);

    let qualified = false;
    let progressLabel = '';

    if (tier.level === 1) {
      qualified = accountStatus === 'Active';
      progressLabel = qualified ? 'Unlocked (Active ID)' : 'Activate Member ID';
    } else if (tier.level === 2) {
      qualified = accountStatus === 'Active' && activeDirects >= 2;
      progressLabel = `${Math.min(activeDirects, 2)} / 2 Active L1`;
    } else if (tier.level === 3) {
      qualified = accountStatus === 'Active' && activeDirects >= 4;
      progressLabel = `${Math.min(activeDirects, 4)} / 4 Active L1`;
    } else if (tier.level === 4) {
      qualified = accountStatus === 'Active' && totalNetworkVolume >= 5000;
      progressLabel = `$${Math.min(totalNetworkVolume, 5000).toLocaleString()} / $5,000 Vol`;
    } else {
      qualified = accountStatus === 'Active' && totalNetworkVolume >= 15000;
      progressLabel = `$${Math.min(totalNetworkVolume, 15000).toLocaleString()} / $15,000 Vol`;
    }

    return {
      level: tier.level,
      label: tier.label,
      commissionPercent: tier.commissionPercent,
      requirement: tier.requirement,
      qualified,
      progressLabel,
      earnedUsd: getBreakdownForLevel(breakdown, tier.level),
      memberCount: levelMembers.length,
      tierVolume,
    };
  });
}
