import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bot,
  BrainCircuit,
  ChevronDown,
  ChevronUp,
  Copy,
  Database,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  User,
  Zap,
} from 'lucide-react';
import { MemberState } from '../../types/dashboard';
import { getEffectiveVipPerks } from '../../utils/vipMilestones';

export type GeminiModelChoice =
  | 'auto'
  | 'gemini-4-hydrogen'
  | 'gemini-helium'
  | 'gemini-3.5-flash-lite';

export type GeminiRoleId =
  | 'portfolio-strategist'
  | 'network-analyst'
  | 'compliance-advisor'
  | 'vault-concierge';

interface RolePreset {
  id: GeminiRoleId;
  label: string;
  tagline: string;
  instruction: string;
}

const ROLE_PRESETS: RolePreset[] = [
  {
    id: 'portfolio-strategist',
    label: 'Portfolio Strategist',
    tagline: 'Staking tiers, SLV APY & VIP milestones',
    instruction:
      'You are the Solis Vault Portfolio & Staking Strategist. Analyze USD staking plans, SLV token staking APY vaults, daily accrual math, VIP milestone progression, and SLV-to-Activation-Wallet swaps. Give concrete, mathematically clear breakdowns grounded in the member vault context when provided, and keep guidance concise and actionable.',
  },
  {
    id: 'network-analyst',
    label: 'Network Analyst',
    tagline: 'L1–L5 commissions & team velocity',
    instruction:
      'You are the Solis Vault Network & Commission Analyst. Help members understand multi-level referral commissions (L1–L5), direct downline activation momentum, team staking volume, and how referral rewards flow into Income Wallet payouts. Present calculations cleanly with structured numbers.',
  },
  {
    id: 'compliance-advisor',
    label: 'Compliance Advisor',
    tagline: 'KYC, 2FA, PIN & withdrawal readiness',
    instruction:
      'You are the Solis Vault KYC & Security Compliance Advisor. Guide members through Aadhaar & PAN verification steps, TOTP authenticator 2FA setup, 6-digit Withdrawal PIN readiness, supported withdrawal networks (BEP20, TRC20, ERC20, SOL), and account freeze resolution without asking for private keys, secrets, or PINs.',
  },
  {
    id: 'vault-concierge',
    label: 'Vault Concierge',
    tagline: 'Fast answers on transfers & navigation',
    instruction:
      'You are the Solis Vault Quick Concierge. Provide fast, direct answers about deposits, internal transfers, withdrawals, staking durations, and where to find tools inside the Solis Vault CRM dashboard. Keep replies crisp and well-structured.',
  },
];

interface ModelSpec {
  id: GeminiModelChoice;
  label: string;
  bestFor: string;
}

const MODEL_SPECS: ModelSpec[] = [
  {
    id: 'auto',
    label: 'Smart Route',
    bestFor: 'Auto-picks optimal model per turn',
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'gemini-4-hydrogen',
    bestFor: 'Deep reasoning & complex multi-step plans',
  },
  {
    id: 'gemini-helium',
    label: 'gemini-helium',
    bestFor: 'Balanced general tasks',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'gemini-3.5-flash-lite',
    bestFor: 'Fast / low-latency answers',
  },
];

const STARTER_PROMPTS: Array<{
  title: string;
  prompt: string;
  model: GeminiModelChoice;
  roleId: GeminiRoleId;
}> = [
  {
    title: 'Optimize VIP & Staking Yield',
    prompt:
      'Analyze my current Total Staked, SLV balance, and VIP tier. What is the fastest mathematical path to my next VIP milestone?',
    model: 'gemini-4-hydrogen',
    roleId: 'portfolio-strategist',
  },
  {
    title: 'Build Multi-Step Withdrawal Plan',
    prompt:
      'Walk me through a step-by-step checklist to verify KYC, enable 2FA and Withdrawal PIN, and safely move Income Wallet earnings out.',
    model: 'gemini-4-hydrogen',
    roleId: 'compliance-advisor',
  },
  {
    title: 'Explain L1–L5 Commission Math',
    prompt:
      'Summarize how Solis Vault calculates L1–L5 referral commissions when my direct and indirect downlines open new staking vaults.',
    model: 'gemini-helium',
    roleId: 'network-analyst',
  },
  {
    title: 'Quick SLV Swap Check',
    prompt: 'What is the SLV-to-USD swap rate and how can I convert SLV into Activation Wallet?',
    model: 'gemini-3.5-flash-lite',
    roleId: 'vault-concierge',
  },
];

export interface ChatTurnMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  model?: string;
  roleLabel?: string;
  thoughtSummary?: string;
  latencyMs?: number;
  timestamp: string;
  error?: string;
}

interface GeminiChatViewProps {
  state: MemberState;
  hasWithdrawalPin: boolean;
  twoFactorEnabled: boolean;
  getAuthToken: () => Promise<string>;
  onCopyText: (text: string, label: string) => void;
}

export const GeminiChatView: React.FC<GeminiChatViewProps> = ({
  state,
  hasWithdrawalPin,
  twoFactorEnabled,
  getAuthToken,
  onCopyText,
}) => {
  const storageKey = useMemo(
    () => `sv_gemini_chat_v1_${state.profile.memberId || 'member'}`,
    [state.profile.memberId]
  );

  const [roleId, setRoleId] = useState<GeminiRoleId>('portfolio-strategist');
  const [customInstruction, setCustomInstruction] = useState<string>(
    ROLE_PRESETS[0].instruction
  );
  const [showSystemEditor, setShowSystemEditor] = useState(false);
  const [selectedModel, setSelectedModel] = useState<GeminiModelChoice>('auto');
  const [includeVaultContext, setIncludeVaultContext] = useState(true);
  const [messages, setMessages] = useState<ChatTurnMessage[]>([]);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [activeStreamModel, setActiveStreamModel] = useState<string | null>(null);
  const [expandedThoughts, setExpandedThoughts] = useState<Record<string, boolean>>({});
  const [showMobileConfig, setShowMobileConfig] = useState(false);

  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const hydratedKeyRef = useRef<string>('');

  // Load saved thread & settings per member
  useEffect(() => {
    if (hydratedKeyRef.current === storageKey) return;
    hydratedKeyRef.current = storageKey;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          messages?: ChatTurnMessage[];
          roleId?: GeminiRoleId;
          customInstruction?: string;
          selectedModel?: GeminiModelChoice;
          includeVaultContext?: boolean;
        };
        if (Array.isArray(parsed.messages)) {
          setMessages(parsed.messages.filter((m) => m && typeof m.text === 'string').slice(-50));
        }
        if (parsed.roleId && ROLE_PRESETS.some((r) => r.id === parsed.roleId)) {
          setRoleId(parsed.roleId);
        }
        if (typeof parsed.customInstruction === 'string' && parsed.customInstruction.trim()) {
          setCustomInstruction(parsed.customInstruction);
        }
        if (
          parsed.selectedModel &&
          MODEL_SPECS.some((m) => m.id === parsed.selectedModel)
        ) {
          setSelectedModel(parsed.selectedModel);
        }
        if (typeof parsed.includeVaultContext === 'boolean') {
          setIncludeVaultContext(parsed.includeVaultContext);
        }
      }
    } catch {
      // Ignore corrupt local history
    }
  }, [storageKey]);

  // Persist conversation and preferences
  useEffect(() => {
    if (isStreaming) return;
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          messages: messages.slice(-50),
          roleId,
          customInstruction,
          selectedModel,
          includeVaultContext,
        })
      );
    } catch {
      // Ignore quota errors
    }
  }, [storageKey, messages, roleId, customInstruction, selectedModel, includeVaultContext, isStreaming]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const currentRole = useMemo(
    () => ROLE_PRESETS.find((r) => r.id === roleId) || ROLE_PRESETS[0],
    [roleId]
  );

  const vipPerks = useMemo(
    () => getEffectiveVipPerks(state.totalStaked),
    [state.totalStaked]
  );

  const handleSelectRole = (nextRoleId: GeminiRoleId) => {
    const previousPreset = ROLE_PRESETS.find((r) => r.id === roleId);
    const nextPreset = ROLE_PRESETS.find((r) => r.id === nextRoleId);
    if (!nextPreset) return;
    const wasCustomized =
      previousPreset && customInstruction.trim() !== previousPreset.instruction.trim();
    setRoleId(nextRoleId);
    if (!wasCustomized) {
      setCustomInstruction(nextPreset.instruction);
    }
  };

  const handleResetSystemInstruction = () => {
    setCustomInstruction(currentRole.instruction);
  };

  const handleClearThread = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setActiveStreamModel(null);
    setMessages([]);
    setExpandedThoughts({});
  };

  const handleStopGeneration = () => {
    abortRef.current?.abort();
  };

  const sendTurn = async (
    promptText: string,
    overrideModel?: GeminiModelChoice,
    overrideRoleId?: GeminiRoleId
  ) => {
    const trimmed = promptText.trim();
    if (!trimmed || isStreaming) return;

    const effectiveRoleId = overrideRoleId || roleId;
    const effectiveRole =
      ROLE_PRESETS.find((r) => r.id === effectiveRoleId) || currentRole;
    const effectiveInstruction =
      overrideRoleId && overrideRoleId !== roleId
        ? effectiveRole.instruction
        : customInstruction.trim() || effectiveRole.instruction;

    if (overrideRoleId && overrideRoleId !== roleId) {
      setRoleId(overrideRoleId);
      setCustomInstruction(effectiveRole.instruction);
    }
    const effectiveModel = overrideModel || selectedModel;
    if (overrideModel && overrideModel !== selectedModel) {
      setSelectedModel(overrideModel);
    }

    const nowLabel = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    const userMsg: ChatTurnMessage = {
      id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: 'user',
      text: trimmed,
      timestamp: nowLabel,
    };

    const assistantId = `ast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const placeholderAssistant: ChatTurnMessage = {
      id: assistantId,
      role: 'assistant',
      text: '',
      model: effectiveModel === 'auto' ? undefined : effectiveModel,
      roleLabel: effectiveRole.label,
      timestamp: nowLabel,
    };

    const cleanHistory = messages
      .filter((m) => !m.error && m.text.trim().length > 0)
      .map((m) => ({ role: m.role, text: m.text }));

    const nextHistoryPayload = [...cleanHistory, { role: 'user' as const, text: trimmed }];

    setMessages((prev) => [...prev, userMsg, placeholderAssistant]);
    setInput('');
    setIsStreaming(true);
    setActiveStreamModel(effectiveModel === 'auto' ? 'Routing...' : effectiveModel);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const idToken = await getAuthToken();
      const vaultContext = includeVaultContext
        ? {
            memberId: state.profile.memberId,
            accountStatus: state.accountStatus,
            vipTier: vipPerks.tierLabel,
            kycStatus: state.kycStatus,
            activationWallet: `$${state.activationWallet.toFixed(2)}`,
            incomeWallet: `$${state.incomeWallet.toFixed(2)}`,
            totalStaked: `$${state.totalStaked.toFixed(2)}`,
            totalEarning: `$${state.totalEarning.toFixed(2)}`,
            levelEarning: `$${state.levelEarning.toFixed(2)}`,
            slvBalance: `${state.slvBalance.toFixed(2)} SLV`,
            activeStakesCount: state.activeStakes.filter((s) => s.status === 'Running').length,
            referralsCount: state.referrals.length,
            twoFactorEnabled,
            hasWithdrawalPin,
            isFrozen: Boolean(state.isFrozen),
          }
        : undefined;

      const response = await fetch('/api/gemini/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          model: effectiveModel,
          roleId: effectiveRoleId,
          systemInstruction: effectiveInstruction,
          messages: nextHistoryPayload,
          vaultContext,
          stream: true,
        }),
        signal: controller.signal,
      });

      const contentType = response.headers.get('content-type') || '';
      if (!response.ok || !contentType.includes('text/event-stream')) {
        const errBody = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(
          errBody.error || `Gemini chat failed with HTTP ${response.status}.`
        );
      }

      if (!response.body) {
        throw new Error('Streaming response body unavailable.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let streamedText = '';
      let resolvedModelLabel: string =
        effectiveModel === 'auto' ? 'gemini-helium' : effectiveModel;
      let streamError: string | null = null;
      let thoughtSummary = '';
      let latencyMs: number | undefined;

      const processLine = (line: string) => {
        if (!line.startsWith('data: ')) return;
        const rawJson = line.slice(6).trim();
        if (!rawJson) return;
        try {
          const evt = JSON.parse(rawJson) as {
            type?: string;
            model?: string;
            text?: string;
            thoughtSummary?: string;
            latencyMs?: number;
            error?: string;
          };

          if (evt.type === 'meta' && evt.model) {
            resolvedModelLabel = evt.model;
            setActiveStreamModel(evt.model);
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, model: evt.model } : m))
            );
          } else if (evt.type === 'delta' && evt.text) {
            streamedText += evt.text;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, text: streamedText, model: resolvedModelLabel }
                  : m
              )
            );
          } else if (evt.type === 'done') {
            if (evt.model) resolvedModelLabel = evt.model;
            if (evt.text && !streamedText) streamedText = evt.text;
            if (evt.thoughtSummary) thoughtSummary = evt.thoughtSummary;
            if (typeof evt.latencyMs === 'number') latencyMs = evt.latencyMs;
          } else if (evt.type === 'error') {
            streamError = evt.error || 'Gemini API returned an error.';
          }
        } catch {
          // Ignore malformed keepalive lines
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          processLine(line.trim());
        }
      }
      if (buffer.trim()) {
        processLine(buffer.trim());
      }

      if (streamError) {
        throw new Error(streamError);
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                text:
                  streamedText.trim() ||
                  'No response text was returned for this turn. Try rephrasing or selecting another model.',
                model: resolvedModelLabel,
                thoughtSummary: thoughtSummary || undefined,
                latencyMs,
              }
            : m
        )
      );
    } catch (err) {
      const isAbort =
        err instanceof DOMException && err.name === 'AbortError';
      const errMessage = isAbort
        ? 'Generation stopped by user.'
        : err instanceof Error
        ? err.message
        : 'Unable to reach Gemini chat service.';

      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                text: m.text || '',
                error: errMessage,
              }
            : m
        )
      );
    } finally {
      abortRef.current = null;
      setIsStreaming(false);
      setActiveStreamModel(null);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendTurn(input);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendTurn(input);
    }
  };

  const handleRetryLast = () => {
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    if (!lastUser || isStreaming) return;
    // Remove trailing failed assistant turn and last user turn before re-sending cleanly
    setMessages((prev) => {
      const copy = [...prev];
      while (copy.length > 0 && copy[copy.length - 1].role === 'assistant') {
        copy.pop();
      }
      if (copy.length > 0 && copy[copy.length - 1].role === 'user') {
        copy.pop();
      }
      return copy;
    });
    setTimeout(() => {
      void sendTurn(lastUser.text);
    }, 0);
  };

  const lastResolvedModel = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'assistant' && messages[i].model) {
        return messages[i].model;
      }
    }
    return null;
  }, [messages]);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* Configuration Rail */}
      <aside className="xl:col-span-4 space-y-4">
        <div className="bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[var(--sv-accent-soft)] border border-[var(--sv-accent-border)] flex items-center justify-center text-[var(--sv-accent-text)]">
                <SlidersHorizontal className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-[var(--sv-text-primary)]">
                  Assistant Role & Routing
                </h2>
                <p className="text-[11px] text-[var(--sv-text-muted)]">
                  Configure persona & Gemini model selection
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowMobileConfig((v) => !v)}
              className="xl:hidden px-2.5 py-1 rounded-lg border border-[var(--sv-border)] text-[11px] font-semibold text-[var(--sv-text-secondary)] cursor-pointer"
            >
              {showMobileConfig ? 'Hide' : 'Configure'}
            </button>
          </div>

          <div className={`${showMobileConfig ? 'block' : 'hidden xl:block'} space-y-4`}>
            {/* Role Presets */}
            <div className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sv-text-subtle)]">
                System Role
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-2">
                {ROLE_PRESETS.map((preset) => {
                  const active = roleId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectRole(preset.id)}
                      className={`text-left px-3 py-2.5 rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--sv-accent-soft)] border-[var(--sv-accent-border)] text-[var(--sv-text-primary)]'
                          : 'bg-[var(--sv-surface-elevated)] border-[var(--sv-border)] text-[var(--sv-text-secondary)] hover:border-[var(--sv-border-strong)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-xs font-bold ${
                            active ? 'text-[var(--sv-accent-text)]' : 'text-[var(--sv-text-primary)]'
                          }`}
                        >
                          {preset.label}
                        </span>
                        {active && (
                          <span className="text-[10px] font-semibold text-[var(--sv-accent-text)]">
                            Active
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[var(--sv-text-muted)] mt-0.5">
                        {preset.tagline}
                      </p>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setShowSystemEditor((v) => !v)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)] text-xs font-medium text-[var(--sv-text-secondary)] hover:text-[var(--sv-text-primary)] cursor-pointer"
              >
                <span>Edit System Instruction</span>
                {showSystemEditor ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>

              {showSystemEditor && (
                <div className="space-y-2 pt-1">
                  <textarea
                    value={customInstruction}
                    onChange={(e) => setCustomInstruction(e.target.value)}
                    rows={4}
                    maxLength={2000}
                    placeholder="Define how the assistant should behave..."
                    className="w-full rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)] px-3 py-2 text-xs text-[var(--sv-text-primary)] focus:outline-hidden focus:border-[var(--sv-accent-border)] resize-y"
                  />
                  <div className="flex items-center justify-between text-[11px] text-[var(--sv-text-muted)]">
                    <span className="font-mono-tabular">
                      {customInstruction.length}/2000 chars
                    </span>
                    <button
                      type="button"
                      onClick={handleResetSystemInstruction}
                      className="inline-flex items-center gap-1 text-[var(--sv-accent-text)] hover:underline cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset preset</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Model Routing Selector */}
            <div className="space-y-2 pt-2 border-t border-[var(--sv-border-subtle)]">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--sv-text-subtle)]">
                Model Routing
              </div>
              <div className="space-y-1.5">
                {MODEL_SPECS.map((spec) => {
                  const active = selectedModel === spec.id;
                  return (
                    <button
                      key={spec.id}
                      type="button"
                      onClick={() => setSelectedModel(spec.id)}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--sv-accent-soft)] border-[var(--sv-accent-border)]'
                          : 'bg-[var(--sv-input)] border-[var(--sv-border)] hover:border-[var(--sv-border-strong)]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          {spec.id === 'auto' ? (
                            <Sparkles className="w-3.5 h-3.5 text-[var(--sv-accent-text)] shrink-0" />
                          ) : spec.id === 'gemini-4-hydrogen' ? (
                            <BrainCircuit className="w-3.5 h-3.5 text-[var(--sv-accent-text)] shrink-0" />
                          ) : spec.id === 'gemini-3.5-flash-lite' ? (
                            <Zap className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          ) : (
                            <Bot className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                          )}
                          <span className="text-xs font-semibold font-mono-tabular text-[var(--sv-text-primary)] truncate">
                            {spec.label}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--sv-text-muted)] mt-0.5 pl-5">
                          {spec.bestFor}
                        </p>
                      </div>
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 border ${
                          active
                            ? 'bg-[var(--sv-accent)] border-[var(--sv-accent)]'
                            : 'border-[var(--sv-border-strong)]'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Vault Context Toggle */}
            <div className="pt-2 border-t border-[var(--sv-border-subtle)] flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Database className="w-4 h-4 text-[var(--sv-accent-text)] shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-semibold text-[var(--sv-text-primary)]">
                    Share Live Vault Context
                  </div>
                  <p className="text-[11px] text-[var(--sv-text-muted)]">
                    Includes balances, stakes, VIP tier & KYC status
                  </p>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={includeVaultContext}
                onClick={() => setIncludeVaultContext((v) => !v)}
                className={`w-10 h-5 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer ${
                  includeVaultContext ? 'bg-[var(--sv-accent)]' : 'bg-[var(--sv-border-strong)]'
                }`}
              >
                <span
                  className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                    includeVaultContext ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Scrollable Chat Thread */}
      <section className="xl:col-span-8 bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl flex flex-col h-[calc(100vh-148px)] min-h-[540px] max-h-[820px]">
        {/* Thread Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--sv-border-subtle)] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[var(--sv-accent-soft)] border border-[var(--sv-accent-border)] flex items-center justify-center text-[var(--sv-accent-text)] shrink-0">
              <Bot className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-bold text-[var(--sv-text-primary)] truncate">
                  {currentRole.label}
                </h2>
                <span className="text-[11px] font-mono-tabular text-[var(--sv-text-muted)] border border-[var(--sv-border)] bg-[var(--sv-surface-elevated)] px-2 py-0.5 rounded-md">
                  {activeStreamModel ||
                    (selectedModel === 'auto'
                      ? lastResolvedModel
                        ? `auto -> ${lastResolvedModel}`
                        : 'auto-routing'
                      : selectedModel)}
                </span>
              </div>
              <p className="text-[11px] text-[var(--sv-text-muted)] truncate">
                Multi-turn Gemini thread ·{' '}
                <span className="font-mono-tabular">{messages.length}</span> messages
                {includeVaultContext ? ` · Context: ${vipPerks.tierLabel}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClearThread}
            disabled={messages.length === 0 && !isStreaming}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--sv-border)] bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] text-xs font-semibold text-[var(--sv-text-secondary)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>New Thread</span>
          </button>
        </div>

        {/* Scrollable Message List */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-5 space-y-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col justify-center max-w-2xl mx-auto py-4 space-y-5">
              <div className="space-y-1.5 text-center sm:text-left">
                <h3 className="text-base font-bold text-[var(--sv-text-primary)]">
                  Ask Solis Vault Gemini Advisor
                </h3>
                <p className="text-xs text-[var(--sv-text-muted)] leading-relaxed">
                  Conversation history stays intact across turns—switch roles or Gemini models
                  anytime mid-thread. Pick a starter prompt or enter your own question below.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {STARTER_PROMPTS.map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => void sendTurn(item.prompt, item.model, item.roleId)}
                    className="text-left p-3.5 rounded-xl bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] hover:border-[var(--sv-accent-border)] transition-colors space-y-1.5 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--sv-text-primary)]">
                        {item.title}
                      </span>
                      <span className="text-[10px] font-mono-tabular text-[var(--sv-accent-text)]">
                        {item.model}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--sv-text-muted)] line-clamp-2 leading-relaxed">
                      {item.prompt}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, idx) => {
              const isUser = msg.role === 'user';
              const isLatestAssistant =
                !isUser && idx === messages.length - 1 && isStreaming;
              const thoughtOpen = Boolean(expandedThoughts[msg.id]);

              return (
                <div
                  key={msg.id}
                  className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  {!isUser && (
                    <div className="w-7 h-7 rounded-lg bg-[var(--sv-accent-soft)] border border-[var(--sv-accent-border)] flex items-center justify-center text-[var(--sv-accent-text)] shrink-0 mt-0.5">
                      <Bot className="w-3.5 h-3.5" />
                    </div>
                  )}

                  <div
                    className={`max-w-[88%] sm:max-w-[78%] rounded-xl px-4 py-3 border space-y-2 ${
                      isUser
                        ? 'bg-[var(--sv-accent-soft)] border-[var(--sv-accent-border)] text-[var(--sv-text-primary)]'
                        : 'bg-[var(--sv-surface-elevated)] border-[var(--sv-border)] text-[var(--sv-text-primary)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 text-[10px] text-[var(--sv-text-muted)]">
                      <span className="font-semibold">
                        {isUser ? state.profile.fullName || 'Member' : msg.roleLabel || 'Gemini Advisor'}
                        {!isUser && msg.model ? (
                          <span className="ml-1.5 font-mono-tabular text-[var(--sv-accent-text)]">
                            · {msg.model}
                          </span>
                        ) : null}
                      </span>
                      <span className="font-mono-tabular shrink-0">
                        {msg.latencyMs ? `${(msg.latencyMs / 1000).toFixed(2)}s · ` : ''}
                        {msg.timestamp}
                      </span>
                    </div>

                    {msg.thoughtSummary && (
                      <div className="rounded-lg border border-[var(--sv-border)] bg-[var(--sv-input)] px-3 py-2">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedThoughts((prev) => ({
                              ...prev,
                              [msg.id]: !prev[msg.id],
                            }))
                          }
                          className="w-full flex items-center justify-between text-[11px] font-semibold text-[var(--sv-text-secondary)] cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <BrainCircuit className="w-3 h-3 text-[var(--sv-accent-text)]" />
                            <span>Reasoning Summary</span>
                          </span>
                          {thoughtOpen ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                        {thoughtOpen && (
                          <p className="mt-2 text-[11px] text-[var(--sv-text-muted)] whitespace-pre-wrap leading-relaxed">
                            {msg.thoughtSummary}
                          </p>
                        )}
                      </div>
                    )}

                    {msg.error ? (
                      <div className="rounded-lg border border-red-500/35 bg-red-500/10 p-3 space-y-2 text-xs text-red-700 dark:text-red-300">
                        <div className="flex items-start gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                          <span>{msg.error}</span>
                        </div>
                        <button
                          type="button"
                          onClick={handleRetryLast}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Retry Turn</span>
                        </button>
                      </div>
                    ) : (
                      <div className="text-[13px] leading-relaxed whitespace-pre-wrap break-words text-[var(--sv-text-primary)]">
                        {msg.text}
                        {isLatestAssistant && (
                          <span className="inline-block w-1.5 h-3.5 ml-1 bg-[var(--sv-accent)] animate-pulse align-middle" />
                        )}
                      </div>
                    )}

                    {!isUser && !msg.error && msg.text && !isLatestAssistant && (
                      <div className="pt-1 flex items-center justify-end">
                        <button
                          type="button"
                          onClick={() => onCopyText(msg.text, 'Advisor reply')}
                          className="inline-flex items-center gap-1 text-[10px] font-medium text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)] cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>Copy</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {isUser && (
                    <div className="w-7 h-7 rounded-lg bg-[var(--sv-surface-elevated)] border border-[var(--sv-border)] flex items-center justify-center text-[var(--sv-text-secondary)] shrink-0 mt-0.5">
                      <User className="w-3.5 h-3.5" />
                    </div>
                  )}
                </div>
              );
            })
          )}
          <div ref={threadEndRef} />
        </div>

        {/* Composer */}
        <form
          onSubmit={handleSubmit}
          className="p-3.5 sm:p-4 border-t border-[var(--sv-border-subtle)] bg-[var(--sv-surface)] rounded-b-xl shrink-0 space-y-2"
        >
          <div className="flex items-end gap-2.5">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={2}
              maxLength={8000}
              placeholder={`Message ${currentRole.label} (Shift+Enter for new line)...`}
              className="flex-1 rounded-xl bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent-border)] px-3.5 py-2.5 text-xs sm:text-[13px] text-[var(--sv-text-primary)] placeholder:text-[var(--sv-text-subtle)] focus:outline-hidden resize-none"
            />
            {isStreaming ? (
              <button
                type="button"
                onClick={handleStopGeneration}
                className="h-[42px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                className="h-[42px] px-4 rounded-xl bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] text-[var(--sv-accent-ink)] text-xs font-bold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            )}
          </div>
          <div className="flex items-center justify-between text-[10px] text-[var(--sv-text-subtle)] px-0.5">
            <span>
              Next turn model:{' '}
              <strong className="font-mono-tabular text-[var(--sv-text-muted)]">
                {selectedModel === 'auto' ? 'Smart Route' : selectedModel}
              </strong>
            </span>
            <span className="font-mono-tabular">Enter to send · Multi-turn memory active</span>
          </div>
        </form>
      </section>
    </div>
  );
};
