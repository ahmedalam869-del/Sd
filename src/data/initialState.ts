import { MemberState, SlvStakingPlan, StakingPlan } from '../types/dashboard';

export const ADMIN_OWNER_EMAIL = 'ahmedalam869@gmail.com';

export const INITIAL_LEVEL_BREAKDOWN = {
  l1: 0,
  l2: 0,
  l3: 0,
  l4: 0,
  l5: 0,
};

export const INITIAL_MEMBER_STATE: MemberState = {
  profile: {
    fullName: 'SAMSUL ALAM',
    roleLabel: 'Solis Vault Member',
    memberId: 'TT4V58',
    email: 'samsul.alam@solisvault.site',
    phone: '+971 50 482 1904',
    country: 'United Arab Emirates',
    twoFactorEnabled: false,
  },
  accountStatus: 'Inactive',
  kycStatus: 'Unverified',
  kycTier: 'Tier 0 — Unverified',
  kycNote: '',
  referredBy: '',
  isFrozen: false,
  frozenReason: '',
  incomeWallet: 0,
  activationWallet: 0,
  totalEarning: 0,
  totalStaked: 0,
  levelEarning: 0,
  levelEarningsBreakdown: { ...INITIAL_LEVEL_BREAKDOWN },
  slvBalance: 0,
  payouts: [],
  withdrawals: [],
  transactions: [],
  activeStakes: [],
  walletAddresses: [],
  supportTickets: [],
  referrals: [],
  securityEvents: [],
  kycSubmission: null,
};

export const STAKING_PLANS: StakingPlan[] = [
  {
    id: 'starter-vault',
    name: 'Core Liquidity Vault',
    tier: 'Tier 1',
    minAmount: 100,
    maxAmount: 2499,
    dailyYieldPercent: 0.65,
    durationDays: 90,
    slvAutoCreditPercent: 0.02,
  },
  {
    id: 'growth-vault',
    name: 'Solis Growth Vault',
    tier: 'Tier 2',
    minAmount: 2500,
    maxAmount: 9999,
    dailyYieldPercent: 0.85,
    durationDays: 120,
    slvAutoCreditPercent: 0.02,
  },
  {
    id: 'prime-vault',
    name: 'Prime Reserve Vault',
    tier: 'Tier 3',
    minAmount: 10000,
    maxAmount: 49999,
    dailyYieldPercent: 1.1,
    durationDays: 180,
    slvAutoCreditPercent: 0.02,
  },
];

export const SLV_STAKING_PLANS: SlvStakingPlan[] = [
  {
    id: 'slv-flex-vault',
    name: 'SLV Token Vault — Flex 36% APY',
    tier: 'SLV Vault I',
    minSlv: 0.05,
    maxSlv: 500,
    dailyYieldPercent: 0.1,
    apyPercent: 36.5,
    durationDays: 30,
  },
  {
    id: 'slv-reserve-vault',
    name: 'SLV Token Vault — Reserve 54% APY',
    tier: 'SLV Vault II',
    minSlv: 0.25,
    maxSlv: 2500,
    dailyYieldPercent: 0.15,
    apyPercent: 54.75,
    durationDays: 90,
  },
];

export const isSlvStakePlan = (planName: string): boolean =>
  planName.startsWith('SLV Token Vault');

export const LEVEL_COMMISSION_TIERS = [
  { level: 1, label: 'Level 1 (Direct)', commissionPercent: 8.0, requirement: 'Active Member ID' },
  { level: 2, label: 'Level 2', commissionPercent: 4.0, requirement: '2 Direct Active Referrals' },
  { level: 3, label: 'Level 3', commissionPercent: 2.5, requirement: '4 Direct Active Referrals' },
  { level: 4, label: 'Level 4', commissionPercent: 1.5, requirement: '$5,000 Network Volume' },
  { level: 5, label: 'Level 5', commissionPercent: 1.0, requirement: '$15,000 Network Volume' },
];

export const DOWNLOAD_RESOURCES = [
  {
    id: 'whitepaper',
    title: 'Solis Vault Protocol Whitepaper',
    category: 'Protocol Documentation',
    format: 'PDF',
    size: '2.4 MB',
    updated: 'Dec 2026',
    summary: 'Technical architecture, SLV tokenomics, 0.02% auto-credit mechanics, and reserve custody overview.',
  },
  {
    id: 'comp-plan',
    title: 'Member Compensation & Level Guide',
    category: 'Network & Rewards',
    format: 'PDF',
    size: '1.8 MB',
    updated: 'Dec 2026',
    summary: 'Complete breakdown of 5-tier level earnings, direct referral bonuses, and staking yield schedules.',
  },
  {
    id: 'security-audit',
    title: 'Smart Contract & Treasury Audit Summary',
    category: 'Compliance & Security',
    format: 'PDF',
    size: '1.2 MB',
    updated: 'Nov 2026',
    summary: 'Independent verification report covering multi-sig treasury rules and automated payout distribution.',
  },
  {
    id: 'brand-assets',
    title: 'Solis Vault Partner Presentation Deck',
    category: 'Partner Kit',
    format: 'ZIP',
    size: '6.1 MB',
    updated: 'Dec 2026',
    summary: 'Approved brand slides, typography guidelines, and vector marks for Solis Vault CRM partners.',
  },
];

export const DEPOSIT_NETWORKS = [
  {
    id: 'usdt-trc20',
    asset: 'USDT',
    uriScheme: 'tron',
    label: 'USDT (TRC-20)',
    address: 'TX8mK9pL2vR7wQ4nF6jZ3cH1yB5dA9sE7uN',
    minDeposit: 50,
    confirmations: '19 confirmations (~2 min)',
  },
  {
    id: 'usdt-bep20',
    asset: 'USDT',
    uriScheme: 'ethereum',
    label: 'USDT (BEP-20)',
    address: '0x742d35Cc6634C0532925a3b844Bc9e7595f89aE3',
    minDeposit: 50,
    confirmations: '15 confirmations (~1 min)',
  },
  {
    id: 'btc-mainnet',
    asset: 'BTC',
    uriScheme: 'bitcoin',
    label: 'Bitcoin (BTC)',
    address: 'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh',
    minDeposit: 50,
    confirmations: '2 confirmations (~20 min)',
  },
  {
    id: 'eth-erc20',
    asset: 'ETH',
    uriScheme: 'ethereum',
    label: 'Ethereum (ETH)',
    address: '0x742d35Cc6634C0532925a3b844Bc9e7595f89aE3',
    minDeposit: 50,
    confirmations: '12 confirmations (~3 min)',
  },
  {
    id: 'usdc-erc20',
    asset: 'USDC',
    uriScheme: 'ethereum',
    label: 'USDC (ERC-20)',
    address: '0x742d35Cc6634C0532925a3b844Bc9e7595f89aE3',
    minDeposit: 100,
    confirmations: '12 confirmations (~3 min)',
  },
];

export const SUPPORTED_COUNTRIES: { country: string; isoCode: string }[] = [
  { country: 'United Arab Emirates', isoCode: 'AE' },
  { country: 'United States', isoCode: 'US' },
  { country: 'United Kingdom', isoCode: 'GB' },
  { country: 'Germany', isoCode: 'DE' },
  { country: 'France', isoCode: 'FR' },
  { country: 'Switzerland', isoCode: 'CH' },
  { country: 'Singapore', isoCode: 'SG' },
  { country: 'Japan', isoCode: 'JP' },
  { country: 'Hong Kong', isoCode: 'HK' },
  { country: 'Canada', isoCode: 'CA' },
  { country: 'Australia', isoCode: 'AU' },
  { country: 'India', isoCode: 'IN' },
  { country: 'Saudi Arabia', isoCode: 'SA' },
  { country: 'Turkey', isoCode: 'TR' },
  { country: 'Brazil', isoCode: 'BR' },
  { country: 'South Africa', isoCode: 'ZA' },
  { country: 'Nigeria', isoCode: 'NG' },
  { country: 'South Korea', isoCode: 'KR' },
  { country: 'Cayman Islands', isoCode: 'KY' },
  { country: 'British Virgin Islands', isoCode: 'VG' },
];
