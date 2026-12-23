import React, { useState, useEffect, useCallback, useRef } from 'react';
import { AlertTriangle, CheckCircle2, LogOut, RotateCcw, Snowflake, Wifi } from 'lucide-react';
import {
  EmailAuthProvider,
  User,
  createUserWithEmailAndPassword,
  getRedirectResult,
  linkWithCredential,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  updatePassword,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  documentId,
  DocumentData,
  getCountFromServer,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  QueryDocumentSnapshot,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AccountStatus,
  ActiveStake,
  AdminDepositRecord,
  AdminMemberMetrics,
  AdminSupportTicket,
  AdminWithdrawalRecord,
  BulkYieldRunSummary,
  KycSubmission,
  MemberProfile,
  MemberState,
  NavSectionId,
  PayoutRecord,
  PublicInquiryRecord,
  ReferralCommissionRecord,
  ReferralMember,
  SavedWalletAddress,
  SecurityConfigState,
  SecurityEventRecord,
  SlvStakingPlan,
  StakingPlan,
  SupportTicket,
  TransactionRecord,
  WithdrawalRecord,
  WithdrawalVerificationInput,
} from './types/dashboard';
import {
  ADMIN_OWNER_EMAIL,
  INITIAL_LEVEL_BREAKDOWN,
  INITIAL_MEMBER_STATE,
  LEVEL_COMMISSION_TIERS,
  isSlvStakePlan,
} from './data/initialState';
import {
  auth,
  db,
  FIREBASE_RUNTIME_CONFIG,
  FirebaseDiagnosticResult,
  googleProvider,
  handleFirestoreError,
  OperationType,
  runFirebaseDiagnostic,
} from './firebase';
import { addToBreakdown, normalizeBreakdown } from './utils/commissions';
import {
  generatePinSalt,
  hashWithdrawalPin,
  verifyTotpToken,
  verifyWithdrawalPin,
} from './utils/totp';
import { getEffectiveVipPerks, getVipMilestone } from './utils/vipMilestones';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import {
  AuthGateView,
  EmailAuthPayload,
  EmailVerificationGate,
} from './components/AuthGateView';
import { DashboardView } from './components/views/DashboardView';
import { CustomerPortalView } from './components/views/CustomerPortalView';
import { CryptoGatewayView } from './components/views/CryptoGatewayView';
import { SdVaultsPortal } from './components/views/SdVaultsPortal';
import {
  DepositView,
  StakingView,
  TransactionsView,
  TransferView,
  WithdrawalsView,
} from './components/views/WalletViews';
import {
  DirectReferralsView,
  DownloadsView,
  LevelEarningsView,
  ProfileView,
  SecurityView,
  SupportTicketsView,
  WalletAddressView,
} from './components/views/NetworkAndAccountViews';
import { KycSubmitPayload, KycVerificationView } from './components/views/KycVerificationView';
import { AdminConsoleView } from './components/views/AdminConsoleView';
import { LiveMarketsView } from './components/LiveStockMarketPanel';
import { GeminiChatView } from './components/views/GeminiChatView';
import { NetworkTreeChart } from './components/NetworkTreeChart';
import { ActivateIdModal } from './components/ActivateIdModal';
import { QuickDepositModal } from './components/QuickDepositModal';
import { CelebrationConfetti, CelebrationEvent } from './components/CelebrationConfetti';
import {
  AdminPortalAccessDenied,
  AdminPortalAuthGate,
  AdminPortalShell,
} from './components/AdminPortalShell';

type PortalRoute = 'public' | 'login' | 'member' | 'admin';

function resolveInitialPortalRoute(): PortalRoute {
  if (typeof window === 'undefined') return 'public';
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(window.location.search);
  const refParam = (params.get('ref') || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (path === '/admin' || path.startsWith('/admin/')) return 'admin';
  if (path === '/login' || path === '/register' || (refParam.length >= 4 && refParam.length <= 32)) {
    return 'login';
  }
  if (path === '/member' || path.startsWith('/member/') || path === '/dashboard') {
    return 'member';
  }
  return 'public';
}

const SECTION_TITLES: Record<NavSectionId, string> = {
  dashboard: 'Member Dashboard',
  'customer-portal': 'Customer Portal',
  staking: 'Staking Vaults',
  'live-markets': 'Live Crypto & Stock Market',
  'ai-advisor': 'Gemini Multi-Turn Advisor',
  deposit: 'Deposit Funds',
  'crypto-gateway': 'Crypto Payment Gateway',
  withdrawals: 'Withdrawals',
  transfer: 'Wallet Transfer',
  transactions: 'Transactions',
  'direct-referrals': 'Direct Referrals',
  'level-earnings': 'Level Earnings',
  'network-tree': 'Network Hierarchy Tree',
  profile: 'Member Profile',
  kyc: 'KYC & Compliance Verification',
  'wallet-address': 'Wallet Address',
  security: 'Security Settings',
  'support-tickets': 'Support Tickets',
  downloads: 'Downloads & Resources',
  admin: 'Admin Operations Console',
};

const MEMBER_PAGE_SIZE = 25;
const MEMBER_SMALL_SUB_LIMIT = 50;
const ADMIN_QUEUE_PAGE_SIZE = 25;
const ADMIN_MEMBERS_PAGE_SIZE = 50;

const formatDateShort = () =>
  new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });

const buildMemberIdFromUid = (uid: string): string => {
  const cleaned = uid.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return (cleaned.slice(0, 6) || 'SV1001').padEnd(6, '8');
};

const extractAuthErrorCode = (err: unknown): string | null => {
  if (err && typeof err === 'object' && 'code' in err && typeof (err as { code: unknown }).code === 'string') {
    return (err as { code: string }).code;
  }
  const raw = err instanceof Error ? err.message : String(err);
  const match = /\((auth\/[a-z0-9-]+)\)/i.exec(raw);
  return match ? match[1] : null;
};

const mapAuthErrorMessage = (err: unknown): string => {
  const code = extractAuthErrorCode(err);
  const raw = err instanceof Error ? err.message : String(err);
  const hostname = typeof window !== 'undefined' ? window.location.hostname : 'this host';

  if (code === 'auth/operation-not-allowed' || raw.includes('auth/operation-not-allowed')) {
    return `This sign-in provider is disabled in Firebase Console (${FIREBASE_RUNTIME_CONFIG.projectId}). Enable Email/Password under Authentication -> Sign-in method, or use Google Sign-In below.`;
  }
  if (code === 'auth/unauthorized-domain' || raw.includes('auth/unauthorized-domain')) {
    return `Unauthorized domain "${hostname}". Add "${hostname}" in Firebase Console -> Authentication -> Settings -> Authorized domains to allow login from this app or native wrapper.`;
  }
  if (
    code === 'auth/popup-blocked' ||
    code === 'auth/cancelled-popup-request' ||
    code === 'auth/operation-not-supported-in-this-environment'
  ) {
    return 'Sign-in popup was blocked or is unsupported in this browser/WebView. Use "Retry Google Sign-In via Full-Page Redirect" below or sign in with Email & Password.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Google sign-in popup was closed before finishing. Try again or use Redirect mode if your device blocks popups.';
  }
  if (code === 'auth/web-storage-unsupported') {
    return 'Browser/WebView storage is blocked. Enable DOM Storage & Cookies in your native WebView settings and try again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network request to Firebase failed. Check internet connectivity, SSL certificates, or firewall rules.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many login attempts from this device. Wait a moment or reset your password.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }
  if (code === 'auth/user-not-found') {
    return 'No account found with this email. Switch to Create Account to register.';
  }
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
    return 'Invalid email or password. Please try again or reset your password.';
  }
  if (raw.includes('auth/email-already-in-use')) {
    return 'An account with this email already exists. Switch to Sign In to continue.';
  }
  if (raw.includes('auth/weak-password')) {
    return 'Password should be at least 6 characters long.';
  }
  return err instanceof Error ? err.message : 'Unable to complete authentication.';
};

const parseFirestoreLoadError = (err: unknown): { title: string; detail: string; raw: string } => {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw) as { error?: string; operationType?: string; path?: string | null };
    const inner = parsed.error || raw;
    const lower = inner.toLowerCase();
    if (lower.includes('quota')) {
      return {
        title: 'Firestore Daily Quota Exceeded',
        detail: 'Free-tier daily quota has been reached. Quota resets at midnight Pacific Time.',
        raw: `${parsed.operationType || 'read'} @ ${parsed.path || 'unknown'}: ${inner}`,
      };
    }
    if (lower.includes('permission') || lower.includes('insufficient')) {
      return {
        title: 'Firestore Permission Denied',
        detail: `Access was denied at "${parsed.path || 'unknown'}" (${parsed.operationType || 'operation'}). Verify your email is verified and security rules are deployed.`,
        raw: inner,
      };
    }
    if (lower.includes('offline') || lower.includes('unavailable')) {
      return {
        title: 'Firestore Connection Unavailable',
        detail: 'Unable to reach Cloud Firestore. Check your device network connection and retry.',
        raw: inner,
      };
    }
    return {
      title: 'Firebase Data Load Error',
      detail: inner,
      raw: `${parsed.operationType || 'read'} @ ${parsed.path || 'unknown'}`,
    };
  } catch {
    return {
      title: 'Firebase Connection Error',
      detail: raw,
      raw,
    };
  }
};

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [, setAuthSyncVersion] = useState(0);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authErrorCode, setAuthErrorCode] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [dataLoading, setDataLoading] = useState(false);
  const [vaultLoadError, setVaultLoadError] = useState<{
    title: string;
    detail: string;
    raw: string;
  } | null>(null);
  const [recoveryDiag, setRecoveryDiag] = useState<FirebaseDiagnosticResult | null>(null);
  const pendingReferralRef = useRef<string>('');
  const pendingNameRef = useRef<string>('');
  const pendingLoginProviderRef = useRef<string | null>(null);

  const [state, setState] = useState<MemberState>(INITIAL_MEMBER_STATE);
  const [securityConfig, setSecurityConfig] = useState<SecurityConfigState>({
    totpEnabled: false,
    hasWithdrawalPin: false,
  });
  const [activeSection, setActiveSection] = useState<NavSectionId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activateModalOpen, setActivateModalOpen] = useState(false);
  const [quickDepositModalOpen, setQuickDepositModalOpen] = useState(false);
  const [portalRoute, setPortalRoute] = useState<PortalRoute>(resolveInitialPortalRoute);
  const [toast, setToast] = useState<string | null>(null);

  const navigatePortal = useCallback((next: PortalRoute) => {
    setPortalRoute(next);
    if (typeof window !== 'undefined') {
      const targetPath =
        next === 'admin'
          ? '/admin'
          : next === 'login'
          ? '/login'
          : next === 'member'
          ? '/member'
          : '/';
      if (window.location.pathname !== targetPath) {
        window.history.pushState({ portalRoute: next }, '', targetPath);
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      setPortalRoute(resolveInitialPortalRoute());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleSelectMemberSection = useCallback(
    (section: NavSectionId) => {
      if (section === 'admin') {
        navigatePortal('admin');
        return;
      }
      setActiveSection(section);
    },
    [navigatePortal]
  );

  const [celebration, setCelebration] = useState<CelebrationEvent | null>(null);

  // Admin queues state (strictly loaded only for verified owner admin)
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminWithdrawals, setAdminWithdrawals] = useState<AdminWithdrawalRecord[]>([]);
  const [adminDeposits, setAdminDeposits] = useState<AdminDepositRecord[]>([]);
  const [adminKycList, setAdminKycList] = useState<KycSubmission[]>([]);
  const [adminTickets, setAdminTickets] = useState<AdminSupportTicket[]>([]);
  const [publicInquiries, setPublicInquiries] = useState<PublicInquiryRecord[]>([]);
  const [adminMembers, setAdminMembers] = useState<AdminMemberMetrics[]>([]);
  const [adminCounts, setAdminCounts] = useState<{
    pendingWithdrawals: number;
    pendingDeposits: number;
    pendingKyc: number;
    openTickets: number;
    newInquiries: number;
    totalMembers: number;
  }>({
    pendingWithdrawals: 0,
    pendingDeposits: 0,
    pendingKyc: 0,
    openTickets: 0,
    newInquiries: 0,
    totalMembers: 0,
  });
  const [adminHasMore, setAdminHasMore] = useState({
    withdrawals: false,
    deposits: false,
    kyc: false,
    tickets: false,
    inquiries: false,
    members: false,
  });
  const [adminLoadingMore, setAdminLoadingMore] = useState({
    withdrawals: false,
    deposits: false,
    kyc: false,
    tickets: false,
    inquiries: false,
    members: false,
  });
  const adminCursorsRef = useRef<{
    withdrawals: QueryDocumentSnapshot<DocumentData> | null;
    deposits: QueryDocumentSnapshot<DocumentData> | null;
    kyc: QueryDocumentSnapshot<DocumentData> | null;
    tickets: QueryDocumentSnapshot<DocumentData> | null;
    inquiries: QueryDocumentSnapshot<DocumentData> | null;
    members: QueryDocumentSnapshot<DocumentData> | null;
  }>({
    withdrawals: null,
    deposits: null,
    kyc: null,
    tickets: null,
    inquiries: null,
    members: null,
  });

  // Member cursor pagination state
  const memberCursorsRef = useRef<Record<string, QueryDocumentSnapshot<DocumentData> | null>>({});
  const [hasMoreTransactions, setHasMoreTransactions] = useState(false);
  const [loadingMoreTransactions, setLoadingMoreTransactions] = useState(false);
  const [hasMoreReferrals, setHasMoreReferrals] = useState(false);
  const [loadingMoreReferrals, setLoadingMoreReferrals] = useState(false);

  const isAdmin = Boolean(
    firebaseUser?.emailVerified &&
      firebaseUser?.email?.toLowerCase() === ADMIN_OWNER_EMAIL.toLowerCase()
  );

  const showToast = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  const logSecurityEvent = useCallback(
    async (uid: string, action: string, detail: string, provider: string) => {
      const evId = `sec-${Date.now()}`;
      const record: SecurityEventRecord = {
        id: evId,
        action: action.slice(0, 80),
        detail: detail.slice(0, 240),
        provider: provider.slice(0, 60),
        date: formatDateShort(),
      };
      try {
        await setDoc(doc(db, 'users', uid, 'securityEvents', evId), {
          ownerId: uid,
          action: record.action,
          detail: record.detail,
          provider: record.provider,
          date: record.date,
          createdAt: serverTimestamp(),
        });
        setState((prev) => ({
          ...prev,
          securityEvents: [record, ...prev.securityEvents],
        }));
      } catch {
        // Non-blocking audit write
      }
    },
    []
  );

  interface ResolvedAncestor {
    level: number;
    ownerUid: string;
    memberId: string;
    parentMemberId: string;
  }

  const resolveUplineChain = useCallback(
    async (startCode: string, selfUid: string): Promise<ResolvedAncestor[]> => {
      const chain: ResolvedAncestor[] = [];
      const visitedUids = new Set<string>([selfUid]);
      let nextCode = startCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

      for (let level = 1; level <= 5 && nextCode.length >= 4; level += 1) {
        const snap = await getDoc(doc(db, 'referralCodes', nextCode));
        if (!snap.exists()) break;
        const data = snap.data() as {
          ownerUid?: string;
          memberId?: string;
          uplineMemberId?: string;
        };
        const ownerUid = String(data.ownerUid || '');
        const resolvedMemberId = String(data.memberId || nextCode);
        if (!ownerUid || visitedUids.has(ownerUid)) break;
        visitedUids.add(ownerUid);

        const parentCode = String(data.uplineMemberId || '');
        chain.push({
          level,
          ownerUid,
          memberId: resolvedMemberId,
          parentMemberId: parentCode || resolvedMemberId,
        });
        nextCode = parentCode;
      }
      return chain;
    },
    []
  );

  const ensureReferralCodeRegistration = useCallback(
    async (
      uid: string,
      memberId: string,
      fullName: string,
      preferredSponsor?: string,
      bindUserReferredBy = false
    ) => {
      const codeRef = doc(db, 'referralCodes', memberId);
      const snap = await getDoc(codeRef);
      const cleanSponsor = (preferredSponsor || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

      let resolvedUplineUid = '';
      let resolvedUplineCode = '';
      if (cleanSponsor.length >= 4 && cleanSponsor !== memberId) {
        const sponsorSnap = await getDoc(doc(db, 'referralCodes', cleanSponsor));
        if (sponsorSnap.exists()) {
          const sData = sponsorSnap.data() as { ownerUid?: string; memberId?: string };
          if (sData.ownerUid && sData.ownerUid !== uid) {
            resolvedUplineUid = sData.ownerUid;
            resolvedUplineCode = String(sData.memberId || cleanSponsor);
          }
        }
      }

      const needsCodeCreate = !snap.exists();
      const existingData = snap.exists()
        ? (snap.data() as { uplineUid?: string; uplineMemberId?: string })
        : {};
      const needsCodeUplinePatch =
        snap.exists() && !existingData.uplineUid && Boolean(resolvedUplineUid && resolvedUplineCode);

      if (!needsCodeCreate && !needsCodeUplinePatch && !(bindUserReferredBy && resolvedUplineCode)) {
        return resolvedUplineCode;
      }

      // Pre-read ancestor referral docs in parallel so we commit all writes in one atomic batch.
      const chain =
        resolvedUplineCode && (needsCodeCreate || needsCodeUplinePatch)
          ? await resolveUplineChain(resolvedUplineCode, uid)
          : [];
      const existingRefSnaps = await Promise.all(
        chain.map((anc) => getDoc(doc(db, 'users', anc.ownerUid, 'referrals', uid)))
      );

      const batch = writeBatch(db);
      if (needsCodeCreate) {
        const payload: Record<string, unknown> = {
          ownerUid: uid,
          memberId,
          createdAt: serverTimestamp(),
        };
        if (resolvedUplineUid && resolvedUplineCode) {
          payload.uplineUid = resolvedUplineUid;
          payload.uplineMemberId = resolvedUplineCode;
        }
        batch.set(codeRef, payload);
      } else if (needsCodeUplinePatch) {
        batch.update(codeRef, {
          uplineUid: resolvedUplineUid,
          uplineMemberId: resolvedUplineCode,
        });
      }

      const today = formatDateShort();
      chain.forEach((anc, idx) => {
        if (!existingRefSnaps[idx]?.exists()) {
          const immediateParent =
            anc.level === 1 ? resolvedUplineCode : chain[anc.level - 2]?.memberId || resolvedUplineCode;
          batch.set(doc(db, 'users', anc.ownerUid, 'referrals', uid), {
            ownerId: anc.ownerUid,
            memberId,
            parentMemberId: immediateParent,
            name: fullName.slice(0, 100),
            level: anc.level,
            status: 'Inactive',
            totalStaked: 0,
            commissionGenerated: 0,
            joinedAt: today,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      });

      if (bindUserReferredBy && resolvedUplineCode) {
        batch.update(doc(db, 'users', uid), {
          referredBy: resolvedUplineCode,
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      return resolvedUplineCode;
    },
    [resolveUplineChain]
  );

  const syncPendingCommissions = useCallback(async (uid: string) => {
    const q = query(
      collection(db, 'users', uid, 'commissions'),
      where('ownerId', '==', uid),
      where('claimed', '==', false),
      orderBy('createdAt', 'desc'),
      orderBy(documentId(), 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    if (snap.empty) return { creditedUsd: 0, count: 0 };

    const userRef = doc(db, 'users', uid);
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) return { creditedUsd: 0, count: 0 };

    const userData = userSnap.data() as Record<string, unknown>;
    let nextIncome = Number(userData.incomeWallet || 0);
    let nextTotalEarning = Number(userData.totalEarning || 0);
    let nextLevelEarning = Number(userData.levelEarning || 0);
    let nextBreakdown = normalizeBreakdown(userData.levelEarningsBreakdown, nextLevelEarning);

    const claims = snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Omit<ReferralCommissionRecord, 'id'>) })
    );
    const uniqueDownlineUids = Array.from(new Set(claims.map((c) => c.fromUid)));
    const refDocs = await Promise.all(
      uniqueDownlineUids.map((duid) => getDoc(doc(db, 'users', uid, 'referrals', duid)))
    );
    const refMap = new Map<string, { totalStaked: number; commissionGenerated: number }>();
    uniqueDownlineUids.forEach((duid, idx) => {
      const rSnap = refDocs[idx];
      if (rSnap?.exists()) {
        const rd = rSnap.data() as Record<string, unknown>;
        refMap.set(duid, {
          totalStaked: Number(rd.totalStaked || 0),
          commissionGenerated: Number(rd.commissionGenerated || 0),
        });
      }
    });

    const batch = writeBatch(db);
    let totalCredited = 0;
    const newPayouts: PayoutRecord[] = [];
    const newTxs: TransactionRecord[] = [];
    const updatedRefSnapshots = new Map<string, { totalStaked: number; commissionGenerated: number }>();

    claims.forEach((c) => {
      const amt = Number(Number(c.commissionAmount || 0).toFixed(2));
      if (amt <= 0) return;
      totalCredited = Number((totalCredited + amt).toFixed(2));
      nextIncome = Number((nextIncome + amt).toFixed(2));
      nextTotalEarning = Number((nextTotalEarning + amt).toFixed(2));
      nextLevelEarning = Number((nextLevelEarning + amt).toFixed(2));
      nextBreakdown = addToBreakdown(nextBreakdown, c.level, amt);

      batch.update(doc(db, 'users', uid, 'commissions', c.id), {
        claimed: true,
        claimedAt: serverTimestamp(),
      });

      const currentRef = updatedRefSnapshots.get(c.fromUid) || refMap.get(c.fromUid);
      if (currentRef) {
        const nextDownlineTotals = {
          totalStaked: Number((currentRef.totalStaked + Number(c.stakeAmount || 0)).toFixed(2)),
          commissionGenerated: Number((currentRef.commissionGenerated + amt).toFixed(2)),
        };
        updatedRefSnapshots.set(c.fromUid, nextDownlineTotals);
        batch.update(doc(db, 'users', uid, 'referrals', c.fromUid), {
          totalStaked: nextDownlineTotals.totalStaked,
          commissionGenerated: nextDownlineTotals.commissionGenerated,
          status: 'Active',
          updatedAt: serverTimestamp(),
        });
      }

      const payId = `pay-comm-${c.id}`;
      const txId = `tx-comm-${c.id}`;
      const pay: PayoutRecord = {
        id: payId,
        type: `Level ${c.level} Commission`,
        amount: amt,
        status: 'Completed',
        date: c.date || formatDateShort(),
      };
      const tx: TransactionRecord = {
        id: txId,
        type: 'Payout',
        description: `Level ${c.level} real referral commission from ${c.fromMemberId}`,
        amount: amt,
        currency: 'USD',
        status: 'Completed',
        date: c.date || formatDateShort(),
      };
      newPayouts.push(pay);
      newTxs.push(tx);

      batch.set(doc(db, 'users', uid, 'payouts', payId), {
        ownerId: uid,
        type: pay.type,
        amount: pay.amount,
        status: pay.status,
        date: pay.date,
        createdAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', uid, 'transactions', txId), {
        ownerId: uid,
        type: tx.type,
        description: tx.description,
        amount: tx.amount,
        currency: tx.currency,
        status: tx.status,
        date: tx.date,
        createdAt: serverTimestamp(),
      });
    });

    if (totalCredited <= 0) return { creditedUsd: 0, count: 0 };

    const breakdownDeltas = { l1: 0, l2: 0, l3: 0, l4: 0, l5: 0 };
    claims.forEach((c) => {
      const amt = Number(Number(c.commissionAmount || 0).toFixed(2));
      if (amt <= 0) return;
      const lvlKey = `l${Math.min(5, Math.max(1, c.level))}` as keyof typeof breakdownDeltas;
      breakdownDeltas[lvlKey] = Number((breakdownDeltas[lvlKey] + amt).toFixed(2));
    });
    const rawBreakdown = userData.levelEarningsBreakdown as Record<string, unknown> | undefined;
    const hasFullBreakdownMap = Boolean(
      rawBreakdown &&
        typeof rawBreakdown === 'object' &&
        ['l1', 'l2', 'l3', 'l4', 'l5'].every((k) => typeof rawBreakdown[k] === 'number')
    );

    const userPatch: Record<string, unknown> = {
      incomeWallet: increment(totalCredited),
      totalEarning: increment(totalCredited),
      levelEarning: increment(totalCredited),
      updatedAt: serverTimestamp(),
    };
    if (hasFullBreakdownMap) {
      (['l1', 'l2', 'l3', 'l4', 'l5'] as const).forEach((k) => {
        if (breakdownDeltas[k] > 0) {
          userPatch[`levelEarningsBreakdown.${k}`] = increment(breakdownDeltas[k]);
        }
      });
    } else {
      userPatch.levelEarningsBreakdown = nextBreakdown;
    }
    batch.update(userRef, userPatch);
    await batch.commit();

    setState((prev) => ({
      ...prev,
      incomeWallet: nextIncome,
      totalEarning: nextTotalEarning,
      levelEarning: nextLevelEarning,
      levelEarningsBreakdown: nextBreakdown,
      referrals: prev.referrals.map((r) => {
        const updated = updatedRefSnapshots.get(r.id);
        return updated
          ? {
              ...r,
              totalStaked: updated.totalStaked,
              commissionGenerated: updated.commissionGenerated,
              status: 'Active',
            }
          : r;
      }),
      payouts: [...newPayouts, ...prev.payouts],
      transactions: [...newTxs, ...prev.transactions],
    }));

    return { creditedUsd: totalCredited, count: newPayouts.length };
  }, []);

  const loadMemberData = useCallback(async (user: User) => {
    const uid = user.uid;
    const userDocPath = `users/${uid}`;
    setDataLoading(true);
    setVaultLoadError(null);
    try {
      const userRef = doc(db, 'users', uid);
      let userSnap;
      try {
        userSnap = await getDoc(userRef);
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, userDocPath);
      }

      let baseProfile: MemberProfile;
      let accountStatus: 'Inactive' | 'Active' = 'Inactive';
      let kycStatus: MemberState['kycStatus'] = 'Unverified';
      let kycTier = 'Tier 0 — Unverified';
      let kycNote = '';
      let referredBy = '';
      let isFrozen = false;
      let frozenReason = '';
      let incomeWallet = 0;
      let activationWallet = 0;
      let totalEarning = 0;
      let totalStaked = 0;
      let levelEarning = 0;
      let levelEarningsBreakdown = { ...INITIAL_LEVEL_BREAKDOWN };
      let slvBalance = 0;

      if (!userSnap.exists()) {
        const displayName = (
          pendingNameRef.current ||
          user.displayName ||
          user.email?.split('@')[0] ||
          'SOLIS MEMBER'
        )
          .toUpperCase()
          .slice(0, 100);
        pendingNameRef.current = '';
        const memberId = buildMemberIdFromUid(uid);
        const urlRefCode =
          typeof window !== 'undefined'
            ? (new URLSearchParams(window.location.search).get('ref') || '')
                .trim()
                .toUpperCase()
                .replace(/[^A-Z0-9]/g, '')
            : '';
        const rawRef = (pendingReferralRef.current || urlRefCode).trim().toUpperCase().slice(0, 32);
        pendingReferralRef.current = '';

        let validatedSponsor = '';
        if (rawRef.length >= 4 && rawRef !== memberId) {
          try {
            const refLookup = await getDoc(doc(db, 'referralCodes', rawRef));
            if (refLookup.exists()) {
              const rData = refLookup.data() as { ownerUid?: string; memberId?: string };
              if (rData.ownerUid && rData.ownerUid !== uid) {
                validatedSponsor = String(rData.memberId || rawRef);
              }
            }
          } catch {
            // Non-blocking lookup
          }
        }
        referredBy = validatedSponsor;

        const newUserPayload: Record<string, unknown> = {
          uid,
          memberId,
          fullName: displayName,
          roleLabel:
            user.email?.toLowerCase() === ADMIN_OWNER_EMAIL.toLowerCase()
              ? 'Vault Owner & Admin'
              : 'Solis Vault Member',
          email: user.email || '',
          phone: '',
          country: '',
          twoFactorEnabled: false,
          accountStatus: 'Inactive',
          kycStatus: 'Unverified',
          kycTier: 'Tier 0 — Unverified',
          kycNote: '',
          isFrozen: false,
          frozenReason: '',
          incomeWallet: 0,
          activationWallet: 0,
          totalEarning: 0,
          totalStaked: 0,
          levelEarning: 0,
          levelEarningsBreakdown: { ...INITIAL_LEVEL_BREAKDOWN },
          slvBalance: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (validatedSponsor) {
          newUserPayload.referredBy = validatedSponsor;
        }

        try {
          await setDoc(userRef, newUserPayload);
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, userDocPath);
        }

        baseProfile = {
          fullName: displayName,
          roleLabel: String(newUserPayload.roleLabel),
          memberId,
          email: user.email || '',
          phone: '',
          country: '',
          twoFactorEnabled: false,
        };
      } else {
        const data = userSnap.data();
        baseProfile = {
          fullName: String(data.fullName || 'SOLIS MEMBER'),
          roleLabel: String(data.roleLabel || 'Solis Vault Member'),
          memberId: String(data.memberId || buildMemberIdFromUid(uid)),
          email: String(data.email || user.email || ''),
          phone: String(data.phone || ''),
          country: String(data.country || ''),
          twoFactorEnabled: Boolean(data.twoFactorEnabled),
        };
        accountStatus = data.accountStatus === 'Active' ? 'Active' : 'Inactive';
        kycStatus =
          data.kycStatus === 'Approved' ||
          data.kycStatus === 'Pending' ||
          data.kycStatus === 'Rejected'
            ? data.kycStatus
            : 'Unverified';
        kycTier = String(
          data.kycTier ||
            (kycStatus === 'Approved'
              ? 'Tier 2 — Verified Member'
              : kycStatus === 'Pending'
              ? 'Tier 1 — Pending Review'
              : 'Tier 0 — Unverified')
        );
        kycNote = String(data.kycNote || '');
        referredBy = String(data.referredBy || '');
        isFrozen = Boolean(data.isFrozen);
        frozenReason = String(data.frozenReason || '');
        incomeWallet = Number(data.incomeWallet || 0);
        activationWallet = Number(data.activationWallet || 0);
        totalEarning = Number(data.totalEarning || 0);
        totalStaked = Number(data.totalStaked || 0);
        levelEarning = Number(data.levelEarning || 0);
        levelEarningsBreakdown = normalizeBreakdown(
          data.levelEarningsBreakdown,
          levelEarning
        );
        slvBalance = Number(data.slvBalance || 0);
      }

      try {
        await ensureReferralCodeRegistration(
          uid,
          baseProfile.memberId,
          baseProfile.fullName,
          referredBy
        );
      } catch {
        // Non-blocking referral lookup backfill
      }

      const fetchSub = async <T,>(
        subName: string,
        orderField: 'createdAt' | 'createdAtTs',
        pageSize: number
      ): Promise<{ items: T[]; hasMore: boolean }> => {
        const subPath = `users/${uid}/${subName}`;
        try {
          const q = query(
            collection(db, 'users', uid, subName),
            where('ownerId', '==', uid),
            orderBy(orderField, 'desc'),
            orderBy(documentId(), 'desc'),
            limit(pageSize)
          );
          const snap = await getDocs(q);
          memberCursorsRef.current[subName] =
            snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
          return {
            items: snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as T),
            hasMore: snap.docs.length === pageSize,
          };
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, subPath);
        }
      };

      const fetchKyc = async (): Promise<KycSubmission | null> => {
        const kycPath = `kycSubmissions/${uid}`;
        try {
          const snap = await getDoc(doc(db, 'kycSubmissions', uid));
          if (!snap.exists()) return null;
          return { id: snap.id, ...(snap.data() as Omit<KycSubmission, 'id'>) };
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, kycPath);
        }
      };

      const fetchSecurityConfig = async (): Promise<SecurityConfigState> => {
        try {
          const snap = await getDoc(doc(db, 'users', uid, 'securitySettings', 'config'));
          if (!snap.exists()) {
            return { totpEnabled: baseProfile.twoFactorEnabled, hasWithdrawalPin: false };
          }
          const sd = snap.data() as Record<string, unknown>;
          return {
            totpEnabled: Boolean(sd.totpEnabled),
            hasWithdrawalPin: Boolean(sd.withdrawalPinHash && sd.withdrawalPinSalt),
          };
        } catch {
          return { totpEnabled: baseProfile.twoFactorEnabled, hasWithdrawalPin: false };
        }
      };

      const [
        transactionsRes,
        payoutsRes,
        withdrawalsRes,
        activeStakesRes,
        walletAddressesRes,
        supportTicketsRes,
        referralsRes,
        securityEventsRes,
        kycSubmission,
        secCfg,
      ] = await Promise.all([
        fetchSub<TransactionRecord>('transactions', 'createdAt', MEMBER_PAGE_SIZE),
        fetchSub<PayoutRecord>('payouts', 'createdAt', MEMBER_PAGE_SIZE),
        fetchSub<WithdrawalRecord>('withdrawals', 'createdAt', MEMBER_PAGE_SIZE),
        fetchSub<ActiveStake>('stakes', 'createdAt', MEMBER_SMALL_SUB_LIMIT),
        fetchSub<SavedWalletAddress>('walletAddresses', 'createdAt', MEMBER_SMALL_SUB_LIMIT),
        fetchSub<SupportTicket>('supportTickets', 'createdAtTs', MEMBER_PAGE_SIZE),
        fetchSub<ReferralMember>('referrals', 'createdAt', MEMBER_PAGE_SIZE),
        fetchSub<SecurityEventRecord>('securityEvents', 'createdAt', MEMBER_PAGE_SIZE),
        fetchKyc(),
        fetchSecurityConfig(),
      ]);

      setHasMoreTransactions(transactionsRes.hasMore);
      setHasMoreReferrals(referralsRes.hasMore);
      setSecurityConfig(secCfg);

      setState({
        profile: baseProfile,
        accountStatus,
        kycStatus,
        kycTier,
        kycNote,
        referredBy,
        isFrozen,
        frozenReason,
        incomeWallet,
        activationWallet,
        totalEarning,
        totalStaked,
        levelEarning,
        levelEarningsBreakdown,
        slvBalance,
        transactions: transactionsRes.items,
        payouts: payoutsRes.items,
        withdrawals: withdrawalsRes.items,
        activeStakes: activeStakesRes.items,
        walletAddresses: walletAddressesRes.items,
        supportTickets: supportTicketsRes.items,
        referrals: referralsRes.items,
        securityEvents: securityEventsRes.items,
        kycSubmission,
      });

      try {
        const synced = await syncPendingCommissions(uid);
        if (synced.creditedUsd > 0) {
          showToast(
            `Synced +$${synced.creditedUsd.toFixed(2)} in real referral commission(s).`
          );
        }
      } catch {
        // Non-blocking commission claim sync
      }

      if (pendingLoginProviderRef.current) {
        const provider = pendingLoginProviderRef.current;
        pendingLoginProviderRef.current = null;
        await logSecurityEvent(
          uid,
          'Authenticated Session',
          `Signed in to Solis Vault CRM (${user.email || baseProfile.email})`,
          provider
        );
      }
    } finally {
      setDataLoading(false);
    }
  }, [ensureReferralCodeRegistration, logSecurityEvent, showToast, syncPendingCommissions]);

  const handleLoadMoreTransactions = useCallback(async () => {
    if (!firebaseUser || !hasMoreTransactions || loadingMoreTransactions) return;
    const cursor = memberCursorsRef.current.transactions;
    if (!cursor) {
      setHasMoreTransactions(false);
      return;
    }
    const uid = firebaseUser.uid;
    setLoadingMoreTransactions(true);
    try {
      const snap = await getDocs(
        query(
          collection(db, 'users', uid, 'transactions'),
          where('ownerId', '==', uid),
          orderBy('createdAt', 'desc'),
          orderBy(documentId(), 'desc'),
          startAfter(cursor),
          limit(MEMBER_PAGE_SIZE)
        )
      );
      memberCursorsRef.current.transactions =
        snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
      setHasMoreTransactions(snap.docs.length === MEMBER_PAGE_SIZE);
      if (!snap.empty) {
        const nextItems = snap.docs.map(
          (d) => ({ id: d.id, ...(d.data() as Omit<TransactionRecord, 'id'>) }) as TransactionRecord
        );
        setState((prev) => {
          const seen = new Set(prev.transactions.map((t) => t.id));
          return {
            ...prev,
            transactions: [...prev.transactions, ...nextItems.filter((t) => !seen.has(t.id))],
          };
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `users/${uid}/transactions`);
    } finally {
      setLoadingMoreTransactions(false);
    }
  }, [firebaseUser, hasMoreTransactions, loadingMoreTransactions]);

  const handleLoadMoreReferrals = useCallback(async () => {
    if (!firebaseUser || !hasMoreReferrals || loadingMoreReferrals) return;
    const cursor = memberCursorsRef.current.referrals;
    if (!cursor) {
      setHasMoreReferrals(false);
      return;
    }
    const uid = firebaseUser.uid;
    setLoadingMoreReferrals(true);
    try {
      const snap = await getDocs(
        query(
          collection(db, 'users', uid, 'referrals'),
          where('ownerId', '==', uid),
          orderBy('createdAt', 'desc'),
          orderBy(documentId(), 'desc'),
          startAfter(cursor),
          limit(MEMBER_PAGE_SIZE)
        )
      );
      memberCursorsRef.current.referrals =
        snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
      setHasMoreReferrals(snap.docs.length === MEMBER_PAGE_SIZE);
      if (!snap.empty) {
        const nextItems = snap.docs.map(
          (d) => ({ id: d.id, ...(d.data() as Omit<ReferralMember, 'id'>) }) as ReferralMember
        );
        setState((prev) => {
          const seen = new Set(prev.referrals.map((r) => r.id));
          return {
            ...prev,
            referrals: [...prev.referrals, ...nextItems.filter((r) => !seen.has(r.id))],
          };
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `users/${uid}/referrals`);
    } finally {
      setLoadingMoreReferrals(false);
    }
  }, [firebaseUser, hasMoreReferrals, loadingMoreReferrals]);

  const mapAdminMemberDoc = (d: QueryDocumentSnapshot<DocumentData>): AdminMemberMetrics => {
    const data = d.data() as Record<string, unknown>;
    return {
      uid: d.id,
      memberId: String(data.memberId || d.id.slice(0, 6).toUpperCase()),
      fullName: String(data.fullName || 'Solis Member'),
      email: String(data.email || ''),
      roleLabel: String(data.roleLabel || 'Solis Vault Member'),
      accountStatus: data.accountStatus === 'Active' ? 'Active' : 'Inactive',
      kycStatus:
        data.kycStatus === 'Approved' ||
        data.kycStatus === 'Pending' ||
        data.kycStatus === 'Rejected'
          ? data.kycStatus
          : 'Unverified',
      referredBy: String(data.referredBy || ''),
      isFrozen: Boolean(data.isFrozen),
      frozenReason: String(data.frozenReason || ''),
      totalStaked: Number(data.totalStaked || 0),
      incomeWallet: Number(data.incomeWallet || 0),
      activationWallet: Number(data.activationWallet || 0),
      totalEarning: Number(data.totalEarning || 0),
      levelEarning: Number(data.levelEarning || 0),
      slvBalance: Number(data.slvBalance || 0),
    };
  };

  const loadAdminQueues = useCallback(async () => {
    if (!isAdmin) return;
    setAdminLoading(true);
    try {
      const [
        wdSnap,
        depSnap,
        kycSnap,
        tkSnap,
        inqSnap,
        usersSnap,
        pendingWdCount,
        pendingDepCount,
        pendingKycCount,
        openTkCount,
        newInqCount,
        totalUsersCount,
      ] = await Promise.all([
        getDocs(
          query(
            collection(db, 'adminWithdrawals'),
            orderBy('createdAt', 'desc'),
            orderBy(documentId(), 'desc'),
            limit(ADMIN_QUEUE_PAGE_SIZE)
          )
        ),
        getDocs(
          query(
            collection(db, 'adminDeposits'),
            orderBy('createdAt', 'desc'),
            limit(ADMIN_QUEUE_PAGE_SIZE)
          )
        ).catch(() => null),
        getDocs(
          query(
            collection(db, 'kycSubmissions'),
            orderBy('updatedAt', 'desc'),
            orderBy(documentId(), 'desc'),
            limit(ADMIN_QUEUE_PAGE_SIZE)
          )
        ),
        getDocs(
          query(
            collection(db, 'adminTickets'),
            orderBy('createdAtTs', 'desc'),
            orderBy(documentId(), 'desc'),
            limit(ADMIN_QUEUE_PAGE_SIZE)
          )
        ),
        getDocs(
          query(
            collection(db, 'publicInquiries'),
            orderBy('createdAt', 'desc'),
            limit(ADMIN_QUEUE_PAGE_SIZE)
          )
        ).catch(() => null),
        getDocs(
          query(
            collection(db, 'users'),
            orderBy('updatedAt', 'desc'),
            orderBy(documentId(), 'desc'),
            limit(ADMIN_MEMBERS_PAGE_SIZE)
          )
        ),
        getCountFromServer(
          query(collection(db, 'adminWithdrawals'), where('status', '==', 'Processing'))
        ).catch(() => null),
        getCountFromServer(
          query(collection(db, 'adminDeposits'), where('status', '==', 'Pending'))
        ).catch(() => null),
        getCountFromServer(
          query(collection(db, 'kycSubmissions'), where('status', '==', 'Pending'))
        ).catch(() => null),
        getCountFromServer(
          query(collection(db, 'adminTickets'), where('status', '==', 'Open'))
        ).catch(() => null),
        getCountFromServer(
          query(collection(db, 'publicInquiries'), where('status', '==', 'New'))
        ).catch(() => null),
        getCountFromServer(collection(db, 'users')).catch(() => null),
      ]);

      adminCursorsRef.current = {
        withdrawals: wdSnap.docs.length > 0 ? wdSnap.docs[wdSnap.docs.length - 1] : null,
        deposits:
          depSnap && depSnap.docs.length > 0 ? depSnap.docs[depSnap.docs.length - 1] : null,
        kyc: kycSnap.docs.length > 0 ? kycSnap.docs[kycSnap.docs.length - 1] : null,
        tickets: tkSnap.docs.length > 0 ? tkSnap.docs[tkSnap.docs.length - 1] : null,
        inquiries:
          inqSnap && inqSnap.docs.length > 0 ? inqSnap.docs[inqSnap.docs.length - 1] : null,
        members: usersSnap.docs.length > 0 ? usersSnap.docs[usersSnap.docs.length - 1] : null,
      };
      setAdminHasMore({
        withdrawals: wdSnap.docs.length === ADMIN_QUEUE_PAGE_SIZE,
        deposits: Boolean(depSnap && depSnap.docs.length === ADMIN_QUEUE_PAGE_SIZE),
        kyc: kycSnap.docs.length === ADMIN_QUEUE_PAGE_SIZE,
        tickets: tkSnap.docs.length === ADMIN_QUEUE_PAGE_SIZE,
        inquiries: Boolean(inqSnap && inqSnap.docs.length === ADMIN_QUEUE_PAGE_SIZE),
        members: usersSnap.docs.length === ADMIN_MEMBERS_PAGE_SIZE,
      });

      const wdItems = wdSnap.docs.map(
        (d) => ({ id: d.id, ...(d.data() as Omit<AdminWithdrawalRecord, 'id'>) })
      );
      const depItems = depSnap
        ? depSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminDepositRecord, 'id'>) }))
        : [];
      const kycItems = kycSnap.docs.map(
        (d) => ({ id: d.id, ...(d.data() as Omit<KycSubmission, 'id'>) })
      );
      const tkItems = tkSnap.docs.map(
        (d) => ({ id: d.id, ...(d.data() as Omit<AdminSupportTicket, 'id'>) })
      );
      const inqItems = inqSnap
        ? inqSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PublicInquiryRecord, 'id'>) }))
        : [];
      const memberItems = usersSnap.docs.map(mapAdminMemberDoc);

      setAdminWithdrawals(wdItems);
      setAdminDeposits(depItems);
      setAdminKycList(kycItems);
      setAdminTickets(tkItems);
      setPublicInquiries(inqItems);
      setAdminMembers(memberItems);
      setAdminCounts({
        pendingWithdrawals:
          pendingWdCount?.data().count ??
          wdItems.filter((w) => w.status === 'Pending' || w.status === 'Processing').length,
        pendingDeposits:
          pendingDepCount?.data().count ?? depItems.filter((d) => d.status === 'Pending').length,
        pendingKyc:
          pendingKycCount?.data().count ?? kycItems.filter((k) => k.status === 'Pending').length,
        openTickets:
          openTkCount?.data().count ?? tkItems.filter((t) => t.status !== 'Resolved').length,
        newInquiries:
          newInqCount?.data().count ?? inqItems.filter((q) => q.status === 'New').length,
        totalMembers: totalUsersCount?.data().count ?? memberItems.length,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'adminQueues');
    } finally {
      setAdminLoading(false);
    }
  }, [isAdmin]);

  const handleLoadMoreAdminQueue = useCallback(
    async (queue: 'withdrawals' | 'deposits' | 'kyc' | 'tickets' | 'inquiries' | 'members') => {
      if (!isAdmin || !adminHasMore[queue] || adminLoadingMore[queue]) return;
      const cursor = adminCursorsRef.current[queue];
      if (!cursor) {
        setAdminHasMore((prev) => ({ ...prev, [queue]: false }));
        return;
      }
      setAdminLoadingMore((prev) => ({ ...prev, [queue]: true }));
      try {
        if (queue === 'withdrawals') {
          const snap = await getDocs(
            query(
              collection(db, 'adminWithdrawals'),
              orderBy('createdAt', 'desc'),
              orderBy(documentId(), 'desc'),
              startAfter(cursor),
              limit(ADMIN_QUEUE_PAGE_SIZE)
            )
          );
          adminCursorsRef.current.withdrawals =
            snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
          setAdminHasMore((prev) => ({
            ...prev,
            withdrawals: snap.docs.length === ADMIN_QUEUE_PAGE_SIZE,
          }));
          const next = snap.docs.map(
            (d) => ({ id: d.id, ...(d.data() as Omit<AdminWithdrawalRecord, 'id'>) })
          );
          setAdminWithdrawals((prev) => {
            const seen = new Set(prev.map((x) => x.id));
            return [...prev, ...next.filter((x) => !seen.has(x.id))];
          });
        } else if (queue === 'kyc') {
          const snap = await getDocs(
            query(
              collection(db, 'kycSubmissions'),
              orderBy('updatedAt', 'desc'),
              orderBy(documentId(), 'desc'),
              startAfter(cursor),
              limit(ADMIN_QUEUE_PAGE_SIZE)
            )
          );
          adminCursorsRef.current.kyc =
            snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
          setAdminHasMore((prev) => ({
            ...prev,
            kyc: snap.docs.length === ADMIN_QUEUE_PAGE_SIZE,
          }));
          const next = snap.docs.map(
            (d) => ({ id: d.id, ...(d.data() as Omit<KycSubmission, 'id'>) })
          );
          setAdminKycList((prev) => {
            const seen = new Set(prev.map((x) => x.ownerId));
            return [...prev, ...next.filter((x) => !seen.has(x.ownerId))];
          });
        } else if (queue === 'tickets') {
          const snap = await getDocs(
            query(
              collection(db, 'adminTickets'),
              orderBy('createdAtTs', 'desc'),
              orderBy(documentId(), 'desc'),
              startAfter(cursor),
              limit(ADMIN_QUEUE_PAGE_SIZE)
            )
          );
          adminCursorsRef.current.tickets =
            snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
          setAdminHasMore((prev) => ({
            ...prev,
            tickets: snap.docs.length === ADMIN_QUEUE_PAGE_SIZE,
          }));
          const next = snap.docs.map(
            (d) => ({ id: d.id, ...(d.data() as Omit<AdminSupportTicket, 'id'>) })
          );
          setAdminTickets((prev) => {
            const seen = new Set(prev.map((x) => x.id));
            return [...prev, ...next.filter((x) => !seen.has(x.id))];
          });
        } else if (queue === 'deposits') {
          const snap = await getDocs(
            query(
              collection(db, 'adminDeposits'),
              orderBy('createdAt', 'desc'),
              startAfter(cursor),
              limit(ADMIN_QUEUE_PAGE_SIZE)
            )
          );
          adminCursorsRef.current.deposits =
            snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
          setAdminHasMore((prev) => ({
            ...prev,
            deposits: snap.docs.length === ADMIN_QUEUE_PAGE_SIZE,
          }));
          const next = snap.docs.map(
            (d) => ({ id: d.id, ...(d.data() as Omit<AdminDepositRecord, 'id'>) })
          );
          setAdminDeposits((prev) => {
            const seen = new Set(prev.map((x) => x.id));
            return [...prev, ...next.filter((x) => !seen.has(x.id))];
          });
        } else if (queue === 'inquiries') {
          const snap = await getDocs(
            query(
              collection(db, 'publicInquiries'),
              orderBy('createdAt', 'desc'),
              startAfter(cursor),
              limit(ADMIN_QUEUE_PAGE_SIZE)
            )
          );
          adminCursorsRef.current.inquiries =
            snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
          setAdminHasMore((prev) => ({
            ...prev,
            inquiries: snap.docs.length === ADMIN_QUEUE_PAGE_SIZE,
          }));
          const next = snap.docs.map(
            (d) => ({ id: d.id, ...(d.data() as Omit<PublicInquiryRecord, 'id'>) })
          );
          setPublicInquiries((prev) => {
            const seen = new Set(prev.map((x) => x.id));
            return [...prev, ...next.filter((x) => !seen.has(x.id))];
          });
        } else {
          const snap = await getDocs(
            query(
              collection(db, 'users'),
              orderBy('updatedAt', 'desc'),
              orderBy(documentId(), 'desc'),
              startAfter(cursor),
              limit(ADMIN_MEMBERS_PAGE_SIZE)
            )
          );
          adminCursorsRef.current.members =
            snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null;
          setAdminHasMore((prev) => ({
            ...prev,
            members: snap.docs.length === ADMIN_MEMBERS_PAGE_SIZE,
          }));
          const next = snap.docs.map(mapAdminMemberDoc);
          setAdminMembers((prev) => {
            const seen = new Set(prev.map((x) => x.uid));
            return [...prev, ...next.filter((x) => !seen.has(x.uid))];
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, `adminQueues/${queue}`);
      } finally {
        setAdminLoadingMore((prev) => ({ ...prev, [queue]: false }));
      }
    },
    [adminHasMore, adminLoadingMore, isAdmin]
  );

  useEffect(() => {
    getRedirectResult(auth)
      .then((result) => {
        if (result?.user) {
          pendingLoginProviderRef.current = 'Google OAuth (Redirect)';
          showToast('Signed in to Solis Vault CRM.');
        }
      })
      .catch((err) => {
        setAuthErrorCode(extractAuthErrorCode(err));
        setAuthError(mapAuthErrorMessage(err));
      });
  }, [showToast]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user && user.emailVerified) {
        loadMemberData(user).catch((err) => {
          setVaultLoadError(parseFirestoreLoadError(err));
        });
      } else {
        setVaultLoadError(null);
        setState(INITIAL_MEMBER_STATE);
      }
    });
    return unsubscribe;
  }, [loadMemberData]);

  useEffect(() => {
    if (firebaseUser?.emailVerified && portalRoute === 'login') {
      navigatePortal('member');
    }
  }, [firebaseUser, portalRoute, navigatePortal]);

  useEffect(() => {
    if (portalRoute === 'admin' && isAdmin) {
      loadAdminQueues().catch((err) => {
        showToast(parseFirestoreLoadError(err).title);
      });
    }
  }, [portalRoute, isAdmin, loadAdminQueues, showToast]);

  const handleGoogleSignIn = async (
    mode: 'login' | 'register',
    referralCode?: string,
    useRedirect = false
  ) => {
    setAuthLoading(true);
    setAuthError(null);
    setAuthErrorCode(null);
    setAuthNotice(null);
    if (mode === 'register' && referralCode) {
      pendingReferralRef.current = referralCode;
    }
    try {
      pendingLoginProviderRef.current = useRedirect ? 'Google OAuth (Redirect)' : 'Google OAuth';
      if (useRedirect) {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      await signInWithPopup(auth, googleProvider);
      showToast(mode === 'register' ? 'Member account ready.' : 'Signed in to Solis Vault CRM.');
    } catch (err) {
      pendingLoginProviderRef.current = null;
      setAuthErrorCode(extractAuthErrorCode(err));
      setAuthError(mapAuthErrorMessage(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEmailAuth = async (payload: EmailAuthPayload) => {
    setAuthLoading(true);
    setAuthError(null);
    setAuthErrorCode(null);
    setAuthNotice(null);
    try {
      if (payload.mode === 'register') {
        if (payload.referralCode) pendingReferralRef.current = payload.referralCode;
        if (payload.fullName) pendingNameRef.current = payload.fullName;
        const cred = await createUserWithEmailAndPassword(auth, payload.email, payload.password);
        if (payload.fullName) {
          await updateProfile(cred.user, { displayName: payload.fullName });
        }
        await sendEmailVerification(cred.user);
        showToast('Verification link sent to your email.');
      } else {
        pendingLoginProviderRef.current = 'Email & Password';
        const cred = await signInWithEmailAndPassword(auth, payload.email, payload.password);
        if (cred.user.emailVerified) {
          showToast('Signed in to Solis Vault CRM.');
        } else {
          pendingLoginProviderRef.current = null;
        }
      }
    } catch (err) {
      pendingLoginProviderRef.current = null;
      setAuthErrorCode(extractAuthErrorCode(err));
      setAuthError(mapAuthErrorMessage(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handlePasswordReset = async (email: string) => {
    setAuthLoading(true);
    setAuthError(null);
    setAuthErrorCode(null);
    setAuthNotice(null);
    try {
      await sendPasswordResetEmail(auth, email);
      setAuthNotice(`Password reset link sent to ${email}. Check your inbox.`);
    } catch (err) {
      setAuthErrorCode(extractAuthErrorCode(err));
      setAuthError(mapAuthErrorMessage(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!firebaseUser) return;
    setAuthLoading(true);
    try {
      await sendEmailVerification(firebaseUser);
      showToast('Verification email resent. Check your inbox.');
    } catch (err) {
      showToast(mapAuthErrorMessage(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRefreshVerification = async () => {
    const activeUser = auth.currentUser || firebaseUser;
    if (!activeUser) return;
    setAuthLoading(true);
    try {
      await activeUser.reload();
      const updated = auth.currentUser || activeUser;
      setFirebaseUser(updated);
      setAuthSyncVersion((v) => v + 1);
      if (updated.emailVerified) {
        await updated.getIdToken(true);
        await loadMemberData(updated).catch((err) => {
          setVaultLoadError(parseFirestoreLoadError(err));
        });
        showToast('Email verified! Welcome to Solis Vault CRM.');
      } else {
        showToast('Email not verified yet. Please click the link in your inbox.');
      }
    } catch (err) {
      showToast(mapAuthErrorMessage(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await firebaseSignOut(auth);
      setActiveSection('dashboard');
      setVaultLoadError(null);
      setRecoveryDiag(null);
      setAdminWithdrawals([]);
      setAdminKycList([]);
      setAdminTickets([]);
      showToast('Signed out securely.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-out failed.';
      showToast(msg);
    }
  };

  const handleCopyText = (text: string, label: string) => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    showToast(`${label} copied to clipboard.`);
  };

  const handleActivateId = async (useBalance: boolean) => {
    if (!firebaseUser) return;
    if (state.isFrozen) {
      showToast('Account is currently frozen by compliance.');
      return;
    }
    const uid = firebaseUser.uid;
    const fee = 50;
    const today = formatDateShort();
    const nextActivation = useBalance
      ? Math.max(0, state.activationWallet - fee)
      : state.activationWallet;
    const txId = `tx-${Date.now()}`;
    const newTx: TransactionRecord = {
      id: txId,
      type: 'Activation',
      description: useBalance
        ? `Member ID ${state.profile.memberId} activated ($50.00)`
        : `Member ID ${state.profile.memberId} activated (Demo)`,
      amount: useBalance ? fee : 0,
      currency: 'USD',
      status: 'Completed',
      date: today,
    };

    try {
      const batch = writeBatch(db);
      const userActivatePatch: Record<string, unknown> = {
        accountStatus: 'Active',
        updatedAt: serverTimestamp(),
      };
      if (useBalance) {
        userActivatePatch.activationWallet = increment(-fee);
      }
      batch.update(doc(db, 'users', uid), userActivatePatch);
      batch.set(doc(db, 'users', uid, 'transactions', txId), {
        ownerId: uid,
        type: newTx.type,
        description: newTx.description,
        amount: newTx.amount,
        currency: newTx.currency,
        status: newTx.status,
        date: newTx.date,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }

    setState((prev) => ({
      ...prev,
      accountStatus: 'Active',
      activationWallet: nextActivation,
      transactions: [newTx, ...prev.transactions],
    }));
    setActivateModalOpen(false);
    setCelebration({
      id: Date.now(),
      kind: 'activation',
      title: 'Account Activated!',
      subtitle: `Member ID ${state.profile.memberId} is now Active across Solis Vault.`,
    });
    showToast(`Member ID ${state.profile.memberId} is now Active.`);
  };

  const handleDeposit = async (
    amount: number,
    networkLabel: string,
    txHash: string,
    onChainMeta?: { verified: boolean; blockNumber: number | null },
    invoiceId?: string
  ): Promise<boolean> => {
    if (!firebaseUser) return false;
    if (state.isFrozen) {
      showToast('Account is currently frozen by compliance.');
      return false;
    }
    const cleanHash = txHash.trim();
    if (
      !Number.isFinite(amount) ||
      amount < 1 ||
      amount > 1_000_000
    ) {
      showToast('Deposit amount must be between $1 and $1,000,000.');
      return false;
    }
    if (cleanHash.length < 16 || cleanHash.length > 128 || !/^[a-zA-Z0-9]+$/.test(cleanHash)) {
      showToast('Provide a valid alphanumeric on-chain transaction hash (16–128 chars).');
      return false;
    }

    const uid = firebaseUser.uid;
    const hashKey = cleanHash.toLowerCase();
    try {
      const existingHash = await getDoc(doc(db, 'txHashRegistry', hashKey));
      if (existingHash.exists()) {
        showToast('This transaction hash has already been submitted.');
        return false;
      }
    } catch {
      // Proceed to atomic batch where security rules still enforce uniqueness
    }

    const today = formatDateShort();
    const depId = `dep-${Date.now()}`;
    const txId = `tx-${depId}`;
    const newTx: TransactionRecord = {
      id: txId,
      type: 'Deposit',
      description: `${networkLabel} deposit pending verification (${cleanHash.slice(0, 10)}...)`,
      amount,
      currency: 'USD',
      status: 'Pending',
      date: today,
      txHash: cleanHash,
    };

    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'txHashRegistry', hashKey), {
        ownerId: uid,
        txHash: cleanHash,
        depositId: depId,
        network: networkLabel.slice(0, 60),
        createdAt: serverTimestamp(),
      });
      const depositPayload: Record<string, unknown> = {
        ownerId: uid,
        memberId: state.profile.memberId,
        memberName: (state.profile.fullName || 'Member').slice(0, 100),
        memberEmail: (state.profile.email || firebaseUser.email || 'unknown@local').slice(0, 160),
        amount,
        network: networkLabel.slice(0, 60),
        txHash: cleanHash,
        status: 'Pending',
        onChainVerified: Boolean(onChainMeta?.verified),
        onChainBlock: onChainMeta?.blockNumber ?? null,
        date: today,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (invoiceId) {
        depositPayload.invoiceId = invoiceId.slice(0, 80);
      }
      batch.set(doc(db, 'adminDeposits', depId), depositPayload);
      batch.set(doc(db, 'users', uid, 'transactions', txId), {
        ownerId: uid,
        type: newTx.type,
        description: newTx.description,
        amount: newTx.amount,
        currency: newTx.currency,
        status: newTx.status,
        date: newTx.date,
        txHash: cleanHash,
        createdAt: serverTimestamp(),
      });
      if (invoiceId) {
        batch.update(doc(db, 'gatewayInvoices', invoiceId), {
          status: 'Submitted',
          txHash: cleanHash,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `adminDeposits/${depId}`);
      showToast('Deposit submission failed. Please ensure the TX hash is unique and valid.');
      return false;
    }

    setState((prev) => ({
      ...prev,
      transactions: [newTx, ...prev.transactions],
    }));
    showToast(`Deposit of $${amount.toFixed(2)} submitted for verification. Funds credit after approval.`);
    return true;
  };

  const handleStake = async (plan: StakingPlan, amount: number) => {
    if (!firebaseUser) return;
    if (state.isFrozen) {
      showToast('Account is frozen by compliance. Staking is disabled.');
      return;
    }
    if (state.kycStatus !== 'Approved') {
      showToast('KYC approval is required before staking.');
      return;
    }
    const uid = firebaseUser.uid;
    const today = formatDateShort();
    const vipPerks = getEffectiveVipPerks(state.totalStaked);
    const boostedDailyRate = Number(
      (plan.dailyYieldPercent + vipPerks.dailyYieldBoostPercent).toFixed(2)
    );
    const slvCredit = amount * (plan.slvAutoCreditPercent / 100);
    const nextActivation = Math.max(0, state.activationWallet - amount);
    const nextTotalStaked = state.totalStaked + amount;
    const nextSlv = state.slvBalance + slvCredit;

    const nowMs = Date.now();
    const stakeId = `stk-${nowMs}`;
    const txStkId = `tx-stk-${nowMs}`;
    const txSlvId = `tx-slv-${nowMs + 1}`;

    const newStake: ActiveStake = {
      id: stakeId,
      planName: plan.name,
      principal: amount,
      dailyRate: boostedDailyRate,
      durationDays: plan.durationDays,
      slvCredited: slvCredit,
      accruedProfit: 0,
      startDate: today,
      status: 'Running',
    };
    const txStake: TransactionRecord = {
      id: txStkId,
      type: 'Staking',
      description: `Allocated to ${plan.name} (Indefinite)`,
      amount,
      currency: 'USD',
      status: 'Completed',
      date: today,
    };
    const txSlv: TransactionRecord = {
      id: txSlvId,
      type: 'SLV Credit',
      description: `0.02% auto-credit from ${plan.name}`,
      amount: slvCredit,
      currency: 'SLV',
      status: 'Completed',
      date: today,
    };

    // Resolve up to 5 real upline accounts before opening the atomic batch
    let uplineAncestors: ResolvedAncestor[] = [];
    try {
      const myCodeSnap = await getDoc(doc(db, 'referralCodes', state.profile.memberId));
      const sponsorCode =
        (myCodeSnap.exists()
          ? String((myCodeSnap.data() as { uplineMemberId?: string }).uplineMemberId || '')
          : '') || state.referredBy || '';
      if (sponsorCode) {
        uplineAncestors = await resolveUplineChain(sponsorCode, uid);
      }
    } catch {
      uplineAncestors = [];
    }

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uid), {
        accountStatus: 'Active',
        activationWallet: nextActivation,
        totalStaked: nextTotalStaked,
        slvBalance: nextSlv,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', uid, 'stakes', stakeId), {
        ownerId: uid,
        planName: newStake.planName,
        principal: newStake.principal,
        dailyRate: newStake.dailyRate,
        durationDays: newStake.durationDays,
        slvCredited: newStake.slvCredited,
        accruedProfit: 0,
        startDate: newStake.startDate,
        status: 'Running',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', uid, 'transactions', txStkId), {
        ownerId: uid,
        type: txStake.type,
        description: txStake.description,
        amount: txStake.amount,
        currency: txStake.currency,
        status: txStake.status,
        date: txStake.date,
        createdAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', uid, 'transactions', txSlvId), {
        ownerId: uid,
        type: txSlv.type,
        description: txSlv.description,
        amount: txSlv.amount,
        currency: txSlv.currency,
        status: txSlv.status,
        date: txSlv.date,
        createdAt: serverTimestamp(),
      });

      for (const anc of uplineAncestors) {
        const tierInfo = LEVEL_COMMISSION_TIERS.find((t) => t.level === anc.level);
        const rate = (tierInfo?.commissionPercent ?? 0) / 100;
        const commAmt = Number((amount * rate).toFixed(2));
        if (commAmt <= 0) continue;
        const commId = `${stakeId}_L${anc.level}`;
        batch.set(doc(db, 'users', anc.ownerUid, 'commissions', commId), {
          ownerId: anc.ownerUid,
          fromUid: uid,
          fromMemberId: state.profile.memberId,
          fromName: state.profile.fullName,
          stakeId,
          level: anc.level,
          stakeAmount: amount,
          commissionAmount: commAmt,
          claimed: false,
          date: today,
          createdAt: serverTimestamp(),
        });
      }

      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }

    setState((prev) => ({
      ...prev,
      accountStatus: 'Active',
      activationWallet: nextActivation,
      totalStaked: nextTotalStaked,
      slvBalance: nextSlv,
      activeStakes: [newStake, ...prev.activeStakes],
      transactions: [txSlv, txStake, ...prev.transactions],
    }));
    const prevVip = getVipMilestone(state.totalStaked);
    const nextVip = getVipMilestone(nextTotalStaked);
    if (nextVip && (!prevVip || nextVip.minVolume > prevVip.minVolume)) {
      setCelebration({
        id: Date.now(),
        kind: 'vip',
        vipTier: nextVip.id,
        title: `${nextVip.label} VIP Milestone Unlocked!`,
        subtitle: `+${nextVip.dailyYieldBoostPercent.toFixed(2)}%/day yield boost & ${nextVip.withdrawalFeePercent.toFixed(2)}% withdrawal fee active.`,
      });
    } else if (state.accountStatus === 'Inactive') {
      setCelebration({
        id: Date.now(),
        kind: 'activation',
        title: 'Account Activated & Staking Live!',
        subtitle: `Member ID ${state.profile.memberId} is now Active.`,
      });
    }

    showToast(
      uplineAncestors.length > 0
        ? `Staked $${amount.toFixed(2)}, auto-credited ${slvCredit.toFixed(4)} SLV & queued ${uplineAncestors.length}-tier referral commission(s).`
        : `Staked $${amount.toFixed(2)} and auto-credited ${slvCredit.toFixed(4)} SLV.`
    );
  };

  const handleStakeSlv = async (plan: SlvStakingPlan, slvAmount: number) => {
    if (!firebaseUser) return;
    if (state.isFrozen) {
      showToast('Account is frozen by compliance. Staking is disabled.');
      return;
    }
    if (state.kycStatus !== 'Approved') {
      showToast('KYC approval is required before staking SLV.');
      return;
    }
    const cleanSlv = Number(slvAmount.toFixed(4));
    if (cleanSlv < plan.minSlv || cleanSlv > plan.maxSlv || cleanSlv > state.slvBalance) {
      showToast('Invalid SLV stake amount or insufficient SLV balance.');
      return;
    }

    const uid = firebaseUser.uid;
    const today = formatDateShort();
    const vipPerks = getEffectiveVipPerks(state.totalStaked);
    const boostedDailyRate = Number(
      (plan.dailyYieldPercent + vipPerks.dailyYieldBoostPercent).toFixed(2)
    );
    const effectiveApy = Number((boostedDailyRate * 365).toFixed(1));
    const nextSlvBalance = Math.max(0, Number((state.slvBalance - cleanSlv).toFixed(4)));

    const nowMs = Date.now();
    const stakeId = `stk-slv-${nowMs}`;
    const txStkId = `tx-stk-slv-${nowMs}`;

    const newStake: ActiveStake = {
      id: stakeId,
      planName: plan.name,
      principal: cleanSlv,
      dailyRate: boostedDailyRate,
      durationDays: plan.durationDays,
      slvCredited: 0,
      accruedProfit: 0,
      startDate: today,
      status: 'Running',
    };
    const txStake: TransactionRecord = {
      id: txStkId,
      type: 'Staking',
      description: `Staked ${cleanSlv.toFixed(4)} SLV in ${plan.name} (Indefinite · ${effectiveApy.toFixed(1)}% APY)`,
      amount: cleanSlv,
      currency: 'SLV',
      status: 'Completed',
      date: today,
    };

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uid), {
        accountStatus: 'Active',
        slvBalance: nextSlvBalance,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', uid, 'stakes', stakeId), {
        ownerId: uid,
        planName: newStake.planName,
        principal: newStake.principal,
        dailyRate: newStake.dailyRate,
        durationDays: newStake.durationDays,
        slvCredited: 0,
        accruedProfit: 0,
        startDate: newStake.startDate,
        status: 'Running',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', uid, 'transactions', txStkId), {
        ownerId: uid,
        type: txStake.type,
        description: txStake.description,
        amount: txStake.amount,
        currency: txStake.currency,
        status: txStake.status,
        date: txStake.date,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }

    setState((prev) => ({
      ...prev,
      accountStatus: 'Active',
      slvBalance: nextSlvBalance,
      activeStakes: [newStake, ...prev.activeStakes],
      transactions: [txStake, ...prev.transactions],
    }));

    if (state.accountStatus === 'Inactive') {
      setCelebration({
        id: Date.now(),
        kind: 'activation',
        title: 'Account Activated & SLV Staking Live!',
        subtitle: `Member ID ${state.profile.memberId} is now Active.`,
      });
    }

    showToast(
      `Staked ${cleanSlv.toFixed(4)} SLV in ${plan.name} (${effectiveApy.toFixed(1)}% APY).`
    );
  };

  const handleCloseStake = async (stake: ActiveStake) => {
    if (!firebaseUser) return;
    if (state.isFrozen) {
      showToast('Account is frozen by compliance. Vault closing is disabled.');
      return;
    }
    if (stake.status === 'Completed') return;

    const uid = firebaseUser.uid;
    const today = formatDateShort();
    const isSlv = isSlvStakePlan(stake.planName);
    const txId = `tx-close-${Date.now()}`;

    const nextActivation = isSlv
      ? state.activationWallet
      : Number((state.activationWallet + stake.principal).toFixed(2));
    const nextTotalStaked = isSlv
      ? state.totalStaked
      : Math.max(0, Number((state.totalStaked - stake.principal).toFixed(2)));
    const nextSlvBalance = isSlv
      ? Number((state.slvBalance + stake.principal).toFixed(4))
      : state.slvBalance;

    const closeTx: TransactionRecord = {
      id: txId,
      type: 'Transfer',
      description: isSlv
        ? `Closed ${stake.planName} — returned ${stake.principal.toFixed(4)} SLV principal`
        : `Closed ${stake.planName} — returned $${stake.principal.toFixed(2)} principal to Activation Wallet`,
      amount: stake.principal,
      currency: isSlv ? 'SLV' : 'USD',
      status: 'Completed',
      date: today,
    };

    try {
      const batch = writeBatch(db);
      const userPatch: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (isSlv) {
        userPatch.slvBalance = nextSlvBalance;
      } else {
        userPatch.activationWallet = nextActivation;
        userPatch.totalStaked = nextTotalStaked;
      }
      batch.update(doc(db, 'users', uid), userPatch);
      batch.update(doc(db, 'users', uid, 'stakes', stake.id), {
        accruedProfit: stake.accruedProfit,
        status: 'Completed',
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', uid, 'transactions', txId), {
        ownerId: uid,
        type: closeTx.type,
        description: closeTx.description,
        amount: closeTx.amount,
        currency: closeTx.currency,
        status: closeTx.status,
        date: closeTx.date,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }

    setState((prev) => ({
      ...prev,
      activationWallet: nextActivation,
      totalStaked: nextTotalStaked,
      slvBalance: nextSlvBalance,
      activeStakes: prev.activeStakes.map((s) =>
        s.id === stake.id ? { ...s, status: 'Completed' } : s
      ),
      transactions: [closeTx, ...prev.transactions],
    }));
    showToast(
      isSlv
        ? `Closed vault and returned ${stake.principal.toFixed(4)} SLV to SLV Balance.`
        : `Closed vault and returned $${stake.principal.toFixed(2)} to Activation Wallet.`
    );
  };

  const handleSimulateDailyYield = async () => {
    if (!firebaseUser || state.activeStakes.length === 0) return;
    const uid = firebaseUser.uid;
    const today = formatDateShort();
    let totalUsdYield = 0;
    let totalSlvYield = 0;
    const updatedStakes = state.activeStakes.map((s) => {
      if (s.status === 'Completed') return s;
      const profit = Number((s.principal * (s.dailyRate / 100)).toFixed(4));
      if (isSlvStakePlan(s.planName)) {
        totalSlvYield += profit;
      } else {
        totalUsdYield += profit;
      }
      return { ...s, accruedProfit: Number((s.accruedProfit + profit).toFixed(4)) };
    });

    const roundedUsd = Number(totalUsdYield.toFixed(2));
    const roundedSlv = Number(totalSlvYield.toFixed(4));
    if (roundedUsd <= 0 && roundedSlv <= 0) {
      showToast('No running staking vaults eligible for daily payout.');
      return;
    }

    const nextIncome = Number((state.incomeWallet + roundedUsd).toFixed(2));
    const nextTotalEarning = Number((state.totalEarning + roundedUsd).toFixed(2));
    const nextSlvBalance = Number((state.slvBalance + roundedSlv).toFixed(4));
    const nowMs = Date.now();
    const payId = `pay-${nowMs}`;
    const txId = `tx-pay-${nowMs}`;
    const txSlvId = `tx-slv-apy-${nowMs}`;

    const newPayout: PayoutRecord | null =
      roundedUsd > 0
        ? {
            id: payId,
            type: 'Staking Yield',
            amount: roundedUsd,
            status: 'Completed',
            date: today,
          }
        : null;
    const newUsdTx: TransactionRecord | null =
      roundedUsd > 0
        ? {
            id: txId,
            type: 'Payout',
            description: 'Daily vault staking yield credited to Income Wallet',
            amount: roundedUsd,
            currency: 'USD',
            status: 'Completed',
            date: today,
          }
        : null;
    const newSlvTx: TransactionRecord | null =
      roundedSlv > 0
        ? {
            id: txSlvId,
            type: 'SLV Credit',
            description: 'Daily SLV Token Vault APY reward credited to SLV Balance',
            amount: roundedSlv,
            currency: 'SLV',
            status: 'Completed',
            date: today,
          }
        : null;

    try {
      const batch = writeBatch(db);
      const userPatch: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      if (roundedUsd > 0) {
        userPatch.incomeWallet = nextIncome;
        userPatch.totalEarning = nextTotalEarning;
      }
      if (roundedSlv > 0) {
        userPatch.slvBalance = nextSlvBalance;
      }
      batch.update(doc(db, 'users', uid), userPatch);
      updatedStakes.forEach((s) => {
        if (s.status !== 'Completed') {
          batch.update(doc(db, 'users', uid, 'stakes', s.id), {
            accruedProfit: s.accruedProfit,
            status: s.status,
            updatedAt: serverTimestamp(),
          });
        }
      });
      if (newPayout) {
        batch.set(doc(db, 'users', uid, 'payouts', payId), {
          ownerId: uid,
          type: newPayout.type,
          amount: newPayout.amount,
          status: newPayout.status,
          date: newPayout.date,
          createdAt: serverTimestamp(),
        });
      }
      if (newUsdTx) {
        batch.set(doc(db, 'users', uid, 'transactions', txId), {
          ownerId: uid,
          type: newUsdTx.type,
          description: newUsdTx.description,
          amount: newUsdTx.amount,
          currency: newUsdTx.currency,
          status: newUsdTx.status,
          date: newUsdTx.date,
          createdAt: serverTimestamp(),
        });
      }
      if (newSlvTx) {
        batch.set(doc(db, 'users', uid, 'transactions', txSlvId), {
          ownerId: uid,
          type: newSlvTx.type,
          description: newSlvTx.description,
          amount: newSlvTx.amount,
          currency: newSlvTx.currency,
          status: newSlvTx.status,
          date: newSlvTx.date,
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }

    const appendedTxs = [newSlvTx, newUsdTx].filter(Boolean) as TransactionRecord[];
    setState((prev) => ({
      ...prev,
      incomeWallet: roundedUsd > 0 ? nextIncome : prev.incomeWallet,
      totalEarning: roundedUsd > 0 ? nextTotalEarning : prev.totalEarning,
      slvBalance: roundedSlv > 0 ? nextSlvBalance : prev.slvBalance,
      activeStakes: updatedStakes,
      payouts: newPayout ? [newPayout, ...prev.payouts] : prev.payouts,
      transactions: [...appendedTxs, ...prev.transactions],
    }));

    if (roundedUsd > 0 && roundedSlv > 0) {
      showToast(
        `Daily payout credited: +$${roundedUsd.toFixed(2)} USD & +${roundedSlv.toFixed(4)} SLV.`
      );
    } else if (roundedSlv > 0) {
      showToast(`Daily SLV Vault APY (+${roundedSlv.toFixed(4)} SLV) credited to SLV Balance.`);
    } else {
      showToast(`Daily staking payout (+$${roundedUsd.toFixed(2)}) credited to Income Wallet.`);
    }
  };

  const handleBulkDailyAccrualSimulation = useCallback(async (): Promise<BulkYieldRunSummary | null> => {
    if (!firebaseUser) return null;
    const today = formatDateShort();
    const ranAt = new Date().toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const now = Date.now();

    if (!isAdmin) {
      const runningStakes = state.activeStakes.filter(
        (s) => s.status !== 'Completed' && s.principal > 0 && s.dailyRate > 0
      );
      if (runningStakes.length === 0) {
        showToast('No active running vaults to accrue.');
        return {
          ranAt,
          scope: 'member-vaults',
          membersScanned: 1,
          membersCredited: 0,
          vaultsProcessed: 0,
          totalYieldCredited: 0,
          totalSlvYieldCredited: 0,
        };
      }

      const uid = firebaseUser.uid;
      let totalUsdYield = 0;
      let totalSlvYield = 0;
      const updatedStakes = state.activeStakes.map((s) => {
        if (s.status === 'Completed' || s.principal <= 0 || s.dailyRate <= 0) return s;
        const profit = Number((s.principal * (s.dailyRate / 100)).toFixed(4));
        if (isSlvStakePlan(s.planName)) {
          totalSlvYield += profit;
        } else {
          totalUsdYield += profit;
        }
        return { ...s, accruedProfit: Number((s.accruedProfit + profit).toFixed(4)) };
      });

      const roundedUsd = Number(totalUsdYield.toFixed(2));
      const roundedSlv = Number(totalSlvYield.toFixed(4));
      const nextIncome = Number((state.incomeWallet + roundedUsd).toFixed(2));
      const nextTotalEarning = Number((state.totalEarning + roundedUsd).toFixed(2));
      const nextSlvBalance = Number((state.slvBalance + roundedSlv).toFixed(4));
      const payId = `pay-bulk-${now}`;
      const txId = `tx-bulk-${now}`;
      const txSlvId = `tx-bulk-slv-${now}`;

      const usdVaultCount = runningStakes.filter((s) => !isSlvStakePlan(s.planName)).length;
      const slvVaultCount = runningStakes.length - usdVaultCount;

      const newPayout: PayoutRecord | null =
        roundedUsd > 0
          ? {
              id: payId,
              type: 'Bulk Scheduled Yield',
              amount: roundedUsd,
              status: 'Completed',
              date: today,
            }
          : null;
      const newUsdTx: TransactionRecord | null =
        roundedUsd > 0
          ? {
              id: txId,
              type: 'Payout',
              description: `Scheduled bulk yield across ${usdVaultCount} active USD vault(s)`,
              amount: roundedUsd,
              currency: 'USD',
              status: 'Completed',
              date: today,
            }
          : null;
      const newSlvTx: TransactionRecord | null =
        roundedSlv > 0
          ? {
              id: txSlvId,
              type: 'SLV Credit',
              description: `Scheduled bulk SLV APY across ${slvVaultCount} active SLV vault(s)`,
              amount: roundedSlv,
              currency: 'SLV',
              status: 'Completed',
              date: today,
            }
          : null;

      try {
        const batch = writeBatch(db);
        const userPatch: Record<string, unknown> = {
          updatedAt: serverTimestamp(),
        };
        if (roundedUsd > 0) {
          userPatch.incomeWallet = nextIncome;
          userPatch.totalEarning = nextTotalEarning;
        }
        if (roundedSlv > 0) {
          userPatch.slvBalance = nextSlvBalance;
        }
        batch.update(doc(db, 'users', uid), userPatch);
        updatedStakes.forEach((s) => {
          if (s.status !== 'Completed') {
            batch.update(doc(db, 'users', uid, 'stakes', s.id), {
              accruedProfit: s.accruedProfit,
              status: s.status,
              updatedAt: serverTimestamp(),
            });
          }
        });
        if (newPayout) {
          batch.set(doc(db, 'users', uid, 'payouts', payId), {
            ownerId: uid,
            type: newPayout.type,
            amount: newPayout.amount,
            status: newPayout.status,
            date: newPayout.date,
            createdAt: serverTimestamp(),
          });
        }
        if (newUsdTx) {
          batch.set(doc(db, 'users', uid, 'transactions', txId), {
            ownerId: uid,
            type: newUsdTx.type,
            description: newUsdTx.description,
            amount: newUsdTx.amount,
            currency: newUsdTx.currency,
            status: newUsdTx.status,
            date: newUsdTx.date,
            createdAt: serverTimestamp(),
          });
        }
        if (newSlvTx) {
          batch.set(doc(db, 'users', uid, 'transactions', txSlvId), {
            ownerId: uid,
            type: newSlvTx.type,
            description: newSlvTx.description,
            amount: newSlvTx.amount,
            currency: newSlvTx.currency,
            status: newSlvTx.status,
            date: newSlvTx.date,
            createdAt: serverTimestamp(),
          });
        }
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
      }

      const appendedTxs = [newSlvTx, newUsdTx].filter(Boolean) as TransactionRecord[];
      setState((prev) => ({
        ...prev,
        incomeWallet: roundedUsd > 0 ? nextIncome : prev.incomeWallet,
        totalEarning: roundedUsd > 0 ? nextTotalEarning : prev.totalEarning,
        slvBalance: roundedSlv > 0 ? nextSlvBalance : prev.slvBalance,
        activeStakes: updatedStakes,
        payouts: newPayout ? [newPayout, ...prev.payouts] : prev.payouts,
        transactions: [...appendedTxs, ...prev.transactions],
      }));
      showToast(
        roundedSlv > 0 && roundedUsd > 0
          ? `Bulk simulation credited +$${roundedUsd.toFixed(2)} & +${roundedSlv.toFixed(4)} SLV across ${runningStakes.length} vault(s).`
          : roundedSlv > 0
          ? `Bulk simulation credited +${roundedSlv.toFixed(4)} SLV across ${runningStakes.length} vault(s).`
          : `Bulk simulation credited +$${roundedUsd.toFixed(2)} across ${runningStakes.length} vault(s).`
      );
      return {
        ranAt,
        scope: 'member-vaults',
        membersScanned: 1,
        membersCredited: 1,
        vaultsProcessed: runningStakes.length,
        totalYieldCredited: roundedUsd,
        totalSlvYieldCredited: roundedSlv,
      };
    }

    // Owner Admin: bulk daily profit accrual across all active member vaults platform-wide
    let usersSnap;
    try {
      usersSnap = await getDocs(
        query(
          collection(db, 'users'),
          where('accountStatus', '==', 'Active'),
          orderBy('updatedAt', 'desc'),
          limit(100)
        )
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'users');
    }

    type OpFn = (batch: ReturnType<typeof writeBatch>) => void;
    interface SelfYieldUpdate {
      usdYieldAmount: number;
      slvYieldAmount: number;
      stakeAccruals: Record<string, number>;
      payout: PayoutRecord | null;
      txs: TransactionRecord[];
    }
    interface MemberAccrualResult {
      ops: OpFn[];
      vaultCount: number;
      usdYieldAmount: number;
      slvYieldAmount: number;
      selfUpdate: SelfYieldUpdate | null;
    }

    const perMemberResults = await Promise.all(
      usersSnap.docs.map(async (userDoc, idx): Promise<MemberAccrualResult | null> => {
        const memberUid = userDoc.id;
        let stakesSnap;
        try {
          stakesSnap = await getDocs(
            query(
              collection(db, 'users', memberUid, 'stakes'),
              where('ownerId', '==', memberUid),
              where('status', '==', 'Running'),
              limit(50)
            )
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, `users/${memberUid}/stakes`);
        }

        const running = stakesSnap.docs.filter((sd) => {
          const d = sd.data();
          return d.status !== 'Completed' && Number(d.principal || 0) > 0 && Number(d.dailyRate || 0) > 0;
        });
        if (running.length === 0) return null;

        let memberUsdYield = 0;
        let memberSlvYield = 0;
        let usdVaults = 0;
        let slvVaults = 0;
        const stakeAccruals: Record<string, number> = {};
        const memberOps: OpFn[] = [];

        running.forEach((sd) => {
          const d = sd.data();
          const planName = String(d.planName || '');
          const principal = Number(d.principal || 0);
          const dailyRate = Number(d.dailyRate || 0);
          const prevAccrued = Number(d.accruedProfit || 0);
          const profit = Number((principal * (dailyRate / 100)).toFixed(4));
          const nextAccrued = Number((prevAccrued + profit).toFixed(4));
          if (isSlvStakePlan(planName)) {
            memberSlvYield += profit;
            slvVaults += 1;
          } else {
            memberUsdYield += profit;
            usdVaults += 1;
          }
          stakeAccruals[sd.id] = nextAccrued;
          memberOps.push((b) =>
            b.update(doc(db, 'users', memberUid, 'stakes', sd.id), {
              accruedProfit: nextAccrued,
              status: d.status === 'Completed' ? 'Completed' : 'Running',
              updatedAt: serverTimestamp(),
            })
          );
        });

        const roundedMemberUsd = Number(memberUsdYield.toFixed(2));
        const roundedMemberSlv = Number(memberSlvYield.toFixed(4));
        if (roundedMemberUsd <= 0 && roundedMemberSlv <= 0) return null;

        const userData = userDoc.data();
        const nextIncome = Number((Number(userData.incomeWallet || 0) + roundedMemberUsd).toFixed(2));
        const nextTotalEarning = Number(
          (Number(userData.totalEarning || 0) + roundedMemberUsd).toFixed(2)
        );
        const nextSlv = Number((Number(userData.slvBalance || 0) + roundedMemberSlv).toFixed(4));

        const payId = `pay-bulk-${now}-${idx}`;
        const txId = `tx-bulk-${now}-${idx}`;
        const txSlvId = `tx-bulk-slv-${now}-${idx}`;
        const newPayout: PayoutRecord | null =
          roundedMemberUsd > 0
            ? {
                id: payId,
                type: 'Bulk Scheduled Yield',
                amount: roundedMemberUsd,
                status: 'Completed',
                date: today,
              }
            : null;
        const newUsdTx: TransactionRecord | null =
          roundedMemberUsd > 0
            ? {
                id: txId,
                type: 'Payout',
                description: `Scheduled bulk yield across ${usdVaults} active USD vault(s)`,
                amount: roundedMemberUsd,
                currency: 'USD',
                status: 'Completed',
                date: today,
              }
            : null;
        const newSlvTx: TransactionRecord | null =
          roundedMemberSlv > 0
            ? {
                id: txSlvId,
                type: 'SLV Credit',
                description: `Scheduled bulk SLV APY across ${slvVaults} active SLV vault(s)`,
                amount: roundedMemberSlv,
                currency: 'SLV',
                status: 'Completed',
                date: today,
              }
            : null;

        const userPatch: Record<string, unknown> = {
          updatedAt: serverTimestamp(),
        };
        if (roundedMemberUsd > 0) {
          userPatch.incomeWallet = nextIncome;
          userPatch.totalEarning = nextTotalEarning;
        }
        if (roundedMemberSlv > 0) {
          userPatch.slvBalance = nextSlv;
        }
        memberOps.push((b) => b.update(doc(db, 'users', memberUid), userPatch));
        if (newPayout) {
          memberOps.push((b) =>
            b.set(doc(db, 'users', memberUid, 'payouts', payId), {
              ownerId: memberUid,
              type: newPayout.type,
              amount: newPayout.amount,
              status: newPayout.status,
              date: newPayout.date,
              createdAt: serverTimestamp(),
            })
          );
        }
        if (newUsdTx) {
          memberOps.push((b) =>
            b.set(doc(db, 'users', memberUid, 'transactions', txId), {
              ownerId: memberUid,
              type: newUsdTx.type,
              description: newUsdTx.description,
              amount: newUsdTx.amount,
              currency: newUsdTx.currency,
              status: newUsdTx.status,
              date: newUsdTx.date,
              createdAt: serverTimestamp(),
            })
          );
        }
        if (newSlvTx) {
          memberOps.push((b) =>
            b.set(doc(db, 'users', memberUid, 'transactions', txSlvId), {
              ownerId: memberUid,
              type: newSlvTx.type,
              description: newSlvTx.description,
              amount: newSlvTx.amount,
              currency: newSlvTx.currency,
              status: newSlvTx.status,
              date: newSlvTx.date,
              createdAt: serverTimestamp(),
            })
          );
        }

        return {
          ops: memberOps,
          vaultCount: running.length,
          usdYieldAmount: roundedMemberUsd,
          slvYieldAmount: roundedMemberSlv,
          selfUpdate:
            memberUid === firebaseUser.uid
              ? {
                  usdYieldAmount: roundedMemberUsd,
                  slvYieldAmount: roundedMemberSlv,
                  stakeAccruals,
                  payout: newPayout,
                  txs: [newSlvTx, newUsdTx].filter(Boolean) as TransactionRecord[],
                }
              : null,
        };
      })
    );

    const ops: OpFn[] = [];
    let membersCredited = 0;
    let vaultsProcessed = 0;
    let platformTotalUsdYield = 0;
    let platformTotalSlvYield = 0;
    let selfYieldUpdate: SelfYieldUpdate | null = null;

    for (const res of perMemberResults) {
      if (!res) continue;
      ops.push(...res.ops);
      membersCredited += 1;
      vaultsProcessed += res.vaultCount;
      platformTotalUsdYield += res.usdYieldAmount;
      platformTotalSlvYield += res.slvYieldAmount;
      if (res.selfUpdate) {
        selfYieldUpdate = res.selfUpdate;
      }
    }

    if (ops.length > 0) {
      const CHUNK_SIZE = 400;
      try {
        for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
          const batch = writeBatch(db);
          ops.slice(i, i + CHUNK_SIZE).forEach((fn) => fn(batch));
          await batch.commit();
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'bulkDailyAccrual');
      }
    }

    if (selfYieldUpdate) {
      const self = selfYieldUpdate;
      setState((prev) => ({
        ...prev,
        incomeWallet: Number((prev.incomeWallet + self.usdYieldAmount).toFixed(2)),
        totalEarning: Number((prev.totalEarning + self.usdYieldAmount).toFixed(2)),
        slvBalance: Number((prev.slvBalance + self.slvYieldAmount).toFixed(4)),
        activeStakes: prev.activeStakes.map((s) =>
          self.stakeAccruals[s.id] !== undefined
            ? { ...s, accruedProfit: self.stakeAccruals[s.id] }
            : s
        ),
        payouts: self.payout ? [self.payout, ...prev.payouts] : prev.payouts,
        transactions: [...self.txs, ...prev.transactions],
      }));
    }

    const totalRounded = Number(platformTotalUsdYield.toFixed(2));
    const totalSlvRounded = Number(platformTotalSlvYield.toFixed(4));
    showToast(
      vaultsProcessed > 0
        ? totalSlvRounded > 0
          ? `Bulk yield credited: +$${totalRounded.toFixed(2)} & +${totalSlvRounded.toFixed(4)} SLV across ${vaultsProcessed} vault(s) (${membersCredited} member(s)).`
          : `Bulk yield credited: $${totalRounded.toFixed(2)} across ${vaultsProcessed} vault(s) (${membersCredited} member(s)).`
        : 'No active running member vaults found.'
    );

    return {
      ranAt,
      scope: 'all-members',
      membersScanned: usersSnap.docs.length,
      membersCredited,
      vaultsProcessed,
      totalYieldCredited: totalRounded,
      totalSlvYieldCredited: totalSlvRounded,
    };
  }, [
    firebaseUser,
    isAdmin,
    showToast,
    state.activeStakes,
    state.incomeWallet,
    state.slvBalance,
    state.totalEarning,
  ]);

  const handleRequestWithdrawal = async (
    amount: number,
    network: string,
    address: string,
    verification: WithdrawalVerificationInput
  ): Promise<boolean> => {
    if (!firebaseUser) return false;
    if (state.isFrozen) {
      showToast('Account is frozen by compliance. Withdrawals are locked.');
      return false;
    }
    if (state.kycStatus !== 'Approved') {
      showToast('KYC approval is required before withdrawing.');
      return false;
    }
    const uid = firebaseUser.uid;

    try {
      const secSnap = await getDoc(doc(db, 'users', uid, 'securitySettings', 'config'));
      if (secSnap.exists()) {
        const secData = secSnap.data() as {
          totpEnabled?: boolean;
          totpSecret?: string;
          withdrawalPinHash?: string;
          withdrawalPinSalt?: string;
        };
        if (secData.withdrawalPinHash && secData.withdrawalPinSalt) {
          const pinOk = await verifyWithdrawalPin(
            verification.pin || '',
            secData.withdrawalPinSalt,
            secData.withdrawalPinHash
          );
          if (!pinOk) {
            showToast('Invalid 6-digit Withdrawal PIN.');
            return false;
          }
        }
        if (secData.totpEnabled && secData.totpSecret) {
          const totpOk = await verifyTotpToken(secData.totpSecret, verification.totpCode || '');
          if (!totpOk) {
            showToast('Invalid Authenticator 2FA code.');
            return false;
          }
        }
      }
    } catch {
      showToast('Unable to verify withdrawal security credentials.');
      return false;
    }

    const today = formatDateShort();
    const nextIncome = Math.max(0, state.incomeWallet - amount);
    const now = Date.now();
    const wdId = `wd-${now}`;
    const txId = `tx-${wdId}`;

    const newWd: WithdrawalRecord = {
      id: wdId,
      amount,
      network,
      address,
      status: 'Processing',
      date: today,
    };
    const newTx: TransactionRecord = {
      id: txId,
      type: 'Withdrawal',
      description: `${network} withdrawal to ${address.slice(0, 8)}...`,
      amount,
      currency: 'USD',
      status: 'Processing',
      date: today,
    };

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uid), {
        incomeWallet: nextIncome,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', uid, 'withdrawals', wdId), {
        ownerId: uid,
        amount: newWd.amount,
        network: newWd.network,
        address: newWd.address,
        status: newWd.status,
        date: newWd.date,
        createdAt: serverTimestamp(),
      });
      batch.set(doc(db, 'adminWithdrawals', wdId), {
        ownerId: uid,
        memberId: state.profile.memberId,
        memberName: state.profile.fullName,
        memberEmail: state.profile.email || firebaseUser.email || 'member@solisvault.site',
        amount: newWd.amount,
        network: newWd.network,
        address: newWd.address,
        status: newWd.status,
        date: newWd.date,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', uid, 'transactions', txId), {
        ownerId: uid,
        type: newTx.type,
        description: newTx.description,
        amount: newTx.amount,
        currency: newTx.currency,
        status: newTx.status,
        date: newTx.date,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
      return false;
    }

    setState((prev) => ({
      ...prev,
      incomeWallet: nextIncome,
      withdrawals: [newWd, ...prev.withdrawals],
      transactions: [newTx, ...prev.transactions],
    }));
    showToast(`Withdrawal request for $${amount.toFixed(2)} queued for Admin approval.`);
    return true;
  };

  const handleInternalTransfer = async (
    amount: number,
    mode: 'to-activation' | 'p2p',
    recipientId?: string
  ) => {
    if (!firebaseUser) return;
    if (state.isFrozen) {
      showToast('Account is frozen by compliance. Transfers are disabled.');
      return;
    }
    const uid = firebaseUser.uid;
    const today = formatDateShort();
    const nextIncome =
      mode === 'to-activation' ? state.incomeWallet - amount : state.incomeWallet;
    const nextActivation =
      mode === 'to-activation'
        ? state.activationWallet + amount
        : state.activationWallet - amount;

    const txId = `tr-${Date.now()}`;
    const newTx: TransactionRecord = {
      id: txId,
      type: 'Transfer',
      description:
        mode === 'to-activation'
          ? 'Internal transfer: Income -> Activation Wallet'
          : `P2P transfer to Member ${recipientId}`,
      amount,
      currency: 'USD',
      status: 'Completed',
      date: today,
    };

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uid), {
        incomeWallet: nextIncome,
        activationWallet: nextActivation,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', uid, 'transactions', txId), {
        ownerId: uid,
        type: newTx.type,
        description: newTx.description,
        amount: newTx.amount,
        currency: newTx.currency,
        status: newTx.status,
        date: newTx.date,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }

    setState((prev) => ({
      ...prev,
      incomeWallet: nextIncome,
      activationWallet: nextActivation,
      transactions: [newTx, ...prev.transactions],
    }));
    showToast(
      mode === 'to-activation'
        ? `Transferred $${amount.toFixed(2)} to Activation Wallet.`
        : `Sent $${amount.toFixed(2)} to Member ${recipientId}.`
    );
  };

  const handleSwapSlv = async (slvAmount: number) => {
    if (!firebaseUser) return;
    if (state.isFrozen) {
      showToast('Account is frozen by compliance. SLV swaps are disabled.');
      return;
    }
    const clampedSlv = Number(Math.min(state.slvBalance, Math.max(0, slvAmount)).toFixed(4));
    if (clampedSlv < 0.01) {
      showToast('Minimum SLV swap is 0.0100 SLV.');
      return;
    }

    const uid = firebaseUser.uid;
    const today = formatDateShort();
    const vipPerks = getEffectiveVipPerks(state.totalStaked);
    const usdProceeds = Number((clampedSlv * vipPerks.effectiveSlvRateUsd).toFixed(2));
    if (usdProceeds <= 0) return;

    const nextSlv = Number(Math.max(0, state.slvBalance - clampedSlv).toFixed(4));
    const nextActivation = Number((state.activationWallet + usdProceeds).toFixed(2));
    const txId = `slv-swap-${Date.now()}`;
    const newTx: TransactionRecord = {
      id: txId,
      type: 'Transfer',
      description: `Swapped ${clampedSlv.toFixed(4)} SLV → $${usdProceeds.toFixed(2)} (${vipPerks.tierLabel} @ $${vipPerks.effectiveSlvRateUsd.toFixed(2)}/SLV)`,
      amount: usdProceeds,
      currency: 'USD',
      status: 'Completed',
      date: today,
    };

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uid), {
        slvBalance: nextSlv,
        activationWallet: nextActivation,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', uid, 'transactions', txId), {
        ownerId: uid,
        type: newTx.type,
        description: newTx.description,
        amount: newTx.amount,
        currency: newTx.currency,
        status: newTx.status,
        date: newTx.date,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }

    setState((prev) => ({
      ...prev,
      slvBalance: nextSlv,
      activationWallet: nextActivation,
      transactions: [newTx, ...prev.transactions],
    }));
    showToast(
      `Swapped ${clampedSlv.toFixed(4)} SLV for $${usdProceeds.toFixed(2)} in Activation Wallet.`
    );
  };

  const handleSyncNetworkCommissions = async () => {
    if (!firebaseUser) return;
    try {
      const result = await syncPendingCommissions(firebaseUser.uid);
      if (result.creditedUsd > 0) {
        showToast(
          `Credited +$${result.creditedUsd.toFixed(2)} from ${result.count} downline stake payout(s).`
        );
      } else {
        showToast('Network commissions are already up to date.');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `users/${firebaseUser.uid}/commissions`);
    }
  };

  const handleBindReferralCode = async (rawCode: string): Promise<boolean> => {
    if (!firebaseUser) return false;
    if (state.isFrozen) {
      showToast('Account is frozen by compliance.');
      return false;
    }
    if (state.referredBy) {
      showToast(`Sponsor ${state.referredBy} is already linked to your account.`);
      return false;
    }
    const cleanCode = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleanCode.length < 4 || cleanCode === state.profile.memberId) {
      showToast('Enter a valid sponsor Member ID (not your own).');
      return false;
    }

    const uid = firebaseUser.uid;
    try {
      const sponsorSnap = await getDoc(doc(db, 'referralCodes', cleanCode));
      if (!sponsorSnap.exists()) {
        showToast(`Referral code "${cleanCode}" was not found.`);
        return false;
      }
      const sData = sponsorSnap.data() as { ownerUid?: string; memberId?: string };
      if (!sData.ownerUid || sData.ownerUid === uid) {
        showToast('Invalid sponsor Member ID.');
        return false;
      }
      const chain = await resolveUplineChain(cleanCode, uid);
      if (chain.length === 0) {
        showToast('Could not link sponsor due to an upline loop.');
        return false;
      }

      const resolvedCode = String(sData.memberId || cleanCode);
      await ensureReferralCodeRegistration(
        uid,
        state.profile.memberId,
        state.profile.fullName,
        resolvedCode,
        true
      );
      setState((prev) => ({ ...prev, referredBy: resolvedCode }));
      showToast(`Linked permanently to sponsor ${resolvedCode}.`);
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
      return false;
    }
  };

  const handleSimulateReferral = async (
    targetLevel = 1,
    parentMemberId?: string,
    stakeVolume = 500
  ) => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;
    const level = Math.min(5, Math.max(1, targetLevel));
    const tierInfo = LEVEL_COMMISSION_TIERS.find((t) => t.level === level);
    const rate = (tierInfo?.commissionPercent ?? 8.0) / 100;
    const today = formatDateShort();
    const randomCode = `SV${Math.floor(1000 + Math.random() * 9000)}`;
    const sampleNames = [
      'Zayd Al-Mansoor',
      'Elena Rostova',
      'Tariq Hassan',
      'Nadia Chen',
      'Marcus Vance',
      'Amina Patel',
      'Omar Farooq',
      'Sofia Silva',
    ];
    const name = sampleNames[state.referrals.length % sampleNames.length];
    const commission = Number((stakeVolume * rate).toFixed(2));
    const resolvedParent =
      parentMemberId ||
      (level === 1
        ? state.profile.memberId
        : state.referrals.find((r) => r.level === level - 1)?.memberId || state.profile.memberId);

    const nextIncome = state.incomeWallet + commission;
    const nextTotalEarning = state.totalEarning + commission;
    const nextLevelEarning = state.levelEarning + commission;
    const nextBreakdown = addToBreakdown(state.levelEarningsBreakdown, level, commission);

    const now = Date.now();
    const refId = `ref-${now}`;
    const payId = `pay-ref-${now}`;
    const txId = `tx-ref-${now}`;

    const newRef: ReferralMember = {
      id: refId,
      memberId: randomCode,
      parentMemberId: resolvedParent,
      name,
      level,
      status: 'Active',
      totalStaked: stakeVolume,
      commissionGenerated: commission,
      joinedAt: today,
    };
    const newPayout: PayoutRecord = {
      id: payId,
      type: `Level ${level} Commission`,
      amount: commission,
      status: 'Completed',
      date: today,
    };
    const newTx: TransactionRecord = {
      id: txId,
      type: 'Payout',
      description: `${(rate * 100).toFixed(1)}% Level ${level} bonus from ${randomCode}`,
      amount: commission,
      currency: 'USD',
      status: 'Completed',
      date: today,
    };

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uid), {
        incomeWallet: nextIncome,
        totalEarning: nextTotalEarning,
        levelEarning: nextLevelEarning,
        levelEarningsBreakdown: nextBreakdown,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', uid, 'referrals', refId), {
        ownerId: uid,
        memberId: newRef.memberId,
        parentMemberId: resolvedParent,
        name: newRef.name,
        level: newRef.level,
        status: newRef.status,
        totalStaked: newRef.totalStaked,
        commissionGenerated: commission,
        joinedAt: newRef.joinedAt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', uid, 'payouts', payId), {
        ownerId: uid,
        type: newPayout.type,
        amount: newPayout.amount,
        status: newPayout.status,
        date: newPayout.date,
        createdAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', uid, 'transactions', txId), {
        ownerId: uid,
        type: newTx.type,
        description: newTx.description,
        amount: newTx.amount,
        currency: newTx.currency,
        status: newTx.status,
        date: newTx.date,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }

    setState((prev) => ({
      ...prev,
      incomeWallet: nextIncome,
      totalEarning: nextTotalEarning,
      levelEarning: nextLevelEarning,
      levelEarningsBreakdown: nextBreakdown,
      referrals: [newRef, ...prev.referrals],
      payouts: [newPayout, ...prev.payouts],
      transactions: [newTx, ...prev.transactions],
    }));
    showToast(`${name} (L${level}) joined! +$${commission.toFixed(2)} multi-tier commission credited.`);
  };

  const handleRecordReferralStake = async (referralId: string, stakeAmount: number) => {
    if (!firebaseUser) return;
    const target = state.referrals.find((r) => r.id === referralId);
    if (!target) return;
    const uid = firebaseUser.uid;
    const level = Math.min(5, Math.max(1, target.level));
    const tierInfo = LEVEL_COMMISSION_TIERS.find((t) => t.level === level);
    const rate = (tierInfo?.commissionPercent ?? 1.0) / 100;
    const commission = Number((stakeAmount * rate).toFixed(2));
    const today = formatDateShort();

    const nextStaked = Number((target.totalStaked + stakeAmount).toFixed(2));
    const nextCommissionGen = Number(((target.commissionGenerated || 0) + commission).toFixed(2));
    const nextIncome = state.incomeWallet + commission;
    const nextTotalEarning = state.totalEarning + commission;
    const nextLevelEarning = state.levelEarning + commission;
    const nextBreakdown = addToBreakdown(state.levelEarningsBreakdown, level, commission);

    const now = Date.now();
    const payId = `pay-stk-${now}`;
    const txId = `tx-stk-${now}`;

    const newPayout: PayoutRecord = {
      id: payId,
      type: `Level ${level} Commission`,
      amount: commission,
      status: 'Completed',
      date: today,
    };
    const newTx: TransactionRecord = {
      id: txId,
      type: 'Payout',
      description: `${(rate * 100).toFixed(1)}% L${level} stake commission from ${target.memberId}`,
      amount: commission,
      currency: 'USD',
      status: 'Completed',
      date: today,
    };

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uid), {
        incomeWallet: nextIncome,
        totalEarning: nextTotalEarning,
        levelEarning: nextLevelEarning,
        levelEarningsBreakdown: nextBreakdown,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', uid, 'referrals', referralId), {
        totalStaked: nextStaked,
        commissionGenerated: nextCommissionGen,
        status: 'Active',
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', uid, 'payouts', payId), {
        ownerId: uid,
        type: newPayout.type,
        amount: newPayout.amount,
        status: newPayout.status,
        date: newPayout.date,
        createdAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', uid, 'transactions', txId), {
        ownerId: uid,
        type: newTx.type,
        description: newTx.description,
        amount: newTx.amount,
        currency: newTx.currency,
        status: newTx.status,
        date: newTx.date,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }

    setState((prev) => ({
      ...prev,
      incomeWallet: nextIncome,
      totalEarning: nextTotalEarning,
      levelEarning: nextLevelEarning,
      levelEarningsBreakdown: nextBreakdown,
      referrals: prev.referrals.map((r) =>
        r.id === referralId
          ? {
              ...r,
              totalStaked: nextStaked,
              commissionGenerated: nextCommissionGen,
              status: 'Active',
            }
          : r
      ),
      payouts: [newPayout, ...prev.payouts],
      transactions: [newTx, ...prev.transactions],
    }));
    showToast(`Credited +$${commission.toFixed(2)} Level ${level} commission from ${target.memberId}.`);
  };

  const handleSaveProfile = async (updated: Partial<MemberProfile>) => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;
    const merged = { ...state.profile, ...updated };
    try {
      await updateDoc(doc(db, 'users', uid), {
        fullName: merged.fullName,
        email: merged.email,
        phone: merged.phone,
        country: merged.country,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
    setState((prev) => ({
      ...prev,
      profile: merged,
    }));
    showToast('Member profile saved.');
  };

  const handleSubmitKyc = async (payload: KycSubmitPayload) => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;
    const submittedAt = formatDateShort();
    const email = state.profile.email || firebaseUser.email || 'member@solisvault.site';
    const hasExisting = Boolean(state.kycSubmission);

    const aadhaarMasked =
      payload.aadhaarMasked && /^XXXX-XXXX-[0-9]{4}$/.test(payload.aadhaarMasked.trim())
        ? payload.aadhaarMasked.trim()
        : undefined;
    const panNumber =
      payload.panNumber && /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(payload.panNumber.trim().toUpperCase())
        ? payload.panNumber.trim().toUpperCase()
        : undefined;

    const sanitizedPayload = {
      legalName: payload.legalName.trim().slice(0, 120),
      country: payload.country.trim().slice(0, 80),
      jurisdictionStatus: 'Permitted' as const,
      dateOfBirth: payload.dateOfBirth.trim().slice(0, 24),
      documentType: payload.documentType,
      documentLast4: payload.documentLast4.trim().slice(0, 16),
      taxId: payload.taxId.trim().slice(0, 40),
      ...(aadhaarMasked ? { aadhaarMasked } : {}),
      ...(payload.aadhaarRefId ? { aadhaarRefId: payload.aadhaarRefId.trim().slice(0, 80) } : {}),
      ...(payload.aadhaarApiVerified !== undefined
        ? { aadhaarApiVerified: Boolean(payload.aadhaarApiVerified) }
        : {}),
      ...(panNumber ? { panNumber } : {}),
      ...(payload.panApiVerified !== undefined
        ? { panApiVerified: Boolean(payload.panApiVerified) }
        : {}),
      ...(payload.kycProvider ? { kycProvider: payload.kycProvider.trim().slice(0, 80) } : {}),
      documentFileName: payload.documentFileName.trim().slice(0, 160),
      documentFileSizeKb: Math.min(25000, Math.max(0, Math.round(payload.documentFileSizeKb))),
      documentChecksum: payload.documentChecksum.trim().slice(0, 80),
      selfieConfirmed: Boolean(payload.selfieConfirmed),
    };
    const nextSubmission: KycSubmission = {
      id: uid,
      ownerId: uid,
      memberId: state.profile.memberId,
      email,
      ...sanitizedPayload,
      status: 'Pending',
      reviewerNote: '',
      submittedAt,
    };

    try {
      const batch = writeBatch(db);
      const kycRef = doc(db, 'kycSubmissions', uid);
      if (hasExisting) {
        batch.update(kycRef, {
          ...sanitizedPayload,
          email,
          status: 'Pending',
          reviewerNote: '',
          submittedAt,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(kycRef, {
          ownerId: uid,
          memberId: state.profile.memberId,
          email,
          ...sanitizedPayload,
          status: 'Pending',
          reviewerNote: '',
          submittedAt,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      batch.update(doc(db, 'users', uid), {
        kycStatus: 'Pending',
        kycTier: 'Tier 1 — Pending Review',
        kycNote: '',
        country: sanitizedPayload.country,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      await logSecurityEvent(
        uid,
        'KYC Submission',
        `Submitted ${sanitizedPayload.documentType} (*${sanitizedPayload.documentLast4}) for ${sanitizedPayload.country}`,
        'Compliance Desk'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `kycSubmissions/${uid}`);
    }

    setState((prev) => ({
      ...prev,
      kycStatus: 'Pending',
      kycTier: 'Tier 1 — Pending Review',
      kycNote: '',
      profile: { ...prev.profile, country: sanitizedPayload.country },
      kycSubmission: nextSubmission,
    }));
    showToast('KYC packet submitted for Admin approval.');
  };

  const handleAddWalletAddress = async (
    label: string,
    network: SavedWalletAddress['network'],
    address: string
  ) => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;
    const waId = `wa-${Date.now()}`;
    const newEntry: SavedWalletAddress = {
      id: waId,
      label,
      network,
      address,
      isDefault: state.walletAddresses.length === 0,
      addedAt: formatDateShort(),
    };
    try {
      await setDoc(doc(db, 'users', uid, 'walletAddresses', waId), {
        ownerId: uid,
        label: newEntry.label,
        network: newEntry.network,
        address: newEntry.address,
        isDefault: newEntry.isDefault,
        addedAt: newEntry.addedAt,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${uid}/walletAddresses/${waId}`);
    }
    setState((prev) => ({
      ...prev,
      walletAddresses: [newEntry, ...prev.walletAddresses],
    }));
    showToast('Payout wallet address saved.');
  };

  const handleRemoveWalletAddress = async (id: string) => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;
    try {
      await deleteDoc(doc(db, 'users', uid, 'walletAddresses', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${uid}/walletAddresses/${id}`);
    }
    setState((prev) => ({
      ...prev,
      walletAddresses: prev.walletAddresses.filter((w) => w.id !== id),
    }));
    showToast('Wallet address removed.');
  };

  const handleEnableTwoFactor = async (
    secret: string,
    verificationCode: string
  ): Promise<boolean> => {
    if (!firebaseUser) return false;
    const ok = await verifyTotpToken(secret, verificationCode);
    if (!ok) {
      showToast('Invalid 6-digit authenticator verification code.');
      return false;
    }
    const uid = firebaseUser.uid;
    try {
      const batch = writeBatch(db);
      batch.set(
        doc(db, 'users', uid, 'securitySettings', 'config'),
        {
          ownerId: uid,
          totpEnabled: true,
          totpSecret: secret,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      batch.update(doc(db, 'users', uid), {
        twoFactorEnabled: true,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      await logSecurityEvent(
        uid,
        '2FA Enabled',
        'RFC 6238 QR authenticator protection verified & enabled',
        'TOTP Authenticator'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      return false;
    }
    setSecurityConfig((prev) => ({ ...prev, totpEnabled: true }));
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, twoFactorEnabled: true },
    }));
    showToast('Two-Factor Authentication enabled with live QR verification.');
    return true;
  };

  const handleDisableTwoFactor = async (verificationCode: string): Promise<boolean> => {
    if (!firebaseUser) return false;
    const uid = firebaseUser.uid;
    try {
      const secRef = doc(db, 'users', uid, 'securitySettings', 'config');
      const secSnap = await getDoc(secRef);
      const secData = secSnap.exists()
        ? (secSnap.data() as { totpSecret?: string })
        : {};
      if (secData.totpSecret) {
        const ok = await verifyTotpToken(secData.totpSecret, verificationCode);
        if (!ok) {
          showToast('Invalid authenticator code.');
          return false;
        }
      }
      const batch = writeBatch(db);
      batch.set(
        secRef,
        {
          ownerId: uid,
          totpEnabled: false,
          totpSecret: '',
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      batch.update(doc(db, 'users', uid), {
        twoFactorEnabled: false,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      await logSecurityEvent(
        uid,
        '2FA Disabled',
        'TOTP authenticator disabled after live code verification',
        'TOTP Authenticator'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      return false;
    }
    setSecurityConfig((prev) => ({ ...prev, totpEnabled: false }));
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, twoFactorEnabled: false },
    }));
    showToast('Two-Factor Authentication disabled.');
    return true;
  };

  const handleSaveWithdrawalPin = async (
    newPin: string,
    currentPin?: string
  ): Promise<boolean> => {
    if (!firebaseUser) return false;
    const uid = firebaseUser.uid;
    const secRef = doc(db, 'users', uid, 'securitySettings', 'config');
    try {
      const secSnap = await getDoc(secRef);
      const existing = secSnap.exists()
        ? (secSnap.data() as {
            totpEnabled?: boolean;
            withdrawalPinHash?: string;
            withdrawalPinSalt?: string;
          })
        : {};

      if (existing.withdrawalPinHash && existing.withdrawalPinSalt) {
        const currOk = await verifyWithdrawalPin(
          currentPin || '',
          existing.withdrawalPinSalt,
          existing.withdrawalPinHash
        );
        if (!currOk) {
          showToast('Current withdrawal PIN is incorrect.');
          return false;
        }
      }

      const salt = generatePinSalt();
      const hash = await hashWithdrawalPin(newPin, salt);
      await setDoc(
        secRef,
        {
          ownerId: uid,
          totpEnabled: Boolean(existing.totpEnabled),
          withdrawalPinHash: hash,
          withdrawalPinSalt: salt,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      await logSecurityEvent(
        uid,
        existing.withdrawalPinHash ? 'Withdrawal PIN Rotated' : 'Withdrawal PIN Activated',
        '6-digit salted SHA-256 withdrawal PIN saved privately',
        'Withdrawal PIN'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/securitySettings/config`);
      return false;
    }
    setSecurityConfig((prev) => ({ ...prev, hasWithdrawalPin: true }));
    showToast('6-digit Withdrawal PIN saved securely.');
    return true;
  };

  const handleChangePassword = async (currentPw: string, newPw: string) => {
    if (!firebaseUser || !firebaseUser.email) return;
    try {
      const cred = EmailAuthProvider.credential(firebaseUser.email, currentPw);
      await reauthenticateWithCredential(firebaseUser, cred);
      await updatePassword(firebaseUser, newPw);
      await logSecurityEvent(
        firebaseUser.uid,
        'Password Updated',
        'Member password rotated after reauthentication',
        'Email & Password'
      );
      showToast('Account password updated securely.');
    } catch (err) {
      showToast(mapAuthErrorMessage(err));
    }
  };

  const handleLinkPassword = async (newPw: string) => {
    if (!firebaseUser || !firebaseUser.email) return;
    try {
      const cred = EmailAuthProvider.credential(firebaseUser.email, newPw);
      await linkWithCredential(firebaseUser, cred);
      await logSecurityEvent(
        firebaseUser.uid,
        'Password Linked',
        'Added Email & Password credential to Google-linked account',
        'Email & Password'
      );
      showToast('Email & Password credential linked to your account.');
    } catch (err) {
      showToast(mapAuthErrorMessage(err));
    }
  };

  const handleCreateTicket = async (
    subject: string,
    category: SupportTicket['category'],
    priority: SupportTicket['priority'],
    message: string
  ) => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;
    const tkId = `tkt-${Date.now()}`;
    const newTicket: SupportTicket = {
      id: tkId,
      subject,
      category,
      priority,
      message,
      status: 'Open',
      createdAt: formatDateShort(),
    };
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'users', uid, 'supportTickets', tkId), {
        ownerId: uid,
        subject: newTicket.subject,
        category: newTicket.category,
        priority: newTicket.priority,
        message: newTicket.message,
        status: newTicket.status,
        createdAt: newTicket.createdAt,
        createdAtTs: serverTimestamp(),
      });
      batch.set(doc(db, 'adminTickets', tkId), {
        ownerId: uid,
        memberId: state.profile.memberId,
        memberName: state.profile.fullName,
        memberEmail: state.profile.email || firebaseUser.email || 'member@solisvault.site',
        subject: newTicket.subject,
        category: newTicket.category,
        priority: newTicket.priority,
        message: newTicket.message,
        status: newTicket.status,
        createdAt: newTicket.createdAt,
        createdAtTs: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${uid}/supportTickets/${tkId}`);
    }
    setState((prev) => ({
      ...prev,
      supportTickets: [newTicket, ...prev.supportTickets],
    }));
    showToast('Support ticket submitted.');
  };

  // Owner Admin Actions
  const handleAdminDecideWithdrawal = async (
    item: AdminWithdrawalRecord,
    decision: 'Completed' | 'Rejected',
    note: string
  ) => {
    if (!isAdmin) return;
    const cleanNote = note.trim().slice(0, 300);
    const txId = `tx-${item.id}`;
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'adminWithdrawals', item.id), {
        status: decision,
        reviewerNote: cleanNote,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', item.ownerId, 'withdrawals', item.id), {
        status: decision,
        reviewerNote: cleanNote,
        updatedAt: serverTimestamp(),
      });
      const txSnap = await getDoc(doc(db, 'users', item.ownerId, 'transactions', txId));
      if (txSnap.exists()) {
        batch.update(doc(db, 'users', item.ownerId, 'transactions', txId), {
          status: decision,
        });
      }
      if (decision === 'Rejected') {
        batch.update(doc(db, 'users', item.ownerId), {
          incomeWallet: increment(item.amount),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `adminWithdrawals/${item.id}`);
    }

    setAdminWithdrawals((prev) =>
      prev.map((w) => (w.id === item.id ? { ...w, status: decision, reviewerNote: cleanNote } : w))
    );
    if (item.status === 'Pending' || item.status === 'Processing') {
      setAdminCounts((prev) => ({
        ...prev,
        pendingWithdrawals: Math.max(0, prev.pendingWithdrawals - 1),
      }));
    }
    if (firebaseUser && item.ownerId === firebaseUser.uid) {
      setState((prev) => ({
        ...prev,
        incomeWallet: decision === 'Rejected' ? prev.incomeWallet + item.amount : prev.incomeWallet,
        withdrawals: prev.withdrawals.map((w) =>
          w.id === item.id ? { ...w, status: decision, reviewerNote: cleanNote } : w
        ),
        transactions: prev.transactions.map((tx) =>
          tx.id === txId ? { ...tx, status: decision } : tx
        ),
      }));
    }
    showToast(
      decision === 'Completed'
        ? `Approved withdrawal ${formatDateShort()} for ${item.memberId}.`
        : `Rejected withdrawal and refunded $${item.amount.toFixed(2)} to ${item.memberId}.`
    );
  };

  const handleAdminDecideDeposit = async (
    item: AdminDepositRecord,
    decision: 'Completed' | 'Rejected',
    note: string,
    onChainMeta?: { verified: boolean; blockNumber: number | null }
  ) => {
    if (!isAdmin) return;
    const cleanNote = note.trim().slice(0, 300);
    const txId = `tx-${item.id}`;
    try {
      const batch = writeBatch(db);
      const depositUpdate: Record<string, unknown> = {
        status: decision,
        reviewerNote: cleanNote,
        updatedAt: serverTimestamp(),
      };
      if (onChainMeta) {
        depositUpdate.onChainVerified = Boolean(onChainMeta.verified);
        depositUpdate.onChainBlock = onChainMeta.blockNumber ?? null;
      }
      batch.update(doc(db, 'adminDeposits', item.id), depositUpdate);
      const txSnap = await getDoc(doc(db, 'users', item.ownerId, 'transactions', txId));
      if (txSnap.exists()) {
        batch.update(doc(db, 'users', item.ownerId, 'transactions', txId), {
          status: decision,
        });
      }
      if (decision === 'Completed') {
        batch.update(doc(db, 'users', item.ownerId), {
          activationWallet: increment(item.amount),
          updatedAt: serverTimestamp(),
        });
      }
      if (item.invoiceId) {
        batch.update(doc(db, 'gatewayInvoices', item.invoiceId), {
          status: decision === 'Completed' ? 'Paid' : 'Cancelled',
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `adminDeposits/${item.id}`);
      return;
    }

    setAdminDeposits((prev) =>
      prev.map((d) =>
        d.id === item.id
          ? {
              ...d,
              status: decision,
              reviewerNote: cleanNote,
              ...(onChainMeta
                ? { onChainVerified: onChainMeta.verified, onChainBlock: onChainMeta.blockNumber }
                : {}),
            }
          : d
      )
    );
    if (item.status === 'Pending') {
      setAdminCounts((prev) => ({
        ...prev,
        pendingDeposits: Math.max(0, prev.pendingDeposits - 1),
      }));
    }
    if (firebaseUser && item.ownerId === firebaseUser.uid) {
      setState((prev) => ({
        ...prev,
        activationWallet:
          decision === 'Completed' ? prev.activationWallet + item.amount : prev.activationWallet,
        transactions: prev.transactions.map((tx) =>
          tx.id === txId ? { ...tx, status: decision } : tx
        ),
      }));
    }
    showToast(
      decision === 'Completed'
        ? `Approved deposit and credited $${item.amount.toFixed(2)} to ${item.memberId}.`
        : `Rejected deposit request for ${item.memberId}.`
    );
  };

  const handleAdminUpdateInquiry = async (
    item: PublicInquiryRecord,
    status: PublicInquiryRecord['status'],
    note: string
  ) => {
    if (!isAdmin) return;
    const cleanNote = note.trim().slice(0, 500);
    try {
      await updateDoc(doc(db, 'publicInquiries', item.id), {
        status,
        adminNote: cleanNote,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `publicInquiries/${item.id}`);
      return;
    }
    setPublicInquiries((prev) =>
      prev.map((q) => (q.id === item.id ? { ...q, status, adminNote: cleanNote } : q))
    );
    if (item.status === 'New' && status !== 'New') {
      setAdminCounts((prev) => ({
        ...prev,
        newInquiries: Math.max(0, prev.newInquiries - 1),
      }));
    }
    showToast(`Inquiry marked as ${status}.`);
  };

  const handleAdminDecideKyc = async (
    item: KycSubmission,
    decision: 'Approved' | 'Rejected',
    note: string
  ) => {
    if (!isAdmin) return;
    const cleanNote = note.trim().slice(0, 300);
    const nextTier =
      decision === 'Approved' ? 'Tier 2 — Verified Member' : 'Tier 0 — Rejected';
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'kycSubmissions', item.ownerId), {
        status: decision,
        reviewerNote: cleanNote,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', item.ownerId), {
        kycStatus: decision,
        kycTier: nextTier,
        kycNote: cleanNote,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `kycSubmissions/${item.ownerId}`);
    }

    setAdminKycList((prev) =>
      prev.map((k) =>
        k.ownerId === item.ownerId ? { ...k, status: decision, reviewerNote: cleanNote } : k
      )
    );
    if (item.status === 'Pending') {
      setAdminCounts((prev) => ({
        ...prev,
        pendingKyc: Math.max(0, prev.pendingKyc - 1),
      }));
    }
    if (firebaseUser && item.ownerId === firebaseUser.uid) {
      setState((prev) => ({
        ...prev,
        kycStatus: decision,
        kycTier: nextTier,
        kycNote: cleanNote,
        kycSubmission: prev.kycSubmission
          ? { ...prev.kycSubmission, status: decision, reviewerNote: cleanNote }
          : null,
      }));
    }
    showToast(`KYC ${decision} for ${item.legalName}.`);
  };

  const handleAdminBulkDecideWithdrawals = async (
    items: AdminWithdrawalRecord[],
    decision: 'Completed' | 'Rejected',
    note: string
  ) => {
    if (!isAdmin || items.length === 0) return;
    const cleanNote =
      note.trim().slice(0, 300) ||
      (decision === 'Completed'
        ? 'Batch approved by Compliance Admin'
        : 'Batch rejected & refunded by Compliance Admin');

    try {
      for (let i = 0; i < items.length; i += 80) {
        const chunk = items.slice(i, i + 80);
        const txSnaps = await Promise.all(
          chunk.map((wd) => getDoc(doc(db, 'users', wd.ownerId, 'transactions', `tx-${wd.id}`)))
        );
        const batch = writeBatch(db);
        const refundByOwner = new Map<string, number>();

        chunk.forEach((wd, idx) => {
          batch.update(doc(db, 'adminWithdrawals', wd.id), {
            status: decision,
            reviewerNote: cleanNote,
            updatedAt: serverTimestamp(),
          });
          batch.update(doc(db, 'users', wd.ownerId, 'withdrawals', wd.id), {
            status: decision,
            reviewerNote: cleanNote,
            updatedAt: serverTimestamp(),
          });
          if (txSnaps[idx]?.exists()) {
            batch.update(doc(db, 'users', wd.ownerId, 'transactions', `tx-${wd.id}`), {
              status: decision,
            });
          }
          if (decision === 'Rejected') {
            refundByOwner.set(
              wd.ownerId,
              (refundByOwner.get(wd.ownerId) || 0) + Number(wd.amount || 0)
            );
          }
        });

        refundByOwner.forEach((totalRefund, ownerId) => {
          batch.update(doc(db, 'users', ownerId), {
            incomeWallet: increment(totalRefund),
            updatedAt: serverTimestamp(),
          });
        });

        await batch.commit();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'adminWithdrawals/bulk');
    }

    const decidedIds = new Set(items.map((w) => w.id));
    setAdminWithdrawals((prev) =>
      prev.map((w) =>
        decidedIds.has(w.id) ? { ...w, status: decision, reviewerNote: cleanNote } : w
      )
    );

    if (firebaseUser) {
      const ownItems = items.filter((w) => w.ownerId === firebaseUser.uid);
      if (ownItems.length > 0) {
        const ownIds = new Set(ownItems.map((w) => w.id));
        const ownTxIds = new Set(ownItems.map((w) => `tx-${w.id}`));
        const ownRefund =
          decision === 'Rejected'
            ? ownItems.reduce((s, w) => s + Number(w.amount || 0), 0)
            : 0;
        setState((prev) => ({
          ...prev,
          incomeWallet: prev.incomeWallet + ownRefund,
          withdrawals: prev.withdrawals.map((w) =>
            ownIds.has(w.id) ? { ...w, status: decision, reviewerNote: cleanNote } : w
          ),
          transactions: prev.transactions.map((tx) =>
            ownTxIds.has(tx.id) ? { ...tx, status: decision } : tx
          ),
        }));
      }
    }

    showToast(
      `${decision === 'Completed' ? 'Bulk approved' : 'Bulk rejected & refunded'} ${items.length} withdrawal request(s).`
    );
  };

  const handleAdminBulkDecideKyc = async (
    items: KycSubmission[],
    decision: 'Approved' | 'Rejected',
    note: string
  ) => {
    if (!isAdmin || items.length === 0) return;
    const cleanNote =
      note.trim().slice(0, 300) ||
      (decision === 'Approved'
        ? 'Batch approved by Compliance Admin'
        : 'Batch rejected by Compliance Admin');
    const nextTier =
      decision === 'Approved' ? 'Tier 2 — Verified Member' : 'Tier 0 — Rejected';

    try {
      for (let i = 0; i < items.length; i += 180) {
        const chunk = items.slice(i, i + 180);
        const batch = writeBatch(db);
        chunk.forEach((item) => {
          batch.update(doc(db, 'kycSubmissions', item.ownerId), {
            status: decision,
            reviewerNote: cleanNote,
            updatedAt: serverTimestamp(),
          });
          batch.update(doc(db, 'users', item.ownerId), {
            kycStatus: decision,
            kycTier: nextTier,
            kycNote: cleanNote,
            updatedAt: serverTimestamp(),
          });
        });
        await batch.commit();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'kycSubmissions/bulk');
    }

    const decidedOwners = new Set(items.map((k) => k.ownerId));
    setAdminKycList((prev) =>
      prev.map((k) =>
        decidedOwners.has(k.ownerId) ? { ...k, status: decision, reviewerNote: cleanNote } : k
      )
    );
    setAdminMembers((prev) =>
      prev.map((m) => (decidedOwners.has(m.uid) ? { ...m, kycStatus: decision } : m))
    );
    if (firebaseUser && decidedOwners.has(firebaseUser.uid)) {
      setState((prev) => ({
        ...prev,
        kycStatus: decision,
        kycTier: nextTier,
        kycNote: cleanNote,
        kycSubmission: prev.kycSubmission
          ? { ...prev.kycSubmission, status: decision, reviewerNote: cleanNote }
          : null,
      }));
    }
    showToast(`Bulk ${decision.toLowerCase()} ${items.length} KYC packet(s).`);
  };

  const handleAdminRespondTicket = async (
    item: AdminSupportTicket,
    nextStatus: AdminSupportTicket['status'],
    reply: string
  ) => {
    if (!isAdmin) return;
    const cleanReply = reply.trim().slice(0, 2000);
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'adminTickets', item.id), {
        status: nextStatus,
        reply: cleanReply,
        updatedAt: serverTimestamp(),
      });
      const userTkRef = doc(db, 'users', item.ownerId, 'supportTickets', item.id);
      const userTkSnap = await getDoc(userTkRef);
      if (userTkSnap.exists()) {
        batch.update(userTkRef, {
          status: nextStatus,
          reply: cleanReply,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `adminTickets/${item.id}`);
    }

    setAdminTickets((prev) =>
      prev.map((t) => (t.id === item.id ? { ...t, status: nextStatus, reply: cleanReply } : t))
    );
    if (item.status === 'Open' && nextStatus !== 'Open') {
      setAdminCounts((prev) => ({
        ...prev,
        openTickets: Math.max(0, prev.openTickets - 1),
      }));
    } else if (item.status !== 'Open' && nextStatus === 'Open') {
      setAdminCounts((prev) => ({
        ...prev,
        openTickets: prev.openTickets + 1,
      }));
    }
    if (firebaseUser && item.ownerId === firebaseUser.uid) {
      setState((prev) => ({
        ...prev,
        supportTickets: prev.supportTickets.map((t) =>
          t.id === item.id ? { ...t, status: nextStatus, reply: cleanReply } : t
        ),
      }));
    }
    showToast(`Ticket ${item.id} updated (${nextStatus}).`);
  };

  const handleAdminUpdateMemberControl = async (
    member: AdminMemberMetrics,
    patch: {
      isFrozen: boolean;
      frozenReason: string;
      roleLabel: string;
      accountStatus: AccountStatus;
    }
  ) => {
    if (!isAdmin) return;
    if (firebaseUser && member.uid === firebaseUser.uid && patch.isFrozen) {
      showToast('Owner administrator cannot freeze their own active session.');
      return;
    }
    const cleanReason = patch.isFrozen ? patch.frozenReason.trim().slice(0, 240) : '';
    const cleanRole = (patch.roleLabel.trim() || 'Solis Vault Member').slice(0, 60);

    try {
      await updateDoc(doc(db, 'users', member.uid), {
        isFrozen: patch.isFrozen,
        frozenReason: cleanReason,
        roleLabel: cleanRole,
        accountStatus: patch.accountStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${member.uid}`);
    }

    setAdminMembers((prev) =>
      prev.map((m) =>
        m.uid === member.uid
          ? {
              ...m,
              isFrozen: patch.isFrozen,
              frozenReason: cleanReason,
              roleLabel: cleanRole,
              accountStatus: patch.accountStatus,
            }
          : m
      )
    );
    if (firebaseUser && member.uid === firebaseUser.uid) {
      setState((prev) => ({
        ...prev,
        accountStatus: patch.accountStatus,
        isFrozen: patch.isFrozen,
        frozenReason: cleanReason,
        profile: { ...prev.profile, roleLabel: cleanRole },
      }));
    }
    showToast(
      `Updated ${member.memberId}: ${cleanRole} · ${patch.accountStatus}${
        patch.isFrozen ? ' (Frozen)' : ''
      }.`
    );
  };

  const handleAdminAdjustBalance = async (
    member: AdminMemberMetrics,
    wallet: 'activationWallet' | 'incomeWallet' | 'slvBalance',
    direction: 'credit' | 'debit',
    amount: number,
    note: string
  ) => {
    if (!isAdmin || amount <= 0) return;
    const decimals = wallet === 'slvBalance' ? 4 : 2;
    const cleanAmt = Number(amount.toFixed(decimals));
    if (cleanAmt <= 0) return;

    const currentVal = Number(member[wallet] || 0);
    const nextVal =
      direction === 'credit'
        ? Number((currentVal + cleanAmt).toFixed(decimals))
        : Math.max(0, Number((currentVal - cleanAmt).toFixed(decimals)));
    const nextTotalEarning =
      wallet === 'incomeWallet' && direction === 'credit'
        ? Number((member.totalEarning + cleanAmt).toFixed(2))
        : member.totalEarning;

    const today = formatDateShort();
    const txId = `tx-adm-${Date.now()}`;
    const walletLabel =
      wallet === 'activationWallet'
        ? 'Activation Wallet'
        : wallet === 'incomeWallet'
        ? 'Income Wallet'
        : 'SLV Balance';
    const newTx: TransactionRecord = {
      id: txId,
      type: wallet === 'slvBalance' ? 'SLV Credit' : 'Transfer',
      description: `Admin ${direction === 'credit' ? 'Credit' : 'Debit'} (${walletLabel}): ${note.slice(0, 150)}`,
      amount: cleanAmt,
      currency: wallet === 'slvBalance' ? 'SLV' : 'USD',
      status: 'Completed',
      date: today,
    };

    try {
      const batch = writeBatch(db);
      const patch: Record<string, unknown> = {
        [wallet]: nextVal,
        updatedAt: serverTimestamp(),
      };
      if (wallet === 'incomeWallet' && direction === 'credit') {
        patch.totalEarning = nextTotalEarning;
      }
      batch.update(doc(db, 'users', member.uid), patch);
      batch.set(doc(db, 'users', member.uid, 'transactions', txId), {
        ownerId: member.uid,
        type: newTx.type,
        description: newTx.description,
        amount: newTx.amount,
        currency: newTx.currency,
        status: newTx.status,
        date: newTx.date,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${member.uid}`);
    }

    setAdminMembers((prev) =>
      prev.map((m) =>
        m.uid === member.uid
          ? {
              ...m,
              [wallet]: nextVal,
              totalEarning: nextTotalEarning,
            }
          : m
      )
    );
    if (firebaseUser && member.uid === firebaseUser.uid) {
      setState((prev) => ({
        ...prev,
        [wallet]: nextVal,
        totalEarning: nextTotalEarning,
        transactions: [newTx, ...prev.transactions],
      }));
    }
    showToast(
      `Admin ${direction}ed ${
        wallet === 'slvBalance' ? `${cleanAmt.toFixed(4)} SLV` : `$${cleanAmt.toFixed(2)}`
      } (${walletLabel}) for ${member.memberId}.`
    );
  };

  const handleResetDemo = async () => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;
    try {
      await updateDoc(doc(db, 'users', uid), {
        accountStatus: 'Inactive',
        incomeWallet: 0,
        activationWallet: 0,
        totalEarning: 0,
        totalStaked: 0,
        levelEarning: 0,
        levelEarningsBreakdown: { ...INITIAL_LEVEL_BREAKDOWN },
        slvBalance: 0,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
    setState((prev) => ({
      ...prev,
      accountStatus: 'Inactive',
      incomeWallet: 0,
      activationWallet: 0,
      totalEarning: 0,
      totalStaked: 0,
      levelEarning: 0,
      levelEarningsBreakdown: { ...INITIAL_LEVEL_BREAKDOWN },
      slvBalance: 0,
    }));
    setActiveSection('dashboard');
    showToast('Balances reset to initial state.');
  };

  if (!authReady || (firebaseUser && firebaseUser.emailVerified && dataLoading)) {
    return (
      <div className="min-h-screen bg-[var(--sv-bg)] flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-[var(--sv-accent)] border-t-transparent animate-spin" />
          <p className="text-xs text-[var(--sv-text-muted)]">Loading Solis Vault CRM...</p>
        </div>
      </div>
    );
  }

  // Standalone Public Solis Vault Portal (always accessible at "/")
  if (portalRoute === 'public' && (!firebaseUser || !firebaseUser.emailVerified)) {
    return (
      <SdVaultsPortal
        onCopyText={handleCopyText}
        onRequestAuth={() => navigatePortal('login')}
        onRequestAdmin={() => navigatePortal('admin')}
      />
    );
  }

  // Standalone Public Portal when explicitly navigated to "/" while signed in
  if (portalRoute === 'public' && firebaseUser && firebaseUser.emailVerified) {
    return (
      <SdVaultsPortal
        state={state}
        ownerUid={firebaseUser.uid}
        isAdmin={isAdmin}
        onNavigate={(section) => {
          if (section === 'admin') {
            navigatePortal('admin');
          } else {
            setActiveSection(section);
            navigatePortal('member');
          }
        }}
        onOpenActivateModal={() => {
          setActivateModalOpen(true);
          navigatePortal('member');
        }}
        onOpenQuickDepositModal={() => {
          setQuickDepositModalOpen(true);
          navigatePortal('member');
        }}
        onCreateTicket={handleCreateTicket}
        onSubmitDeposit={handleDeposit}
        onCopyText={handleCopyText}
        onRequestAdmin={() => navigatePortal('admin')}
        onSignOut={handleSignOut}
      />
    );
  }

  // Standalone Admin Operations Portal ("/admin")
  if (portalRoute === 'admin' && !firebaseUser) {
    return (
      <AdminPortalAuthGate
        loading={authLoading}
        error={authError}
        notice={authNotice}
        onGoogleSignIn={() => handleGoogleSignIn('login')}
        onEmailAuth={handleEmailAuth}
        onGoPublicPortal={() => navigatePortal('public')}
        onGoMemberLogin={() => navigatePortal('login')}
      />
    );
  }

  if (!firebaseUser) {
    return (
      <AuthGateView
        loading={authLoading}
        error={authError}
        errorCode={authErrorCode}
        notice={authNotice}
        onGoogleSignIn={handleGoogleSignIn}
        onEmailAuth={handleEmailAuth}
        onPasswordReset={handlePasswordReset}
        onOpenPortal={() => navigatePortal('public')}
      />
    );
  }

  if (!firebaseUser.emailVerified) {
    return (
      <EmailVerificationGate
        email={firebaseUser.email || ''}
        loading={authLoading}
        onResendVerification={handleResendVerification}
        onRefreshVerification={handleRefreshVerification}
        onSignOut={handleSignOut}
      />
    );
  }

  // Dedicated standalone Admin Portal for authenticated users on "/admin"
  if (portalRoute === 'admin') {
    if (!isAdmin) {
      return (
        <AdminPortalAccessDenied
          email={firebaseUser.email || ''}
          onGoPublicPortal={() => navigatePortal('public')}
          onGoMemberPortal={() => {
            setActiveSection('dashboard');
            navigatePortal('member');
          }}
          onSignOut={handleSignOut}
        />
      );
    }
    return (
      <>
        <AdminPortalShell
          adminEmail={firebaseUser.email || ''}
          onGoPublicPortal={() => navigatePortal('public')}
          onGoMemberPortal={() => {
            setActiveSection('dashboard');
            navigatePortal('member');
          }}
          onSignOut={handleSignOut}
        >
          <AdminConsoleView
            adminOwnerUid={firebaseUser.uid}
            withdrawals={adminWithdrawals}
            deposits={adminDeposits}
            kycSubmissions={adminKycList}
            tickets={adminTickets}
            inquiries={publicInquiries}
            members={adminMembers}
            counts={adminCounts}
            hasMore={adminHasMore}
            loadingMore={adminLoadingMore}
            onLoadMore={handleLoadMoreAdminQueue}
            loading={adminLoading}
            onRefresh={loadAdminQueues}
            onDecideWithdrawal={handleAdminDecideWithdrawal}
            onDecideDeposit={handleAdminDecideDeposit}
            onBulkDecideWithdrawals={handleAdminBulkDecideWithdrawals}
            onDecideKyc={handleAdminDecideKyc}
            onBulkDecideKyc={handleAdminBulkDecideKyc}
            onRespondTicket={handleAdminRespondTicket}
            onUpdateInquiry={handleAdminUpdateInquiry}
            onUpdateMemberControl={handleAdminUpdateMemberControl}
            onAdjustMemberBalance={handleAdminAdjustBalance}
          />
        </AdminPortalShell>
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-5 right-5 z-[120] px-4 py-2.5 rounded-xl bg-[var(--sv-surface-elevated)] border border-[var(--sv-accent-border)] shadow-xl text-xs font-semibold text-[var(--sv-text-primary)]"
          >
            {toast}
          </div>
        )}
      </>
    );
  }

  if (vaultLoadError) {
    return (
      <div className="min-h-screen bg-[var(--sv-bg)] text-[var(--sv-text-primary)] flex items-center justify-center p-4 sm:p-6">
        <div className="max-w-lg w-full bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-2xl p-6 sm:p-7 shadow-2xl space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-red-500/15 border border-red-500/30 flex items-center justify-center shrink-0 text-red-600 dark:text-red-400">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h1 className="text-base font-bold text-[var(--sv-text-primary)]">
                {vaultLoadError.title}
              </h1>
              <p className="text-xs text-[var(--sv-text-muted)] leading-relaxed">
                {vaultLoadError.detail}
              </p>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[var(--sv-input)] border border-[var(--sv-border)] text-[11px] font-mono-tabular text-[var(--sv-text-muted)] break-all">
            {vaultLoadError.raw}
          </div>

          {recoveryDiag && (
            <div
              className={`p-3 rounded-xl border text-xs ${
                recoveryDiag.ok
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                  : 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
              }`}
            >
              <strong>{recoveryDiag.ok ? 'Connected' : recoveryDiag.code}:</strong>{' '}
              {recoveryDiag.message}
            </div>
          )}

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() =>
                loadMemberData(firebaseUser).catch((err) =>
                  setVaultLoadError(parseFirestoreLoadError(err))
                )
              }
              className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] text-[var(--sv-accent-ink)] text-xs font-bold cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Retry Loading Vault</span>
            </button>
            <button
              type="button"
              onClick={async () => {
                const res = await runFirebaseDiagnostic();
                setRecoveryDiag(res);
              }}
              className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] cursor-pointer"
            >
              <Wifi className="w-3.5 h-3.5 text-[var(--sv-accent-text)]" />
              <span>Test Connection</span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-red-500/30 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const hasPasswordProvider = firebaseUser.providerData.some((p) => p.providerId === 'password');
  const hasGoogleProvider = firebaseUser.providerData.some((p) => p.providerId === 'google.com');

  return (
    <div className="min-h-screen bg-[var(--sv-bg)] text-[var(--sv-text-primary)] flex">
      <Sidebar
        activeSection={activeSection}
        isAdmin={isAdmin}
        kycStatus={state.kycStatus}
        onSelectSection={handleSelectMemberSection}
        onSignOut={handleSignOut}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <Header
          title={SECTION_TITLES[activeSection]}
          profile={state.profile}
          totalStaked={state.totalStaked}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onNavigate={handleSelectMemberSection}
          onResetDemo={handleResetDemo}
          onSignOut={handleSignOut}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1600px] w-full mx-auto space-y-4">
          {state.isFrozen && (
            <div className="bg-red-500/10 border border-red-500/35 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
                <Snowflake className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">Account Frozen by Compliance Operations</div>
                  <p className="mt-0.5 opacity-90">
                    {state.frozenReason ||
                      'Deposits, staking, vault closing, swaps, transfers, and withdrawals are suspended. Contact support for review.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveSection('support-tickets')}
                className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
              >
                Open Support Ticket
              </button>
            </div>
          )}

          {activeSection === 'dashboard' && (
            <DashboardView
              state={state}
              onNavigate={setActiveSection}
              onOpenActivateModal={() => setActivateModalOpen(true)}
              onOpenQuickDepositModal={() => setQuickDepositModalOpen(true)}
              onCopyText={handleCopyText}
            />
          )}

          {activeSection === 'customer-portal' && (
            <CustomerPortalView
              state={state}
              ownerUid={firebaseUser.uid}
              securityConfig={securityConfig}
              isAdmin={isAdmin}
              onNavigate={handleSelectMemberSection}
              onOpenActivateModal={() => setActivateModalOpen(true)}
              onOpenQuickDepositModal={() => setQuickDepositModalOpen(true)}
              onCreateTicket={handleCreateTicket}
              onSubmitDeposit={handleDeposit}
              onCopyText={handleCopyText}
              onSignOut={handleSignOut}
            />
          )}

          {activeSection === 'staking' && (
            <StakingView
              state={state}
              isAdmin={isAdmin}
              onStake={handleStake}
              onStakeSlv={handleStakeSlv}
              onCloseStake={handleCloseStake}
              onSimulateDailyYield={handleSimulateDailyYield}
              onRunBulkYieldSimulation={handleBulkDailyAccrualSimulation}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'live-markets' && <LiveMarketsView onNotify={showToast} />}

          {activeSection === 'ai-advisor' && (
            <GeminiChatView
              state={state}
              hasWithdrawalPin={securityConfig.hasWithdrawalPin}
              twoFactorEnabled={securityConfig.totpEnabled || state.profile.twoFactorEnabled}
              getAuthToken={() => firebaseUser.getIdToken()}
              onCopyText={handleCopyText}
            />
          )}

          {activeSection === 'deposit' && (
            <DepositView
              activationWallet={state.activationWallet}
              onDeposit={handleDeposit}
              onCopyText={handleCopyText}
            />
          )}

          {activeSection === 'crypto-gateway' && (
            <CryptoGatewayView
              state={state}
              ownerUid={firebaseUser.uid}
              onSubmitDeposit={handleDeposit}
              onCopyText={handleCopyText}
              onNavigate={handleSelectMemberSection}
              onNotify={showToast}
            />
          )}

          {activeSection === 'withdrawals' && (
            <WithdrawalsView
              state={state}
              hasWithdrawalPin={securityConfig.hasWithdrawalPin}
              twoFactorEnabled={securityConfig.totpEnabled || state.profile.twoFactorEnabled}
              onRequestWithdrawal={handleRequestWithdrawal}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'transfer' && (
            <TransferView
              incomeWallet={state.incomeWallet}
              activationWallet={state.activationWallet}
              slvBalance={state.slvBalance}
              totalStaked={state.totalStaked}
              onInternalTransfer={handleInternalTransfer}
              onSwapSlv={handleSwapSlv}
            />
          )}

          {activeSection === 'transactions' && (
            <TransactionsView
              state={state}
              hasMore={hasMoreTransactions}
              loadingMore={loadingMoreTransactions}
              onLoadMore={handleLoadMoreTransactions}
            />
          )}

          {activeSection === 'direct-referrals' && (
            <DirectReferralsView
              state={state}
              onCopyText={handleCopyText}
              onSimulateReferral={handleSimulateReferral}
              onRecordReferralStake={handleRecordReferralStake}
              onSyncCommissions={handleSyncNetworkCommissions}
              onBindReferralCode={handleBindReferralCode}
              hasMore={hasMoreReferrals}
              loadingMore={loadingMoreReferrals}
              onLoadMore={handleLoadMoreReferrals}
            />
          )}

          {activeSection === 'level-earnings' && <LevelEarningsView state={state} />}

          {activeSection === 'network-tree' && (
            <NetworkTreeChart state={state} onAddDownline={handleSimulateReferral} />
          )}

          {activeSection === 'profile' && (
            <ProfileView
              profile={state.profile}
              onSaveProfile={handleSaveProfile}
            />
          )}

          {activeSection === 'kyc' && (
            <KycVerificationView
              state={state}
              getAuthToken={() => firebaseUser.getIdToken()}
              onSubmitKyc={handleSubmitKyc}
            />
          )}

          {activeSection === 'wallet-address' && (
            <WalletAddressView
              addresses={state.walletAddresses}
              onAddAddress={handleAddWalletAddress}
              onRemoveAddress={handleRemoveWalletAddress}
            />
          )}

          {activeSection === 'security' && (
            <SecurityView
              twoFactorEnabled={securityConfig.totpEnabled || state.profile.twoFactorEnabled}
              securityConfig={securityConfig}
              hasPasswordProvider={hasPasswordProvider}
              hasGoogleProvider={hasGoogleProvider}
              userEmail={firebaseUser.email || state.profile.email}
              memberId={state.profile.memberId}
              securityEvents={state.securityEvents}
              onEnableTwoFactor={handleEnableTwoFactor}
              onDisableTwoFactor={handleDisableTwoFactor}
              onSaveWithdrawalPin={handleSaveWithdrawalPin}
              onChangePassword={handleChangePassword}
              onLinkPassword={handleLinkPassword}
              onCopyText={handleCopyText}
            />
          )}

          {activeSection === 'support-tickets' && (
            <SupportTicketsView
              tickets={state.supportTickets}
              onCreateTicket={handleCreateTicket}
            />
          )}

          {activeSection === 'downloads' && (
            <DownloadsView onDownload={(title) => showToast(`Downloaded ${title}.`)} />
          )}
        </main>
      </div>

      <ActivateIdModal
        open={activateModalOpen}
        memberId={state.profile.memberId}
        activationBalance={state.activationWallet}
        onClose={() => setActivateModalOpen(false)}
        onActivateNow={handleActivateId}
        onGoToDeposit={setActiveSection}
      />

      <QuickDepositModal
        open={quickDepositModalOpen}
        activationWallet={state.activationWallet}
        onClose={() => setQuickDepositModalOpen(false)}
        onCopyText={handleCopyText}
        onGoToDeposit={setActiveSection}
      />

      <CelebrationConfetti
        event={celebration}
        onComplete={() => setCelebration(null)}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[var(--sv-surface)] border border-[var(--sv-accent-border)] shadow-2xl text-xs font-medium text-[var(--sv-text-primary)]"
        >
          <CheckCircle2 className="w-4 h-4 text-[var(--sv-accent-text)] shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
