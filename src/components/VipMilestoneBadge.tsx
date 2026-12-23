import React from 'react';
import { Award, Crown, Gem, Shield } from 'lucide-react';
import { getVipMilestone, VipTierId } from '../utils/vipMilestones';

interface VipMilestoneBadgeProps {
  totalStaked: number;
  size?: 'xs' | 'sm';
  showNextHint?: boolean;
}

const TIER_ICONS: Record<VipTierId, React.ComponentType<{ className?: string }>> = {
  bronze: Shield,
  silver: Award,
  gold: Crown,
  diamond: Gem,
};

export const VipMilestoneBadge: React.FC<VipMilestoneBadgeProps> = ({
  totalStaked,
  size = 'sm',
  showNextHint = false,
}) => {
  const milestone = getVipMilestone(totalStaked);

  if (!milestone) {
    if (!showNextHint) return null;
    return (
      <span
        title="Stake $500+ to unlock Bronze VIP milestone"
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[var(--sv-border)] bg-[var(--sv-input)] text-[10px] font-medium text-[var(--sv-text-muted)] whitespace-nowrap"
      >
        <Shield className="w-2.5 h-2.5 opacity-70" />
        <span>Bronze at $500</span>
      </span>
    );
  }

  const Icon = TIER_ICONS[milestone.id];
  const sizeClasses =
    size === 'xs' ? 'px-1.5 py-0.5 text-[10px] gap-1' : 'px-2 py-0.5 text-[11px] gap-1';

  return (
    <span
      title={`${milestone.label} VIP ($${milestone.minVolume.toLocaleString()}+ staked)`}
      className={`inline-flex items-center rounded-md border font-semibold whitespace-nowrap ${sizeClasses} ${milestone.badgeClasses}`}
    >
      <Icon className={size === 'xs' ? 'w-2.5 h-2.5 shrink-0' : 'w-3 h-3 shrink-0'} />
      <span>{milestone.label}</span>
    </span>
  );
};
