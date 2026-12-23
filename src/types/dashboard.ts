export type NavSectionId =
  | 'dashboard'
  | 'customer-portal'
  | 'staking'
  | 'live-markets'
  | 'ai-advisor'
  | 'deposit'
  | 'crypto-gateway'
  | 'withdrawals'
  | 'transfer'
  | 'transactions'
  | 'direct-referrals'
  | 'level-earnings'
  | 'network-tree'
  | 'profile'
  | 'kyc'
  | 'wallet-address'
  | 'security'
  | 'support-tickets'
  | 'downloads'
  | 'admin';

export type AccountStatus = 'Inactive' | 'Active';

export type KycStatus = 'Unverified' | 'Pending' | 'Approved' | 'Rejected';

export type KycDocumentType =
  | 'Passport'
  | 'National ID'
  | 'Driver License'
  | 'Aadhaar Card'
  | 'PAN Card'
  | 'Aadhaar & PAN Combo';

export type TransactionType =
  | 'Deposit'
  | 'Staking'
  | 'Payout'
  | 'Withdrawal'
  | 'Transfer'
  | 'Activation'
  | 'SLV Credit';

export type RecordStatus = 'Completed' | 'Pending' | 'Processing' | 'Rejected';

export interface LevelEarningsBreakdown {
  l1: number;
  l2: number;
  l3: number;
  l4: number;
  l5: number;
}

export interface PayoutRecord {
  id: string;
  type: string;
  amount: number;
  status: RecordStatus;
  date: string;
}

export interface WithdrawalRecord {
  id: string;
  amount: number;
  network: string;
  address: string;
  status: RecordStatus;
  date: string;
  reviewerNote?: string;
}

export interface AdminWithdrawalRecord extends WithdrawalRecord {
  ownerId: string;
  memberId: string;
  memberName: string;
  memberEmail: string;
}

export interface TransactionRecord {
  id: string;
  type: TransactionType;
  description: string;
  amount: number;
  currency: 'USD' | 'SLV';
  status: RecordStatus;
  date: string;
  txHash?: string;
}

export interface ActiveStake {
  id: string;
  planName: string;
  principal: number;
  dailyRate: number;
  durationDays: number;
  slvCredited: number;
  accruedProfit: number;
  startDate: string;
  status: 'Running' | 'Completed';
}

export interface SavedWalletAddress {
  id: string;
  label: string;
  network: 'USDT (TRC-20)' | 'USDT (BEP-20)' | 'USDC (ERC-20)' | 'SLV Network';
  address: string;
  isDefault: boolean;
  addedAt: string;
}

export interface SupportTicket {
  id: string;
  subject: string;
  category:
    | 'Account & Activation'
    | 'Deposits & Withdrawals'
    | 'Staking & SLV'
    | 'Security'
    | 'General';
  priority: 'Normal' | 'High' | 'Urgent';
  message: string;
  status: 'Open' | 'In Review' | 'Resolved';
  createdAt: string;
  reply?: string;
}

export interface AdminSupportTicket extends SupportTicket {
  ownerId: string;
  memberId: string;
  memberName: string;
  memberEmail: string;
}

export interface AdminDepositRecord {
  id: string;
  ownerId: string;
  memberId: string;
  memberName: string;
  memberEmail: string;
  amount: number;
  network: string;
  txHash: string;
  invoiceId?: string;
  status: 'Pending' | 'Completed' | 'Rejected';
  onChainVerified?: boolean;
  onChainBlock?: number | null;
  reviewerNote?: string;
  date: string;
}

export interface GatewayInvoiceRecord {
  id: string;
  ownerId: string;
  memberId: string;
  orderId: string;
  amount: number;
  network: 'TRC20' | 'BEP20' | 'ERC20';
  address: string;
  status: 'Pending' | 'Submitted' | 'Paid' | 'Expired' | 'Cancelled';
  txHash?: string;
  createdAtLabel: string;
  expiresAtLabel: string;
}

export interface PublicInquiryRecord {
  id: string;
  name: string;
  email: string;
  message: string;
  source: string;
  status: 'New' | 'Reviewed' | 'Resolved';
  adminNote?: string;
  createdAtLabel: string;
}

export interface KycSubmission {
  id: string;
  ownerId: string;
  memberId: string;
  email: string;
  legalName: string;
  country: string;
  jurisdictionStatus?: 'Licensed / Regulated' | 'Permitted' | 'Restricted';
  dateOfBirth: string;
  documentType: KycDocumentType;
  documentLast4: string;
  taxId: string;
  aadhaarMasked?: string;
  aadhaarRefId?: string;
  aadhaarApiVerified?: boolean;
  panNumber?: string;
  panApiVerified?: boolean;
  kycProvider?: string;
  documentFileName: string;
  documentFileSizeKb: number;
  documentChecksum: string;
  selfieConfirmed: boolean;
  status: 'Pending' | 'Approved' | 'Rejected';
  reviewerNote?: string;
  submittedAt: string;
}

export interface SecurityEventRecord {
  id: string;
  action: string;
  detail: string;
  provider: string;
  date: string;
}

export interface ReferralMember {
  id: string;
  memberId: string;
  name: string;
  level: number;
  parentMemberId?: string;
  status: AccountStatus;
  totalStaked: number;
  commissionGenerated?: number;
  joinedAt: string;
}

export interface SecurityConfigState {
  totpEnabled: boolean;
  hasWithdrawalPin: boolean;
  totpUpdatedAt?: string;
  pinUpdatedAt?: string;
}

export interface WithdrawalVerificationInput {
  pin?: string;
  totpCode?: string;
}

export interface ReferralCommissionRecord {
  id: string;
  ownerId: string;
  fromUid: string;
  fromMemberId: string;
  fromName: string;
  stakeId: string;
  level: number;
  stakeAmount: number;
  commissionAmount: number;
  claimed: boolean;
  date: string;
}

export interface MemberProfile {
  fullName: string;
  roleLabel: string;
  memberId: string;
  email: string;
  phone: string;
  country: string;
  twoFactorEnabled: boolean;
}

export interface MemberState {
  profile: MemberProfile;
  accountStatus: AccountStatus;
  kycStatus: KycStatus;
  kycTier: string;
  kycNote?: string;
  referredBy?: string;
  isFrozen?: boolean;
  frozenReason?: string;
  incomeWallet: number;
  activationWallet: number;
  totalEarning: number;
  totalStaked: number;
  levelEarning: number;
  levelEarningsBreakdown: LevelEarningsBreakdown;
  slvBalance: number;
  payouts: PayoutRecord[];
  withdrawals: WithdrawalRecord[];
  transactions: TransactionRecord[];
  activeStakes: ActiveStake[];
  walletAddresses: SavedWalletAddress[];
  supportTickets: SupportTicket[];
  referrals: ReferralMember[];
  securityEvents: SecurityEventRecord[];
  kycSubmission: KycSubmission | null;
}

export interface StakingPlan {
  id: string;
  name: string;
  tier: string;
  minAmount: number;
  maxAmount: number;
  dailyYieldPercent: number;
  durationDays: number;
  slvAutoCreditPercent: number;
}

export interface SlvStakingPlan {
  id: string;
  name: string;
  tier: string;
  minSlv: number;
  maxSlv: number;
  dailyYieldPercent: number;
  apyPercent: number;
  durationDays: number;
}

export interface BulkYieldRunSummary {
  ranAt: string;
  scope: 'all-members' | 'member-vaults';
  membersScanned: number;
  membersCredited: number;
  vaultsProcessed: number;
  totalYieldCredited: number;
  totalSlvYieldCredited?: number;
}

export interface AdminMemberMetrics {
  uid: string;
  memberId: string;
  fullName: string;
  email: string;
  roleLabel: string;
  accountStatus: AccountStatus;
  kycStatus: KycStatus;
  referredBy?: string;
  isFrozen?: boolean;
  frozenReason?: string;
  totalStaked: number;
  incomeWallet: number;
  activationWallet: number;
  totalEarning: number;
  levelEarning: number;
  slvBalance: number;
}
