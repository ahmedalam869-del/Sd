export type VipTierId = 'bronze' | 'silver' | 'gold' | 'diamond';

export interface VipMilestone {
  id: VipTierId;
  label: 'Bronze' | 'Silver' | 'Gold' | 'Diamond';
  minVolume: number;
  dailyYieldBoostPercent: number;
  withdrawalFeePercent: number;
  slvSwapBonusPercent: number;
  badgeClasses: string;
  svgBgDark: string;
  svgBorderDark: string;
  svgTextDark: string;
  svgBgLight: string;
  svgBorderLight: string;
  svgTextLight: string;
}

export interface EffectiveVipPerks {
  tierLabel: 'Standard' | VipMilestone['label'];
  tierId: 'standard' | VipTierId;
  dailyYieldBoostPercent: number;
  withdrawalFeePercent: number;
  slvSwapBonusPercent: number;
  effectiveSlvRateUsd: number;
}

export const BASE_SLV_USD_RATE = 10.0;
export const BASE_WITHDRAWAL_FEE_PERCENT = 2.0;

export const VIP_MILESTONES: VipMilestone[] = [
  {
    id: 'bronze',
    label: 'Bronze',
    minVolume: 500,
    dailyYieldBoostPercent: 0.05,
    withdrawalFeePercent: 1.75,
    slvSwapBonusPercent: 5,
    badgeClasses:
      'bg-amber-700/15 border-amber-700/35 text-amber-900 dark:bg-amber-600/15 dark:border-amber-500/35 dark:text-amber-300',
    svgBgDark: '#2A1B10',
    svgBorderDark: '#D97706',
    svgTextDark: '#FBBF24',
    svgBgLight: '#FEF3C7',
    svgBorderLight: '#B45309',
    svgTextLight: '#92400E',
  },
  {
    id: 'silver',
    label: 'Silver',
    minVolume: 2500,
    dailyYieldBoostPercent: 0.1,
    withdrawalFeePercent: 1.5,
    slvSwapBonusPercent: 10,
    badgeClasses:
      'bg-slate-500/15 border-slate-500/35 text-slate-700 dark:bg-slate-400/15 dark:border-slate-300/35 dark:text-slate-200',
    svgBgDark: '#1E293B',
    svgBorderDark: '#94A3B8',
    svgTextDark: '#E2E8F0',
    svgBgLight: '#F1F5F9',
    svgBorderLight: '#64748B',
    svgTextLight: '#334155',
  },
  {
    id: 'gold',
    label: 'Gold',
    minVolume: 5000,
    dailyYieldBoostPercent: 0.2,
    withdrawalFeePercent: 1.0,
    slvSwapBonusPercent: 15,
    badgeClasses:
      'bg-yellow-500/15 border-yellow-600/35 text-yellow-800 dark:bg-yellow-400/15 dark:border-yellow-400/40 dark:text-yellow-300',
    svgBgDark: '#2B220B',
    svgBorderDark: '#F5C451',
    svgTextDark: '#FDE68A',
    svgBgLight: '#FEF9C3',
    svgBorderLight: '#CA8A04',
    svgTextLight: '#854D0E',
  },
  {
    id: 'diamond',
    label: 'Diamond',
    minVolume: 15000,
    dailyYieldBoostPercent: 0.35,
    withdrawalFeePercent: 0.5,
    slvSwapBonusPercent: 25,
    badgeClasses:
      'bg-sky-500/15 border-sky-500/40 text-sky-800 dark:bg-sky-400/15 dark:border-sky-400/45 dark:text-sky-200',
    svgBgDark: '#0C2438',
    svgBorderDark: '#38BDF8',
    svgTextDark: '#BAE6FD',
    svgBgLight: '#E0F2FE',
    svgBorderLight: '#0284C7',
    svgTextLight: '#0369A1',
  },
];

export function getVipMilestone(totalStaked: number): VipMilestone | null {
  const volume = Number(totalStaked || 0);
  for (let i = VIP_MILESTONES.length - 1; i >= 0; i -= 1) {
    if (volume >= VIP_MILESTONES[i].minVolume) {
      return VIP_MILESTONES[i];
    }
  }
  return null;
}

export function getNextVipMilestone(totalStaked: number): VipMilestone | null {
  const volume = Number(totalStaked || 0);
  return VIP_MILESTONES.find((m) => volume < m.minVolume) || null;
}

export function getEffectiveVipPerks(totalStaked: number): EffectiveVipPerks {
  const milestone = getVipMilestone(totalStaked);
  if (!milestone) {
    return {
      tierLabel: 'Standard',
      tierId: 'standard',
      dailyYieldBoostPercent: 0,
      withdrawalFeePercent: BASE_WITHDRAWAL_FEE_PERCENT,
      slvSwapBonusPercent: 0,
      effectiveSlvRateUsd: BASE_SLV_USD_RATE,
    };
  }
  return {
    tierLabel: milestone.label,
    tierId: milestone.id,
    dailyYieldBoostPercent: milestone.dailyYieldBoostPercent,
    withdrawalFeePercent: milestone.withdrawalFeePercent,
    slvSwapBonusPercent: milestone.slvSwapBonusPercent,
    effectiveSlvRateUsd: Number(
      (BASE_SLV_USD_RATE * (1 + milestone.slvSwapBonusPercent / 100)).toFixed(2)
    ),
  };
}
