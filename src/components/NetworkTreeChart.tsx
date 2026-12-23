import React, { useMemo, useState } from 'react';
import * as d3 from 'd3';
import {
  GitBranch,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Search,
  UserPlus,
  Layers,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { AccountStatus, MemberState, ReferralMember } from '../types/dashboard';
import { LEVEL_COMMISSION_TIERS } from '../data/initialState';
import { ThemeId, useTheme } from '../theme/ThemeContext';
import { getVipMilestone } from '../utils/vipMilestones';
import { VipMilestoneBadge } from './VipMilestoneBadge';

export interface TreeMemberNode {
  id: string;
  memberId: string;
  name: string;
  level: number;
  status: AccountStatus;
  totalStaked: number;
  joinedAt?: string;
  children?: TreeMemberNode[];
}

interface NetworkTreeChartProps {
  state: MemberState;
  onAddDownline?: (level: number, parentMemberId?: string, stakeVolume?: number) => void;
}

const NODE_WIDTH = 204;
const NODE_HEIGHT = 74;

const LEVEL_COLORS_DARK: Record<number, string> = {
  0: '#F5C451',
  1: '#38BDF8',
  2: '#34D399',
  3: '#A78BFA',
  4: '#FB923C',
  5: '#F472B6',
};

const LEVEL_COLORS_LIGHT: Record<number, string> = {
  0: '#854D0E',
  1: '#0369A1',
  2: '#047857',
  3: '#6D28D9',
  4: '#C2410C',
  5: '#BE185D',
};

const TREE_SVG_THEME: Record<
  ThemeId,
  {
    dot: string;
    link: string;
    accent: string;
    search: string;
    nodeBg: string;
    nodeSelectedBg: string;
    nodeBorder: string;
    idText: string;
    nameText: string;
    mutedText: string;
    collapseBg: string;
    collapseBorder: string;
    collapseText: string;
    activeDot: string;
    inactiveDot: string;
  }
> = {
  obsidian: {
    dot: '#172033',
    link: '#26334D',
    accent: '#F5C451',
    search: '#38BDF8',
    nodeBg: '#0E1422',
    nodeSelectedBg: '#141D31',
    nodeBorder: '#1E2A42',
    idText: '#F8FAFC',
    nameText: '#CBD5E1',
    mutedText: '#94A3B8',
    collapseBg: '#111A2D',
    collapseBorder: '#2C3B59',
    collapseText: '#CBD5E1',
    activeDot: '#34D399',
    inactiveDot: '#F87171',
  },
  light: {
    dot: '#CBD5E1',
    link: '#94A3B8',
    accent: '#B45309',
    search: '#0284C7',
    nodeBg: '#FFFFFF',
    nodeSelectedBg: '#FEFCE8',
    nodeBorder: '#CBD5E1',
    idText: '#0F172A',
    nameText: '#1E293B',
    mutedText: '#475569',
    collapseBg: '#F1F5F9',
    collapseBorder: '#94A3B8',
    collapseText: '#0F172A',
    activeDot: '#059669',
    inactiveDot: '#DC2626',
  },
  emerald: {
    dot: '#122B23',
    link: '#1F4D3F',
    accent: '#10B981',
    search: '#38BDF8',
    nodeBg: '#0A1C17',
    nodeSelectedBg: '#102821',
    nodeBorder: '#17352C',
    idText: '#F0FDF4',
    nameText: '#D1FAE5',
    mutedText: '#6EE7B7',
    collapseBg: '#0E251F',
    collapseBorder: '#245244',
    collapseText: '#D1FAE5',
    activeDot: '#34D399',
    inactiveDot: '#F87171',
  },
  royal: {
    dot: '#192140',
    link: '#293666',
    accent: '#38BDF8',
    search: '#A78BFA',
    nodeBg: '#0F1429',
    nodeSelectedBg: '#161D3A',
    nodeBorder: '#1F294D',
    idText: '#F8FAFC',
    nameText: '#CBD5E1',
    mutedText: '#94A3B8',
    collapseBg: '#131A34',
    collapseBorder: '#32437D',
    collapseText: '#CBD5E1',
    activeDot: '#34D399',
    inactiveDot: '#F87171',
  },
};

const SAMPLE_TREE_CHILDREN: TreeMemberNode[] = [
  {
    id: 'bp-1',
    memberId: 'SV4821',
    name: 'Zayd Al-Mansoor',
    level: 1,
    status: 'Active',
    totalStaked: 5500,
    children: [
      {
        id: 'bp-1-1',
        memberId: 'SV7104',
        name: 'Elena Rostova',
        level: 2,
        status: 'Active',
        totalStaked: 2500,
        children: [
          {
            id: 'bp-1-1-1',
            memberId: 'SV9032',
            name: 'Marcus Vance',
            level: 3,
            status: 'Active',
            totalStaked: 1200,
            children: [
              {
                id: 'bp-1-1-1-1',
                memberId: 'SV1190',
                name: 'Amina Patel',
                level: 4,
                status: 'Active',
                totalStaked: 800,
                children: [
                  {
                    id: 'bp-1-1-1-1-1',
                    memberId: 'SV6642',
                    name: 'Liam OConnor',
                    level: 5,
                    status: 'Active',
                    totalStaked: 500,
                  },
                ],
              },
            ],
          },
          {
            id: 'bp-1-1-2',
            memberId: 'SV5309',
            name: 'Hana Kim',
            level: 3,
            status: 'Inactive',
            totalStaked: 0,
          },
        ],
      },
      {
        id: 'bp-1-2',
        memberId: 'SV2284',
        name: 'Omar Farooq',
        level: 2,
        status: 'Active',
        totalStaked: 3000,
      },
    ],
  },
  {
    id: 'bp-2',
    memberId: 'SV3915',
    name: 'Tariq Hassan',
    level: 1,
    status: 'Active',
    totalStaked: 15500,
    children: [
      {
        id: 'bp-2-1',
        memberId: 'SV8412',
        name: 'Sofia Silva',
        level: 2,
        status: 'Active',
        totalStaked: 1800,
        children: [
          {
            id: 'bp-2-1-1',
            memberId: 'SV3301',
            name: 'Kenji Sato',
            level: 3,
            status: 'Active',
            totalStaked: 1500,
            children: [
              {
                id: 'bp-2-1-1-1',
                memberId: 'SV7754',
                name: 'Clara Becker',
                level: 4,
                status: 'Active',
                totalStaked: 950,
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'bp-3',
    memberId: 'SV6047',
    name: 'Nadia Chen',
    level: 1,
    status: 'Active',
    totalStaked: 2800,
  },
];

function buildLiveHierarchy(state: MemberState): TreeMemberNode {
  const root: TreeMemberNode = {
    id: 'root',
    memberId: state.profile.memberId,
    name: state.profile.fullName,
    level: 0,
    status: state.accountStatus,
    totalStaked: state.totalStaked,
    children: [],
  };

  if (state.referrals.length === 0) return root;

  const nodesByLevel = new Map<number, TreeMemberNode[]>();
  const nodesByMemberId = new Map<string, TreeMemberNode>();
  nodesByLevel.set(0, [root]);
  nodesByMemberId.set(root.memberId, root);

  const sorted = [...state.referrals].sort((a, b) => a.level - b.level);

  sorted.forEach((ref: ReferralMember) => {
    const node: TreeMemberNode = {
      id: ref.id,
      memberId: ref.memberId,
      name: ref.name,
      level: Math.min(5, Math.max(1, ref.level)),
      status: ref.status,
      totalStaked: ref.totalStaked,
      joinedAt: ref.joinedAt,
      children: [],
    };
    nodesByMemberId.set(node.memberId, node);

    const explicitParent = ref.parentMemberId
      ? nodesByMemberId.get(ref.parentMemberId)
      : undefined;

    if (explicitParent) {
      if (!explicitParent.children) explicitParent.children = [];
      explicitParent.children.push(node);
    } else {
      // Fallback: attach to nearest populated ancestor level
      let targetParentLevel = node.level - 1;
      while (targetParentLevel > 0 && !nodesByLevel.get(targetParentLevel)?.length) {
        targetParentLevel -= 1;
      }

      const candidates = nodesByLevel.get(targetParentLevel) || [root];
      const parent = candidates[
        (nodesByLevel.get(node.level)?.length || 0) % candidates.length
      ];
      if (!parent.children) parent.children = [];
      parent.children.push(node);
    }

    const existingAtLevel = nodesByLevel.get(node.level) || [];
    existingAtLevel.push(node);
    nodesByLevel.set(node.level, existingAtLevel);
  });

  return root;
}

function pruneByDepth(node: TreeMemberNode, maxDepth: number): TreeMemberNode {
  if (node.level >= maxDepth || !node.children || node.children.length === 0) {
    return { ...node, children: [] };
  }
  return {
    ...node,
    children: node.children.map((child) => pruneByDepth(child, maxDepth)),
  };
}

function countOriginalChildren(node: TreeMemberNode, targetId: string): number {
  if (node.id === targetId) return node.children?.length || 0;
  for (const child of node.children || []) {
    const found = countOriginalChildren(child, targetId);
    if (found >= 0) return found;
  }
  return -1;
}

function computeSubtreeMetrics(node: TreeMemberNode): { members: number; volume: number } {
  let members = 0;
  let volume = 0;
  const walk = (n: TreeMemberNode, isRoot: boolean) => {
    if (!isRoot) {
      members += 1;
      volume += n.totalStaked;
    }
    (n.children || []).forEach((c) => walk(c, false));
  };
  walk(node, true);
  return { members, volume };
}

function findNodeById(node: TreeMemberNode, id: string): TreeMemberNode | null {
  if (node.id === id) return node;
  for (const child of node.children || []) {
    const match = findNodeById(child, id);
    if (match) return match;
  }
  return null;
}

export const NetworkTreeChart: React.FC<NetworkTreeChartProps> = ({
  state,
  onAddDownline,
}) => {
  const { theme, isDark } = useTheme();
  const svgPalette = TREE_SVG_THEME[theme];
  const levelColors = isDark ? LEVEL_COLORS_DARK : LEVEL_COLORS_LIGHT;

  const [treeMode, setTreeMode] = useState<'live' | 'blueprint'>(
    state.referrals.length > 0 ? 'live' : 'blueprint'
  );
  const [maxDepth, setMaxDepth] = useState<number>(5);
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  const [selectedId, setSelectedId] = useState<string>('root');
  const [searchQuery, setSearchQuery] = useState('');
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState<{ startX: number; startY: number } | null>(null);

  const fullTree = useMemo<TreeMemberNode>(() => {
    if (treeMode === 'live') {
      return buildLiveHierarchy(state);
    }
    return {
      id: 'root',
      memberId: state.profile.memberId,
      name: state.profile.fullName,
      level: 0,
      status: state.accountStatus,
      totalStaked: state.totalStaked,
      children: SAMPLE_TREE_CHILDREN,
    };
  }, [treeMode, state]);

  const depthPrunedTree = useMemo(
    () => pruneByDepth(fullTree, maxDepth),
    [fullTree, maxDepth]
  );

  const { nodes, links, bounds, deepestLevel, totalNodes } = useMemo(() => {
    const rootHierarchy = d3.hierarchy<TreeMemberNode>(depthPrunedTree, (d) =>
      collapsedIds.has(d.id) ? null : d.children && d.children.length > 0 ? d.children : null
    );

    const treeLayout = d3
      .tree<TreeMemberNode>()
      .nodeSize([NODE_WIDTH + 28, NODE_HEIGHT + 54])
      .separation((a, b) => (a.parent === b.parent ? 1.08 : 1.28));

    const layoutRoot = treeLayout(rootHierarchy);
    const descendants = layoutRoot.descendants();
    const layoutLinks = layoutRoot.links();

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let maxLvl = 0;

    descendants.forEach((d) => {
      if (d.x < minX) minX = d.x;
      if (d.x > maxX) maxX = d.x;
      if (d.y < minY) minY = d.y;
      if (d.y > maxY) maxY = d.y;
      if (d.data.level > maxLvl) maxLvl = d.data.level;
    });

    const padX = NODE_WIDTH / 2 + 44;
    const padY = 48;
    const vbX = (Number.isFinite(minX) ? minX : 0) - padX;
    const vbY = (Number.isFinite(minY) ? minY : 0) - padY;
    const vbW = Math.max(680, (maxX - minX || 0) + padX * 2);
    const vbH = Math.max(380, (maxY - minY || 0) + NODE_HEIGHT + padY * 2);

    return {
      nodes: descendants,
      links: layoutLinks,
      bounds: { x: vbX, y: vbY, width: vbW, height: vbH },
      deepestLevel: maxLvl,
      totalNodes: descendants.length,
    };
  }, [depthPrunedTree, collapsedIds]);

  const linkGenerator = useMemo(
    () =>
      d3
        .linkVertical<
          { source: { x: number; y: number }; target: { x: number; y: number } },
          { x: number; y: number }
        >()
        .x((d) => d.x)
        .y((d) => d.y),
    []
  );

  const selectedNode = useMemo(
    () => findNodeById(depthPrunedTree, selectedId) || depthPrunedTree,
    [depthPrunedTree, selectedId]
  );

  const selectedSubtreeStats = useMemo(
    () => computeSubtreeMetrics(selectedNode),
    [selectedNode]
  );

  const ancestorIds = useMemo(() => {
    const set = new Set<string>();
    const current = nodes.find((n) => n.data.id === selectedNode.id);
    let cursor = current;
    while (cursor) {
      set.add(cursor.data.id);
      cursor = cursor.parent || undefined;
    }
    return set;
  }, [nodes, selectedNode.id]);

  const toggleCollapse = (nodeId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setCollapsedIds(new Set());
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const commissionInfo = LEVEL_COMMISSION_TIERS.find((t) => t.level === selectedNode.level);

  return (
    <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl overflow-hidden">
      {/* Header & Controls */}
      <div className="p-5 border-b border-[var(--sv-border-subtle)] flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <GitBranch className="w-4 h-4 text-[var(--sv-accent-text)]" />
            <h2 className="text-sm font-semibold text-[var(--sv-text-primary)]">
              Multi-Level Referral Hierarchy Tree
            </h2>
            <span className="text-[11px] font-mono-tabular text-sky-700 dark:text-sky-300 bg-sky-500/10 border border-sky-500/25 px-2 py-0.5 rounded-md">
              Depth: {deepestLevel} {deepestLevel === 1 ? 'Level' : 'Levels'} · {totalNodes}{' '}
              {totalNodes === 1 ? 'Node' : 'Nodes'}
            </span>
          </div>
          <p className="text-xs text-[var(--sv-text-muted)]">
            Click any member node to inspect subtree volume, collapse branches, or expand downline depth.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Live vs Blueprint Switch */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)]">
            <button
              type="button"
              onClick={() => {
                setTreeMode('live');
                setSelectedId('root');
                setCollapsedIds(new Set());
              }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                treeMode === 'live'
                  ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)] font-bold'
                  : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
              }`}
            >
              My Live Network ({state.referrals.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setTreeMode('blueprint');
                setSelectedId('root');
                setCollapsedIds(new Set());
              }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                treeMode === 'blueprint'
                  ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)] font-bold'
                  : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
              }`}
            >
              5-Level Blueprint
            </button>
          </div>

          {/* Max Depth Tabs */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)]">
            {[1, 2, 3, 4, 5].map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setMaxDepth(lvl)}
                className={`px-2 py-1 rounded-md text-[11px] font-mono-tabular font-medium cursor-pointer ${
                  maxDepth === lvl
                    ? 'bg-[var(--sv-surface-elevated)] text-[var(--sv-accent-text)] font-bold'
                    : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
                }`}
              >
                L{lvl}
              </button>
            ))}
          </div>

          {/* Search */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--sv-text-subtle)] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Find ID or name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-36 bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-[var(--sv-text-primary)] placeholder:text-[var(--sv-text-subtle)] outline-hidden"
            />
          </div>
        </div>
      </div>

      {/* Tree Canvas + Inspector Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12">
        {/* Interactive D3 SVG Canvas (8 cols) */}
        <div className="xl:col-span-8 relative bg-[var(--sv-input)] border-b xl:border-b-0 xl:border-r border-[var(--sv-border-subtle)] min-h-[430px] overflow-hidden select-none">
          {/* Zoom Toolbar */}
          <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5 bg-[var(--sv-surface)]/95 backdrop-blur-xs border border-[var(--sv-border)] rounded-lg p-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
              className="p-1.5 text-[var(--sv-text-secondary)] hover:text-[var(--sv-text-primary)] hover:bg-[var(--sv-surface-elevated)] rounded-md cursor-pointer"
              aria-label="Zoom in"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] font-mono-tabular text-[var(--sv-text-muted)] px-1">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.55, Number((z - 0.15).toFixed(2))))}
              className="p-1.5 text-[var(--sv-text-secondary)] hover:text-[var(--sv-text-primary)] hover:bg-[var(--sv-surface-elevated)] rounded-md cursor-pointer"
              aria-label="Zoom out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={resetView}
              className="p-1.5 text-[var(--sv-text-secondary)] hover:text-[var(--sv-accent-text)] hover:bg-[var(--sv-surface-elevated)] rounded-md cursor-pointer"
              aria-label="Reset tree view"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Level Color Legend */}
          <div className="absolute bottom-3 left-3 z-10 flex flex-wrap items-center gap-3 bg-[var(--sv-surface)]/95 backdrop-blur-xs border border-[var(--sv-border)] rounded-lg px-3 py-1.5 text-[10px] text-[var(--sv-text-secondary)]">
            {[
              { lvl: 0, label: 'You' },
              { lvl: 1, label: 'L1 (8%)' },
              { lvl: 2, label: 'L2 (4%)' },
              { lvl: 3, label: 'L3 (2.5%)' },
              { lvl: 4, label: 'L4 (1.5%)' },
              { lvl: 5, label: 'L5 (1%)' },
            ].map((item) => (
              <span key={item.lvl} className="inline-flex items-center gap-1.5">
                <span
                  className="w-2 h-2 rounded-xs"
                  style={{ backgroundColor: levelColors[item.lvl] }}
                />
                <span>{item.label}</span>
              </span>
            ))}
          </div>

          <svg
            className={`w-full h-[430px] ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
            viewBox={`${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`}
            onPointerDown={(e) => setDragging({ startX: e.clientX - pan.x, startY: e.clientY - pan.y })}
            onPointerMove={(e) => {
              if (!dragging) return;
              setPan({ x: e.clientX - dragging.startX, y: e.clientY - dragging.startY });
            }}
            onPointerUp={() => setDragging(null)}
            onPointerLeave={() => setDragging(null)}
          >
            <defs>
              <pattern
                id="solis-tree-grid"
                width="28"
                height="28"
                patternUnits="userSpaceOnUse"
              >
                <circle cx="1" cy="1" r="1" fill={svgPalette.dot} />
              </pattern>
            </defs>

            <rect
              x={bounds.x - 1000}
              y={bounds.y - 1000}
              width={bounds.width + 2000}
              height={bounds.height + 2000}
              fill="url(#solis-tree-grid)"
            />

            <g
              transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}
              style={{ transformOrigin: 'center top' }}
            >
              {/* Curved Connectors */}
              {links.map((link) => {
                const isHighlighted =
                  ancestorIds.has(link.source.data.id) &&
                  ancestorIds.has(link.target.data.id);
                const dPath = linkGenerator({
                  source: { x: link.source.x, y: link.source.y + NODE_HEIGHT },
                  target: { x: link.target.x, y: link.target.y },
                });
                return (
                  <path
                    key={`${link.source.data.id}-${link.target.data.id}`}
                    d={dPath || ''}
                    fill="none"
                    stroke={isHighlighted ? svgPalette.accent : svgPalette.link}
                    strokeWidth={isHighlighted ? 2.2 : 1.5}
                    strokeOpacity={isHighlighted ? 0.95 : 0.85}
                  />
                );
              })}

              {/* Hierarchical Member Nodes */}
              {nodes.map((node) => {
                const data = node.data;
                const isSelected = data.id === selectedNode.id;
                const isSearchMatch =
                  normalizedQuery.length > 0 &&
                  (data.memberId.toLowerCase().includes(normalizedQuery) ||
                    data.name.toLowerCase().includes(normalizedQuery));
                const levelColor = levelColors[data.level] || '#64748B';
                const totalDirectChildren = countOriginalChildren(depthPrunedTree, data.id);
                const isCollapsed = collapsedIds.has(data.id);
                const vip = getVipMilestone(data.totalStaked);
                const maxNameChars = vip ? 15 : 22;
                const displayName =
                  data.name.length > maxNameChars
                    ? `${data.name.slice(0, maxNameChars - 1)}…`
                    : data.name;

                return (
                  <g
                    key={data.id}
                    transform={`translate(${node.x - NODE_WIDTH / 2}, ${node.y})`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedId(data.id);
                    }}
                    className="cursor-pointer"
                  >
                    {/* Card Surface */}
                    <rect
                      width={NODE_WIDTH}
                      height={NODE_HEIGHT}
                      rx={10}
                      fill={isSelected ? svgPalette.nodeSelectedBg : svgPalette.nodeBg}
                      stroke={
                        isSelected
                          ? svgPalette.accent
                          : isSearchMatch
                          ? svgPalette.search
                          : svgPalette.nodeBorder
                      }
                      strokeWidth={isSelected || isSearchMatch ? 2 : 1.2}
                    />

                    {/* Top Level Bar */}
                    <rect
                      x={10}
                      y={10}
                      width={data.level === 0 ? 34 : 26}
                      height={16}
                      rx={4}
                      fill={levelColor}
                      fillOpacity={isDark ? 0.16 : 0.14}
                    />
                    <text
                      x={data.level === 0 ? 27 : 23}
                      y={21}
                      textAnchor="middle"
                      fill={levelColor}
                      fontSize={9.5}
                      fontWeight={700}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {data.level === 0 ? 'ROOT' : `L${data.level}`}
                    </text>

                    {/* Member ID */}
                    <text
                      x={data.level === 0 ? 50 : 42}
                      y={21.5}
                      fill={svgPalette.idText}
                      fontSize={10.5}
                      fontWeight={700}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {data.memberId}
                    </text>

                    {/* Status Dot */}
                    <circle
                      cx={NODE_WIDTH - 14}
                      cy={18}
                      r={3.5}
                      fill={data.status === 'Active' ? svgPalette.activeDot : svgPalette.inactiveDot}
                    />

                    {/* Name */}
                    <text
                      x={10}
                      y={42}
                      fill={svgPalette.nameText}
                      fontSize={11}
                      fontWeight={600}
                      fontFamily="Plus Jakarta Sans, sans-serif"
                    >
                      {displayName}
                    </text>

                    {/* VIP Milestone Badge next to Member Name */}
                    {vip && (
                      <g transform={`translate(${NODE_WIDTH - 64}, 30)`}>
                        <rect
                          width={54}
                          height={16}
                          rx={4}
                          fill={isDark ? vip.svgBgDark : vip.svgBgLight}
                          stroke={isDark ? vip.svgBorderDark : vip.svgBorderLight}
                          strokeWidth={1}
                        />
                        <text
                          x={27}
                          y={11}
                          textAnchor="middle"
                          fill={isDark ? vip.svgTextDark : vip.svgTextLight}
                          fontSize={8.5}
                          fontWeight={700}
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {vip.label.toUpperCase()}
                        </text>
                      </g>
                    )}

                    {/* Staked Volume */}
                    <text
                      x={10}
                      y={60}
                      fill={svgPalette.mutedText}
                      fontSize={10}
                      fontFamily="JetBrains Mono, monospace"
                    >
                      Staked: ${data.totalStaked.toLocaleString()}
                    </text>

                    {/* Collapse / Expand Child Pill */}
                    {totalDirectChildren > 0 && (
                      <g
                        transform={`translate(${NODE_WIDTH / 2 - 14}, ${NODE_HEIGHT - 10})`}
                        onClick={(e) => toggleCollapse(data.id, e)}
                      >
                        <rect
                          width={28}
                          height={18}
                          rx={9}
                          fill={svgPalette.collapseBg}
                          stroke={isCollapsed ? svgPalette.accent : svgPalette.collapseBorder}
                          strokeWidth={1.2}
                        />
                        <text
                          x={14}
                          y={12.5}
                          textAnchor="middle"
                          fill={isCollapsed ? svgPalette.accent : svgPalette.collapseText}
                          fontSize={10}
                          fontWeight={700}
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {isCollapsed ? `+${totalDirectChildren}` : '−'}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </g>
          </svg>
        </div>

        {/* Selected Node Inspector (4 cols) */}
        <div className="xl:col-span-4 p-5 space-y-4 bg-[var(--sv-surface)] flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-[var(--sv-border-subtle)]">
              <div>
                <div className="text-[10px] font-semibold tracking-wider text-[var(--sv-text-subtle)] uppercase">
                  Selected Network Node
                </div>
                <div className="flex flex-wrap items-center gap-2 mt-0.5">
                  <h3 className="text-base font-bold text-[var(--sv-text-primary)]">
                    {selectedNode.name}
                  </h3>
                  <VipMilestoneBadge totalStaked={selectedNode.totalStaked} size="xs" showNextHint />
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-xs font-mono-tabular font-bold text-[var(--sv-accent-text)]">
                    {selectedNode.memberId}
                  </span>
                  <span className="text-[var(--sv-text-subtle)]">·</span>
                  <span className="text-xs text-[var(--sv-text-secondary)]">
                    {selectedNode.level === 0 ? 'Root Member (You)' : `Level ${selectedNode.level}`}
                  </span>
                </div>
              </div>

              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                  selectedNode.status === 'Active'
                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/25'
                    : 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/25'
                }`}
              >
                {selectedNode.status === 'Active' ? (
                  <CheckCircle2 className="w-3 h-3" />
                ) : (
                  <XCircle className="w-3 h-3" />
                )}
                <span>{selectedNode.status}</span>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg p-3">
                <div className="text-[10px] text-[var(--sv-text-subtle)] uppercase">Node Staked</div>
                <div className="text-sm font-bold font-mono-tabular text-[var(--sv-text-primary)] mt-1">
                  ${selectedNode.totalStaked.toLocaleString()}
                </div>
              </div>
              <div className="bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg p-3">
                <div className="text-[10px] text-[var(--sv-text-subtle)] uppercase">
                  Tier Commission
                </div>
                <div className="text-sm font-bold font-mono-tabular text-emerald-700 dark:text-emerald-400 mt-1">
                  {selectedNode.level === 0
                    ? 'Root'
                    : `${commissionInfo?.commissionPercent.toFixed(1) ?? '1.0'}%`}
                </div>
              </div>
              <div className="bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg p-3">
                <div className="text-[10px] text-[var(--sv-text-subtle)] uppercase">
                  Downline Members
                </div>
                <div className="text-sm font-bold font-mono-tabular text-sky-700 dark:text-sky-400 mt-1">
                  {selectedSubtreeStats.members}
                </div>
              </div>
              <div className="bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg p-3">
                <div className="text-[10px] text-[var(--sv-text-subtle)] uppercase">
                  Downline Volume
                </div>
                <div className="text-sm font-bold font-mono-tabular text-[var(--sv-accent-text)] mt-1">
                  ${selectedSubtreeStats.volume.toLocaleString()}
                </div>
              </div>
            </div>

            {treeMode === 'blueprint' && state.referrals.length === 0 && (
              <div className="bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg p-3 text-[11px] text-[var(--sv-text-muted)] leading-relaxed">
                Viewing the interactive{' '}
                <strong className="text-[var(--sv-text-primary)]">5-Level Blueprint</strong>. Switch
                to <strong className="text-[var(--sv-accent-text)]">My Live Network</strong> or add
                a downline member below to persist nodes in your Firestore network.
              </div>
            )}
          </div>

          <div className="space-y-2 pt-3 border-t border-[var(--sv-border-subtle)]">
            {onAddDownline && selectedNode.level < 5 && (
              <button
                type="button"
                onClick={() => {
                  onAddDownline(
                    selectedNode.level + 1,
                    selectedNode.memberId,
                    selectedNode.level === 0 ? 1000 : 500
                  );
                  setTreeMode('live');
                }}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] text-[var(--sv-accent-ink)] text-xs font-bold transition-colors cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add Level {selectedNode.level + 1} Referral Under {selectedNode.memberId}</span>
              </button>
            )}

            <div className="flex items-center justify-between text-[11px] text-[var(--sv-text-subtle)] pt-1">
              <span className="inline-flex items-center gap-1">
                <Layers className="w-3.5 h-3.5" />
                <span>Drag canvas to pan</span>
              </span>
              <span>Max Depth: 5 Levels</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
