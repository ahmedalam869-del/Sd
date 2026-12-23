import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TrendingUp } from 'lucide-react';
import { MemberState } from '../types/dashboard';
import { ThemeId, useTheme } from '../theme/ThemeContext';
import { useNumberTween } from '../hooks/useNumberTween';

interface PortfolioGrowthChartProps {
  state: MemberState;
}

type TimeframeKey = '7D' | '30D' | '90D';
type DataMode = 'actual' | 'projected';
type ChartKind = 'area' | 'line';

interface GrowthPoint {
  date: string;
  portfolio: number;
  staked: number;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    dataKey?: string;
    name?: string;
    value?: number;
    color?: string;
  }>;
  label?: string;
}

const CHART_PALETTE: Record<
  ThemeId,
  {
    primary: string;
    secondary: string;
    grid: string;
    tick: string;
    axis: string;
    dotStroke: string;
  }
> = {
  obsidian: {
    primary: '#F5C451',
    secondary: '#38BDF8',
    grid: '#182236',
    tick: '#64748B',
    axis: '#1C2538',
    dotStroke: '#080B14',
  },
  light: {
    primary: '#B45309',
    secondary: '#0284C7',
    grid: '#E2E8F0',
    tick: '#475569',
    axis: '#CBD5E1',
    dotStroke: '#FFFFFF',
  },
  emerald: {
    primary: '#10B981',
    secondary: '#38BDF8',
    grid: '#122B23',
    tick: '#6EE7B7',
    axis: '#17352C',
    dotStroke: '#050F0C',
  },
  royal: {
    primary: '#38BDF8',
    secondary: '#A78BFA',
    grid: '#192140',
    tick: '#94A3B8',
    axis: '#1F294D',
    dotStroke: '#070914',
  },
};

const formatUsdCompact = (value: number) => {
  if (value >= 1000000) return `$${(value / 1000000).toFixed(1)}M`;
  if (value >= 1000) return `$${(value / 1000).toFixed(1)}k`;
  return `$${value.toFixed(0)}`;
};

const formatUsdExact = (value: number) =>
  `$${value.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const CustomChartTooltip: React.FC<CustomTooltipProps> = ({ active, payload, label }) => {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-lg px-3.5 py-2.5 shadow-2xl space-y-1.5">
      <div className="text-[11px] font-medium text-[var(--sv-text-muted)]">{label}</div>
      {payload.map((entry) => (
        <div
          key={String(entry.dataKey || entry.name)}
          className="flex items-center justify-between gap-4 text-xs"
        >
          <span className="flex items-center gap-1.5 text-[var(--sv-text-secondary)]">
            <span
              className="w-2 h-2 rounded-xs shrink-0"
              style={{ backgroundColor: entry.color || '#F5C451' }}
            />
            {entry.name}
          </span>
          <span className="font-mono-tabular font-semibold text-[var(--sv-text-primary)]">
            {formatUsdExact(Number(entry.value || 0))}
          </span>
        </div>
      ))}
    </div>
  );
};

export const PortfolioGrowthChart: React.FC<PortfolioGrowthChartProps> = ({ state }) => {
  const { theme } = useTheme();
  const palette = CHART_PALETTE[theme];
  const [timeframe, setTimeframe] = useState<TimeframeKey>('30D');
  const [dataMode, setDataMode] = useState<DataMode>('actual');
  const [chartKind, setChartKind] = useState<ChartKind>('area');

  const currentPortfolio =
    state.incomeWallet + state.activationWallet + state.totalStaked;

  const chartData = useMemo<GrowthPoint[]>(() => {
    const days = timeframe === '7D' ? 7 : timeframe === '30D' ? 30 : 90;
    const step = days === 7 ? 1 : days === 30 ? 3 : 9;
    const today = new Date();

    if (dataMode === 'projected') {
      const basePrincipal = state.totalStaked > 0 ? state.totalStaked : 1000;
      const baseWallet = state.incomeWallet + state.activationWallet;
      const dailyRate = 0.0085; // 0.85% Solis Growth Vault benchmark
      const points: GrowthPoint[] = [];

      for (let dayOffset = 0; dayOffset <= days; dayOffset += step) {
        const d = new Date(today);
        d.setDate(today.getDate() + dayOffset);
        const compoundedStaked = basePrincipal * Math.pow(1 + dailyRate, dayOffset);
        const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        points.push({
          date: dayOffset === 0 ? 'Today' : label,
          portfolio: Number((baseWallet + compoundedStaked).toFixed(2)),
          staked: Number(compoundedStaked.toFixed(2)),
        });
      }
      return points;
    }

    // Actual ledger mode: reconstruct cumulative timeline from transactions + current snapshot
    const chronological = [...state.transactions].reverse();
    const bucketCount = Math.floor(days / step) + 1;
    const points: GrowthPoint[] = [];

    if (chronological.length === 0) {
      for (let i = bucketCount - 1; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(today.getDate() - i * step);
        const label =
          i === 0
            ? 'Today'
            : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        points.push({
          date: label,
          portfolio: Number(currentPortfolio.toFixed(2)),
          staked: Number(state.totalStaked.toFixed(2)),
        });
      }
      return points;
    }

    // Build chronological cumulative milestones and finish at exact current balances
    let runningPortfolio = 0;
    let runningStaked = 0;
    const eventPoints: GrowthPoint[] = [
      {
        date: 'Start',
        portfolio: 0,
        staked: 0,
      },
    ];

    chronological.forEach((tx, idx) => {
      if (tx.currency === 'USD') {
        if (tx.type === 'Deposit' || tx.type === 'Payout') {
          runningPortfolio += tx.amount;
        } else if (tx.type === 'Withdrawal' || tx.type === 'Activation') {
          runningPortfolio = Math.max(0, runningPortfolio - tx.amount);
        } else if (tx.type === 'Staking') {
          runningStaked += tx.amount;
        }
      }
      eventPoints.push({
        date: idx === chronological.length - 1 ? 'Now' : tx.date,
        portfolio: Number(runningPortfolio.toFixed(2)),
        staked: Number(runningStaked.toFixed(2)),
      });
    });

    // Ensure final point matches live state precisely
    const last = eventPoints[eventPoints.length - 1];
    last.portfolio = Number(currentPortfolio.toFixed(2));
    last.staked = Number(state.totalStaked.toFixed(2));

    return eventPoints;
  }, [
    timeframe,
    dataMode,
    state.transactions,
    state.totalStaked,
    state.incomeWallet,
    state.activationWallet,
    currentPortfolio,
  ]);

  const firstPoint = chartData[0]?.portfolio ?? 0;
  const latestPoint = chartData[chartData.length - 1]?.portfolio ?? 0;
  const latestStaked = chartData[chartData.length - 1]?.staked ?? 0;
  const deltaUsd = latestPoint - firstPoint;

  const tweenedDelta = useNumberTween(deltaUsd, { durationMs: 600 });
  const tweenedPortfolio = useNumberTween(latestPoint, { durationMs: 600 });
  const tweenedStaked = useNumberTween(latestStaked, { durationMs: 600 });

  return (
    <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-4">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[var(--sv-accent-text)]" />
            <h2 className="text-sm font-semibold text-[var(--sv-text-primary)]">
              Portfolio &amp; Staking Growth
            </h2>
            <span className="text-xs font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
              {tweenedDelta.value >= 0 ? '+' : ''}
              {formatUsdExact(tweenedDelta.value)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--sv-text-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-xs"
                style={{ backgroundColor: palette.primary }}
              />
              <span>Total Portfolio</span>
              <span className="font-mono-tabular text-[var(--sv-text-primary)] font-semibold">
                {formatUsdExact(tweenedPortfolio.value)}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-xs"
                style={{ backgroundColor: palette.secondary }}
              />
              <span>Staked Balance</span>
              <span className="font-mono-tabular text-[var(--sv-text-secondary)] font-semibold">
                {formatUsdExact(tweenedStaked.value)}
              </span>
            </span>
          </div>
        </div>

        {/* Interactive Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Actual vs Projected */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)]">
            <button
              type="button"
              onClick={() => setDataMode('actual')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                dataMode === 'actual'
                  ? 'bg-[var(--sv-surface-elevated)] text-[var(--sv-accent-text)] font-semibold'
                  : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
              }`}
            >
              Actual
            </button>
            <button
              type="button"
              onClick={() => setDataMode('projected')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                dataMode === 'projected'
                  ? 'bg-[var(--sv-surface-elevated)] text-[var(--sv-accent-text)] font-semibold'
                  : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
              }`}
            >
              Projected
            </button>
          </div>

          {/* Area vs Line */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)]">
            <button
              type="button"
              onClick={() => setChartKind('area')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                chartKind === 'area'
                  ? 'bg-[var(--sv-surface-elevated)] text-[var(--sv-text-primary)] font-semibold'
                  : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
              }`}
            >
              Area
            </button>
            <button
              type="button"
              onClick={() => setChartKind('line')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                chartKind === 'line'
                  ? 'bg-[var(--sv-surface-elevated)] text-[var(--sv-text-primary)] font-semibold'
                  : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
              }`}
            >
              Line
            </button>
          </div>

          {/* Timeframe Tabs */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)]">
            {(['7D', '30D', '90D'] as TimeframeKey[]).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-mono-tabular font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  timeframe === tf
                    ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)] font-bold'
                    : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Chart Canvas */}
      <div className="h-[250px] w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          {chartKind === 'area' ? (
            <AreaChart data={chartData} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="solisPortfolioFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={palette.primary} stopOpacity={0.28} />
                  <stop offset="95%" stopColor={palette.primary} stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="solisStakedFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={palette.secondary} stopOpacity={0.22} />
                  <stop offset="95%" stopColor={palette.secondary} stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} vertical={false} />
              <XAxis
                dataKey="date"
                tick={{ fill: palette.tick, fontSize: 11 }}
                axisLine={{ stroke: palette.axis }}
                tickLine={false}
                minTickGap={24}
              />
              <YAxis
                tickFormatter={formatUsdCompact}
                tick={{ fill: palette.tick, fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={52}
                domain={[0, (dataMax: number) => (dataMax === 0 ? 100 : Math.ceil(dataMax * 1.12))]}
              />
              <Tooltip content={<CustomChartTooltip />} />
              <Area
                type="monotone"
                dataKey="portfolio"
                name="Total Portfolio"
                stroke={palette.primary}
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#solisPortfolioFill)"
                activeDot={{ r: 4, fill: palette.primary, stroke: palette.dotStroke, strokeWidth: 2 }}
              />
              <Area
                type="monotone"
                dataKey="staked"
                name="Staked Balance"
                stroke={palette.secondary}
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#solisStakedFill)"
                activeDot={{
                  r: 4,
                  fill: palette.secondary,
                  stroke: palette.dotStroke,
                  strokeWidth: 2,
                }}
              />
            </AreaChart>
          ) : (
            <LineChart data={chartData} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} vertical={false} />
              <XAxis
                dataKey="date"
                tick={{ fill: palette.tick, fontSize: 11 }}
                axisLine={{ stroke: palette.axis }}
                tickLine={false}
                minTickGap={24}
              />
              <YAxis
                tickFormatter={formatUsdCompact}
                tick={{ fill: palette.tick, fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                width={52}
                domain={[0, (dataMax: number) => (dataMax === 0 ? 100 : Math.ceil(dataMax * 1.12))]}
              />
              <Tooltip content={<CustomChartTooltip />} />
              <Line
                type="monotone"
                dataKey="portfolio"
                name="Total Portfolio"
                stroke={palette.primary}
                strokeWidth={2.2}
                dot={{ r: 3, fill: palette.primary, strokeWidth: 0 }}
                activeDot={{ r: 5, fill: palette.primary, stroke: palette.dotStroke, strokeWidth: 2 }}
              />
              <Line
                type="monotone"
                dataKey="staked"
                name="Staked Balance"
                stroke={palette.secondary}
                strokeWidth={2.2}
                dot={{ r: 3, fill: palette.secondary, strokeWidth: 0 }}
                activeDot={{
                  r: 5,
                  fill: palette.secondary,
                  stroke: palette.dotStroke,
                  strokeWidth: 2,
                }}
              />
            </LineChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
};
