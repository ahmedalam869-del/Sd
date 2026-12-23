import React, { useMemo, useState } from 'react';
import {
  Area,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Gem } from 'lucide-react';
import { MemberState } from '../types/dashboard';
import { SLV_STAKING_PLANS, isSlvStakePlan } from '../data/initialState';
import { getEffectiveVipPerks } from '../utils/vipMilestones';
import { ThemeId, useTheme } from '../theme/ThemeContext';

interface SlvStakingBreakdownChartProps {
  state: MemberState;
  onSelectSlvVault?: () => void;
}

type ChartMode = 'projected' | 'actual';
type HorizonKey = '30D' | '90D' | '180D';

interface TimelinePoint {
  label: string;
  stakedVolume: number;
  flexYield: number;
  reserveYield: number;
  totalYield: number;
}

interface DistributionSlice {
  name: string;
  shortName: string;
  value: number;
  apyPercent: number;
  accrued: number;
  annualYield: number;
  color: string;
}

const SLV_CHART_PALETTE: Record<
  ThemeId,
  {
    volume: string;
    flex: string;
    reserve: string;
    liquid: string;
    grid: string;
    tick: string;
    axis: string;
    emptyRing: string;
  }
> = {
  obsidian: {
    volume: '#F5C451',
    flex: '#10B981',
    reserve: '#38BDF8',
    liquid: '#64748B',
    grid: '#182236',
    tick: '#94A3B8',
    axis: '#1C2538',
    emptyRing: '#1E293B',
  },
  light: {
    volume: '#B45309',
    flex: '#059669',
    reserve: '#0284C7',
    liquid: '#94A3B8',
    grid: '#E2E8F0',
    tick: '#475569',
    axis: '#CBD5E1',
    emptyRing: '#E2E8F0',
  },
  emerald: {
    volume: '#34D399',
    flex: '#10B981',
    reserve: '#38BDF8',
    liquid: '#475569',
    grid: '#122B23',
    tick: '#6EE7B7',
    axis: '#17352C',
    emptyRing: '#122B23',
  },
  royal: {
    volume: '#38BDF8',
    flex: '#34D399',
    reserve: '#A78BFA',
    liquid: '#64748B',
    grid: '#192140',
    tick: '#94A3B8',
    axis: '#1F294D',
    emptyRing: '#192140',
  },
};

const formatSlvCompact = (value: number) => {
  if (value >= 1000) return `${(value / 1000).toFixed(1)}k`;
  if (value >= 10) return value.toFixed(1);
  return value.toFixed(2);
};

interface CustomTooltipProps {
  active?: boolean;
  label?: string;
  slvUsdRate: number;
  payload?: Array<{
    dataKey?: string;
    name?: string;
    value?: number;
    color?: string;
    payload?: TimelinePoint;
  }>;
}

const SlvCustomTooltip: React.FC<CustomTooltipProps> = ({
  active,
  payload,
  label,
  slvUsdRate,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  const totalYield = point ? point.totalYield : 0;

  return (
    <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-lg px-3.5 py-2.5 shadow-xl space-y-1.5 min-w-[205px]">
      <div className="text-[11px] font-semibold text-[var(--sv-text-primary)]">{label}</div>
      {payload.map((entry) => {
        const val = Number(entry.value || 0);
        return (
          <div
            key={String(entry.dataKey || entry.name)}
            className="flex items-center justify-between gap-4 text-xs"
          >
            <span className="flex items-center gap-1.5 text-[var(--sv-text-muted)]">
              <span
                className="w-2 h-2 rounded-xs shrink-0"
                style={{ backgroundColor: entry.color || '#F5C451' }}
              />
              {entry.name}
            </span>
            <span className="font-mono-tabular font-semibold text-[var(--sv-text-primary)]">
              {val.toFixed(4)} SLV
            </span>
          </div>
        );
      })}
      <div className="pt-1 border-t border-[var(--sv-border-subtle)] flex items-center justify-between gap-4 text-[11px]">
        <span className="text-[var(--sv-text-muted)]">Cumulative APY Yield</span>
        <span className="font-mono-tabular font-bold text-emerald-600 dark:text-emerald-400">
          +{totalYield.toFixed(4)} SLV (${(totalYield * slvUsdRate).toFixed(2)})
        </span>
      </div>
    </div>
  );
};

interface DonutTooltipProps {
  active?: boolean;
  slvUsdRate: number;
  payload?: Array<{
    name?: string;
    value?: number;
    payload?: DistributionSlice;
  }>;
}

const SlvDonutTooltip: React.FC<DonutTooltipProps> = ({ active, payload, slvUsdRate }) => {
  if (!active || !payload || payload.length === 0) return null;
  const slice = payload[0]?.payload;
  if (!slice) return null;

  return (
    <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-lg px-3 py-2 shadow-xl space-y-1">
      <div className="text-xs font-semibold text-[var(--sv-text-primary)]">{slice.name}</div>
      <div className="text-[11px] font-mono-tabular text-[var(--sv-text-secondary)]">
        {slice.value.toFixed(4)} SLV (${(slice.value * slvUsdRate).toFixed(2)})
      </div>
      <div className="text-[11px] font-mono-tabular text-emerald-600 dark:text-emerald-400">
        {slice.apyPercent > 0 ? `${slice.apyPercent.toFixed(1)}% APY` : 'Unstaked liquid balance'}
      </div>
    </div>
  );
};

export const SlvStakingBreakdownChart: React.FC<SlvStakingBreakdownChartProps> = ({
  state,
  onSelectSlvVault,
}) => {
  const { theme } = useTheme();
  const palette = SLV_CHART_PALETTE[theme];
  const vipPerks = getEffectiveVipPerks(state.totalStaked);

  const activeSlvStakes = useMemo(
    () =>
      state.activeStakes.filter(
        (s) => s.status !== 'Completed' && isSlvStakePlan(s.planName)
      ),
    [state.activeStakes]
  );

  const [chartMode, setChartMode] = useState<ChartMode>('projected');
  const [horizon, setHorizon] = useState<HorizonKey>('90D');

  const metrics = useMemo(() => {
    const flexPlan = SLV_STAKING_PLANS[0];
    const reservePlan = SLV_STAKING_PLANS[1];

    const flexStakes = activeSlvStakes.filter((s) => s.planName.includes('Flex'));
    const reserveStakes = activeSlvStakes.filter((s) => !s.planName.includes('Flex'));

    const flexStaked = flexStakes.reduce((sum, s) => sum + s.principal, 0);
    const reserveStaked = reserveStakes.reduce((sum, s) => sum + s.principal, 0);
    const totalStakedSlv = flexStaked + reserveStaked;

    const flexAccrued = state.activeStakes
      .filter((s) => isSlvStakePlan(s.planName) && s.planName.includes('Flex'))
      .reduce((sum, s) => sum + s.accruedProfit, 0);
    const reserveAccrued = state.activeStakes
      .filter((s) => isSlvStakePlan(s.planName) && !s.planName.includes('Flex'))
      .reduce((sum, s) => sum + s.accruedProfit, 0);
    const totalAccruedSlv = flexAccrued + reserveAccrued;

    const flexDailyPct =
      flexStakes.length > 0
        ? flexStakes.reduce((sum, s) => sum + s.principal * s.dailyRate, 0) /
          Math.max(flexStaked, 0.0001)
        : Number((flexPlan.dailyYieldPercent + vipPerks.dailyYieldBoostPercent).toFixed(2));

    const reserveDailyPct =
      reserveStakes.length > 0
        ? reserveStakes.reduce((sum, s) => sum + s.principal * s.dailyRate, 0) /
          Math.max(reserveStaked, 0.0001)
        : Number((reservePlan.dailyYieldPercent + vipPerks.dailyYieldBoostPercent).toFixed(2));

    const weightedDailyPct =
      totalStakedSlv > 0
        ? (flexStaked * flexDailyPct + reserveStaked * reserveDailyPct) / totalStakedSlv
        : (flexDailyPct + reserveDailyPct) / 2;

    return {
      flexStaked,
      reserveStaked,
      totalStakedSlv,
      flexAccrued,
      reserveAccrued,
      totalAccruedSlv,
      flexDailyPct,
      reserveDailyPct,
      flexApy: Number((flexDailyPct * 365).toFixed(1)),
      reserveApy: Number((reserveDailyPct * 365).toFixed(1)),
      weightedApy: Number((weightedDailyPct * 365).toFixed(1)),
    };
  }, [activeSlvStakes, state.activeStakes, vipPerks.dailyYieldBoostPercent]);

  const isPreviewProjection = metrics.totalStakedSlv <= 0;
  const previewTotalSlv = useMemo(
    () =>
      metrics.totalStakedSlv > 0
        ? metrics.totalStakedSlv
        : Number(Math.max(state.slvBalance, 10).toFixed(4)),
    [metrics.totalStakedSlv, state.slvBalance]
  );

  const timelineData = useMemo<TimelinePoint[]>(() => {
    if (chartMode === 'actual') {
      const relevantTxs = [...state.transactions]
        .reverse()
        .filter((tx) => tx.currency === 'SLV');

      if (relevantTxs.length === 0) {
        return [
          {
            label: 'Start',
            stakedVolume: 0,
            flexYield: 0,
            reserveYield: 0,
            totalYield: 0,
          },
          {
            label: 'Now',
            stakedVolume: Number(metrics.totalStakedSlv.toFixed(4)),
            flexYield: Number(metrics.flexAccrued.toFixed(4)),
            reserveYield: Number(metrics.reserveAccrued.toFixed(4)),
            totalYield: Number(metrics.totalAccruedSlv.toFixed(4)),
          },
        ];
      }

      let runningStaked = 0;
      let runningFlexYield = 0;
      let runningReserveYield = 0;
      const points: TimelinePoint[] = [
        {
          label: 'Start',
          stakedVolume: 0,
          flexYield: 0,
          reserveYield: 0,
          totalYield: 0,
        },
      ];

      relevantTxs.forEach((tx, idx) => {
        const desc = tx.description || '';
        if (tx.type === 'Staking') {
          runningStaked += tx.amount;
        } else if (tx.type === 'Transfer' && desc.startsWith('Closed')) {
          runningStaked = Math.max(0, runningStaked - tx.amount);
        } else if (tx.type === 'SLV Credit') {
          if (desc.includes('Reserve')) {
            runningReserveYield += tx.amount;
          } else if (desc.includes('SLV') || desc.includes('APY')) {
            // Split bulk SLV APY proportionally if mixed vaults exist
            if (metrics.totalStakedSlv > 0 && metrics.reserveStaked > 0) {
              const reserveShare = metrics.reserveStaked / metrics.totalStakedSlv;
              runningReserveYield += tx.amount * reserveShare;
              runningFlexYield += tx.amount * (1 - reserveShare);
            } else {
              runningFlexYield += tx.amount;
            }
          }
        }

        const totalY = runningFlexYield + runningReserveYield;
        points.push({
          label: idx === relevantTxs.length - 1 ? 'Now' : tx.date,
          stakedVolume: Number(runningStaked.toFixed(4)),
          flexYield: Number(runningFlexYield.toFixed(4)),
          reserveYield: Number(runningReserveYield.toFixed(4)),
          totalYield: Number(totalY.toFixed(4)),
        });
      });

      const last = points[points.length - 1];
      last.stakedVolume = Number(metrics.totalStakedSlv.toFixed(4));
      last.flexYield = Number(metrics.flexAccrued.toFixed(4));
      last.reserveYield = Number(metrics.reserveAccrued.toFixed(4));
      last.totalYield = Number(metrics.totalAccruedSlv.toFixed(4));
      return points;
    }

    // Projection Curve over 30D / 90D / 180D
    const totalDays = horizon === '30D' ? 30 : horizon === '90D' ? 90 : 180;
    const stepDays = horizon === '30D' ? 3 : horizon === '90D' ? 9 : 18;
    const today = new Date();

    const flexPrincipal =
      metrics.totalStakedSlv > 0 ? metrics.flexStaked : previewTotalSlv * 0.5;
    const reservePrincipal =
      metrics.totalStakedSlv > 0 ? metrics.reserveStaked : previewTotalSlv * 0.5;
    const activeVol = Number((flexPrincipal + reservePrincipal).toFixed(4));

    const flexRate = metrics.flexDailyPct / 100;
    const reserveRate = metrics.reserveDailyPct / 100;

    const points: TimelinePoint[] = [];
    for (let day = 0; day <= totalDays; day += stepDays) {
      const d = new Date(today);
      d.setDate(today.getDate() + day);
      const label =
        day === 0
          ? 'Today'
          : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const flexEarned =
        metrics.flexAccrued + flexPrincipal * (Math.pow(1 + flexRate, day) - 1);
      const reserveEarned =
        metrics.reserveAccrued + reservePrincipal * (Math.pow(1 + reserveRate, day) - 1);
      points.push({
        label,
        stakedVolume: activeVol,
        flexYield: Number(flexEarned.toFixed(4)),
        reserveYield: Number(reserveEarned.toFixed(4)),
        totalYield: Number((flexEarned + reserveEarned).toFixed(4)),
      });
    }
    return points;
  }, [chartMode, horizon, metrics, previewTotalSlv, state.transactions]);

  const distributionSlices = useMemo<DistributionSlice[]>(() => {
    const flexAnnual = metrics.flexStaked * (metrics.flexApy / 100);
    const reserveAnnual = metrics.reserveStaked * (metrics.reserveApy / 100);
    return [
      {
        name: 'SLV Vault I · Flex',
        shortName: 'Flex Vault',
        value: Number(metrics.flexStaked.toFixed(4)),
        apyPercent: metrics.flexApy,
        accrued: Number(metrics.flexAccrued.toFixed(4)),
        annualYield: Number(flexAnnual.toFixed(4)),
        color: palette.flex,
      },
      {
        name: 'SLV Vault II · Reserve',
        shortName: 'Reserve Vault',
        value: Number(metrics.reserveStaked.toFixed(4)),
        apyPercent: metrics.reserveApy,
        accrued: Number(metrics.reserveAccrued.toFixed(4)),
        annualYield: Number(reserveAnnual.toFixed(4)),
        color: palette.reserve,
      },
      {
        name: 'Liquid SLV Balance',
        shortName: 'Liquid Wallet',
        value: Number(state.slvBalance.toFixed(4)),
        apyPercent: 0,
        accrued: 0,
        annualYield: 0,
        color: palette.liquid,
      },
    ];
  }, [metrics, palette.flex, palette.liquid, palette.reserve, state.slvBalance]);

  const nonZeroSlices = useMemo(
    () => distributionSlices.filter((s) => s.value > 0),
    [distributionSlices]
  );

  const totalSlvHoldings = metrics.totalStakedSlv + state.slvBalance;
  const projectedFinalYield = timelineData[timelineData.length - 1]?.totalYield ?? 0;

  return (
    <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-5">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Gem className="w-4 h-4 text-[var(--sv-accent-text)]" />
            <h3 className="text-sm font-semibold text-[var(--sv-text-primary)]">
              SLV Staking Volume &amp; APY Yield Distribution
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--sv-text-muted)]">
            <span>
              Active Staked:{' '}
              <strong className="font-mono-tabular text-[var(--sv-text-primary)]">
                {metrics.totalStakedSlv.toFixed(4)} SLV
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Accrued APY:{' '}
              <strong className="font-mono-tabular text-emerald-600 dark:text-emerald-400">
                +{metrics.totalAccruedSlv.toFixed(4)} SLV
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Weighted Rate:{' '}
              <strong className="font-mono-tabular text-[var(--sv-accent-text)]">
                {metrics.weightedApy.toFixed(1)}% APY
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Est. Value:{' '}
              <strong className="font-mono-tabular text-[var(--sv-text-secondary)]">
                ${(totalSlvHoldings * vipPerks.effectiveSlvRateUsd).toFixed(2)}
              </strong>
            </span>
          </div>
        </div>

        {/* Interactive Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)]">
            <button
              type="button"
              onClick={() => setChartMode('projected')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                chartMode === 'projected'
                  ? 'bg-[var(--sv-surface-elevated)] text-[var(--sv-accent-text)] font-semibold'
                  : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
              }`}
            >
              APY Projection
            </button>
            <button
              type="button"
              onClick={() => setChartMode('actual')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                chartMode === 'actual'
                  ? 'bg-[var(--sv-surface-elevated)] text-[var(--sv-accent-text)] font-semibold'
                  : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
              }`}
            >
              Actual Ledger
            </button>
          </div>

          {chartMode === 'projected' && (
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)]">
              {(['30D', '90D', '180D'] as HorizonKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setHorizon(key)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-mono-tabular font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    horizon === key
                      ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)] font-bold'
                      : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
                  }`}
                >
                  {key}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Main Split Grid: Time-Series Chart + Tier Yield Distribution */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 pt-1">
        {/* Left 8 Columns: Composed Area + Stacked APY Bars */}
        <div className="xl:col-span-8 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-4 text-[var(--sv-text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: palette.volume }}
                />
                <span>Staked SLV Volume</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: palette.flex }}
                />
                <span>Flex Yield ({metrics.flexApy.toFixed(1)}% APY)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: palette.reserve }}
                />
                <span>Reserve Yield ({metrics.reserveApy.toFixed(1)}% APY)</span>
              </span>
            </div>
            <span className="text-[11px] font-mono-tabular text-emerald-600 dark:text-emerald-400 font-semibold">
              {chartMode === 'projected'
                ? `${horizon} Yield: +${projectedFinalYield.toFixed(4)} SLV`
                : `Realized Yield: +${metrics.totalAccruedSlv.toFixed(4)} SLV`}
            </span>
          </div>

          <div className="h-[250px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={timelineData}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="slvVolumeAreaFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={palette.volume} stopOpacity={0.26} />
                    <stop offset="95%" stopColor={palette.volume} stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: palette.tick, fontSize: 11 }}
                  axisLine={{ stroke: palette.axis }}
                  tickLine={false}
                  minTickGap={22}
                />
                <YAxis
                  yAxisId="volume"
                  tickFormatter={formatSlvCompact}
                  tick={{ fill: palette.tick, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                  domain={[0, (max: number) => (max <= 0 ? 10 : Number((max * 1.15).toFixed(2)))]}
                />
                <YAxis
                  yAxisId="yield"
                  orientation="right"
                  tickFormatter={formatSlvCompact}
                  tick={{ fill: palette.tick, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={48}
                  domain={[0, (max: number) => (max <= 0 ? 2 : Number((max * 1.2).toFixed(2)))]}
                />
                <Tooltip
                  content={<SlvCustomTooltip slvUsdRate={vipPerks.effectiveSlvRateUsd} />}
                />
                <Area
                  yAxisId="volume"
                  type="monotone"
                  dataKey="stakedVolume"
                  name="Staked SLV Volume"
                  stroke={palette.volume}
                  strokeWidth={2}
                  fill="url(#slvVolumeAreaFill)"
                  fillOpacity={1}
                />
                <Bar
                  yAxisId="yield"
                  dataKey="flexYield"
                  name="Flex Vault Yield"
                  stackId="apy"
                  fill={palette.flex}
                  radius={[0, 0, 2, 2]}
                  barSize={14}
                />
                <Bar
                  yAxisId="yield"
                  dataKey="reserveYield"
                  name="Reserve Vault Yield"
                  stackId="apy"
                  fill={palette.reserve}
                  radius={[3, 3, 0, 0]}
                  barSize={14}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          {chartMode === 'projected' && isPreviewProjection && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[var(--sv-text-muted)]">
              <span>
                Previewing {horizon} compounding yield on {previewTotalSlv.toFixed(4)} SLV split across Flex &amp; Reserve vaults.
              </span>
              {onSelectSlvVault && (
                <button
                  type="button"
                  onClick={onSelectSlvVault}
                  className="font-semibold text-[var(--sv-accent-text)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open SLV Staking Form &rarr;
                </button>
              )}
            </div>
          )}
        </div>

        {/* Right 4 Columns: Vault Tier Allocation & APY Yield Distribution */}
        <div className="xl:col-span-4 xl:border-l xl:border-[var(--sv-border-subtle)] xl:pl-6 flex flex-col justify-between space-y-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-[var(--sv-text-primary)]">
              Vault Pool &amp; Liquid SLV Share
            </div>
            <p className="text-[11px] text-[var(--sv-text-muted)]">
              Distribution across active Flex, Reserve, and unstaked SLV balances.
            </p>
          </div>

          <div className="h-[168px] w-full relative flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={
                    nonZeroSlices.length > 0
                      ? nonZeroSlices
                      : [
                          {
                            name: 'No SLV Holdings',
                            shortName: 'Empty',
                            value: 1,
                            apyPercent: 0,
                            accrued: 0,
                            annualYield: 0,
                            color: palette.emptyRing,
                          },
                        ]
                  }
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={48}
                  outerRadius={72}
                  paddingAngle={nonZeroSlices.length > 1 ? 3 : 0}
                  stroke="none"
                >
                  {(nonZeroSlices.length > 0
                    ? nonZeroSlices
                    : [{ color: palette.emptyRing }]
                  ).map((entry, idx) => (
                    <Cell key={`slv-slice-${idx}`} fill={entry.color} />
                  ))}
                </Pie>
                {nonZeroSlices.length > 0 && (
                  <Tooltip
                    content={<SlvDonutTooltip slvUsdRate={vipPerks.effectiveSlvRateUsd} />}
                  />
                )}
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-[10px] uppercase tracking-wider text-[var(--sv-text-muted)]">
                Total SLV
              </span>
              <span className="text-sm font-bold font-mono-tabular text-[var(--sv-text-primary)]">
                {totalSlvHoldings.toFixed(2)}
              </span>
            </div>
          </div>

          <div className="divide-y divide-[var(--sv-border-subtle)] text-xs">
            {distributionSlices.map((slice) => {
              const sharePct =
                totalSlvHoldings > 0 ? (slice.value / totalSlvHoldings) * 100 : 0;
              return (
                <div
                  key={slice.shortName}
                  className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-medium text-[var(--sv-text-primary)]">
                      <span
                        className="w-2 h-2 rounded-xs shrink-0"
                        style={{ backgroundColor: slice.color }}
                      />
                      <span className="truncate">{slice.shortName}</span>
                    </div>
                    <div className="text-[10px] font-mono-tabular text-[var(--sv-text-muted)] pl-3.5">
                      {slice.apyPercent > 0
                        ? `${slice.apyPercent.toFixed(1)}% APY · +${slice.annualYield.toFixed(3)}/yr`
                        : 'Ready to stake or swap'}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono-tabular font-semibold text-[var(--sv-text-primary)]">
                      {slice.value.toFixed(4)} SLV
                    </div>
                    <div className="text-[10px] font-mono-tabular text-[var(--sv-text-muted)]">
                      {sharePct.toFixed(1)}% share
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
