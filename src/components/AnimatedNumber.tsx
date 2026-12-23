import React from 'react';
import { useCurrency } from '../currency/CurrencyContext';
import { TweenDirection, useNumberTween } from '../hooks/useNumberTween';

const getTransitionClasses = (
  direction: TweenDirection,
  baseColorClass: string,
  flashColors: boolean
) => {
  const base =
    'inline-block origin-left transition-[color,transform,filter] duration-500 ease-out motion-reduce:transition-none motion-reduce:transform-none';
  if (!flashColors || direction === 'none') {
    return `${base} ${baseColorClass} scale-100`;
  }
  if (direction === 'up') {
    return `${base} text-emerald-600 dark:text-emerald-400 scale-[1.03] drop-shadow-[0_0_8px_rgba(16,185,129,0.35)]`;
  }
  return `${base} text-amber-600 dark:text-amber-400 scale-[0.985] drop-shadow-[0_0_8px_rgba(245,158,11,0.32)]`;
};

interface AnimatedMoneyProps {
  usdAmount: number;
  decimals?: number;
  signed?: boolean;
  durationMs?: number;
  animateOnMount?: boolean;
  flashColors?: boolean;
  baseColorClass?: string;
  className?: string;
}

export const AnimatedMoney: React.FC<AnimatedMoneyProps> = ({
  usdAmount,
  decimals = 2,
  signed = false,
  durationMs = 650,
  animateOnMount = true,
  flashColors = true,
  baseColorClass = 'text-[var(--sv-text-primary)]',
  className = '',
}) => {
  const { formatMoney } = useCurrency();
  // Tween in base USD so toggling USD <-> INR updates formatting instantly without fake count-ups.
  const { value, direction } = useNumberTween(usdAmount, {
    durationMs,
    animateOnMount,
  });

  return (
    <span
      className={`${getTransitionClasses(direction, baseColorClass, flashColors)} ${className}`.trim()}
    >
      {formatMoney(value, { decimals, signed })}
    </span>
  );
};

interface AnimatedSlvProps {
  amount: number;
  decimals?: number;
  durationMs?: number;
  animateOnMount?: boolean;
  flashColors?: boolean;
  baseColorClass?: string;
  className?: string;
}

export const AnimatedSlv: React.FC<AnimatedSlvProps> = ({
  amount,
  decimals = 4,
  durationMs = 650,
  animateOnMount = true,
  flashColors = true,
  baseColorClass = 'text-[var(--sv-text-primary)]',
  className = '',
}) => {
  const { value, direction } = useNumberTween(amount, {
    durationMs,
    animateOnMount,
  });

  return (
    <span
      className={`${getTransitionClasses(direction, baseColorClass, flashColors)} ${className}`.trim()}
    >
      {value.toFixed(decimals)} SLV
    </span>
  );
};
