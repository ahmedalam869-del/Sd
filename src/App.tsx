import React, { useState, useEffect, useCallback, useRef } from 'react';
import { AlertTriangle, CheckCircle2, LogOut, RotateCcw, Wifi } from 'lucide-react';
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
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ActiveStake,
  AdminSupportTicket,
  AdminWithdrawalRecord,
  KycSubmission,
  MemberProfile,
  MemberState,
  NavSectionId,
  PayoutRecord,
  ReferralMember,
  SavedWalletAddress,
  SecurityEventRecord,
  StakingPlan,
  SupportTicket,
  TransactionRecord,
  WithdrawalRecord,
} from './types/dashboard';
import {
  ADMIN_OWNER_EMAIL,
  INITIAL_LEVEL_BREAKDOWN,
  INITIAL_MEMBER_STATE,
  LEVEL_COMMISSION_TIERS,
} from './data/initialState';
import { JURISDICTION_LAWS } from './data/jurisdictionLaws';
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
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import {
  AuthGateView,
  EmailAuthPayload,
  EmailVerificationGate,
} from './components/AuthGateView';
import { DashboardView } from './components/views/DashboardView';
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
import { JurisdictionLawsView } from './components/views/JurisdictionLawsView';
import { KycSubmitPayload, KycVerificationView } from './components/views/KycVerificationView';
import { AdminConsoleView } from './components/views/AdminConsoleView';
import { LiveMarketsView } from './components/LiveStockMarketPanel';
import { NetworkTreeChart } from './components/NetworkTreeChart';
import { ActivateIdModal } from './components/ActivateIdModal';

const SECTION_TITLES: Record<NavSectionId, string> = {
  dashboard: 'Member Dashboard',
  staking: 'Staking Vaults',
  'live-markets': 'Live Crypto & Stock Market',
  deposit: 'Deposit Funds',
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
  jurisdictions: 'Jurisdiction Laws',
  downloads: 'Downloads & Resources',
  admin: 'Admin Operations Console',
};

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
  const [activeSection, setActiveSection] = useState<NavSectionId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activateModalOpen, setActivateModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Admin queues state (strictly loaded only for verified owner admin)
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminWithdrawals, setAdminWithdrawals] = useState<AdminWithdrawalRecord[]>([]);
  const [adminKycList, setAdminKycList] = useState<KycSubmission[]>([]);
  const [adminTickets, setAdminTickets] = useState<AdminSupportTicket[]>([]);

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
        const referredBy = pendingReferralRef.current;
        pendingReferralRef.current = '';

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
        if (referredBy) {
          newUserPayload.referredBy = referredBy.slice(0, 32);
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

      const fetchSub = async <T,>(subName: string): Promise<T[]> => {
        const subPath = `users/${uid}/${subName}`;
        try {
          const q = query(
            collection(db, 'users', uid, subName),
            where('ownerId', '==', uid),
            limit(50)
          );
          const snap = await getDocs(q);
          return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as T);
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

      const [
        transactions,
        payouts,
        withdrawals,
        activeStakes,
        walletAddresses,
        supportTickets,
        referrals,
        securityEvents,
        kycSubmission,
      ] = await Promise.all([
        fetchSub<TransactionRecord>('transactions'),
        fetchSub<PayoutRecord>('payouts'),
        fetchSub<WithdrawalRecord>('withdrawals'),
        fetchSub<ActiveStake>('stakes'),
        fetchSub<SavedWalletAddress>('walletAddresses'),
        fetchSub<SupportTicket>('supportTickets'),
        fetchSub<ReferralMember>('referrals'),
        fetchSub<SecurityEventRecord>('securityEvents'),
        fetchKyc(),
      ]);

      const byNewestId = <T extends { id: string }>(arr: T[]) =>
        [...arr].sort((a, b) => b.id.localeCompare(a.id));

      setState({
        profile: baseProfile,
        accountStatus,
        kycStatus,
        kycTier,
        kycNote,
        incomeWallet,
        activationWallet,
        totalEarning,
        totalStaked,
        levelEarning,
        levelEarningsBreakdown,
        slvBalance,
        transactions: byNewestId(transactions),
        payouts: byNewestId(payouts),
        withdrawals: byNewestId(withdrawals),
        activeStakes: byNewestId(activeStakes),
        walletAddresses: byNewestId(walletAddresses),
        supportTickets: byNewestId(supportTickets),
        referrals: byNewestId(referrals),
        securityEvents: byNewestId(securityEvents),
        kycSubmission,
      });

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
  }, [logSecurityEvent]);

  const loadAdminQueues = useCallback(async () => {
    if (!isAdmin) return;
    setAdminLoading(true);
    try {
      const [wdSnap, kycSnap, tkSnap] = await Promise.all([
        getDocs(query(collection(db, 'adminWithdrawals'), limit(50))),
        getDocs(query(collection(db, 'kycSubmissions'), limit(50))),
        getDocs(query(collection(db, 'adminTickets'), limit(50))),
      ]);

      const byNewest = <T extends { id: string }>(arr: T[]) =>
        [...arr].sort((a, b) => b.id.localeCompare(a.id));

      setAdminWithdrawals(
        byNewest(
          wdSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminWithdrawalRecord, 'id'>) }))
        )
      );
      setAdminKycList(
        kycSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<KycSubmission, 'id'>) }))
      );
      setAdminTickets(
        byNewest(
          tkSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AdminSupportTicket, 'id'>) }))
        )
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'adminQueues');
    } finally {
      setAdminLoading(false);
    }
  }, [isAdmin]);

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
    if (activeSection === 'admin' && isAdmin) {
      loadAdminQueues().catch((err) => {
        showToast(parseFirestoreLoadError(err).title);
      });
    }
  }, [activeSection, isAdmin, loadAdminQueues, showToast]);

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

  const isJurisdictionRestricted = (countryName: string) => {
    const matched = JURISDICTION_LAWS.find(
      (j) => j.country.toLowerCase() === countryName.trim().toLowerCase()
    );
    return matched?.status === 'Restricted';
  };

  const handleActivateId = async (useBalance: boolean) => {
    if (!firebaseUser) return;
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
      batch.update(doc(db, 'users', uid), {
        accountStatus: 'Active',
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
      accountStatus: 'Active',
      activationWallet: nextActivation,
      transactions: [newTx, ...prev.transactions],
    }));
    setActivateModalOpen(false);
    showToast(`Member ID ${state.profile.memberId} is now Active.`);
  };

  const handleDeposit = async (amount: number, networkLabel: string, txHash: string) => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;
    const today = formatDateShort();
    const txId = `dep-${Date.now()}`;
    const nextActivation = state.activationWallet + amount;
    const newTx: TransactionRecord = {
      id: txId,
      type: 'Deposit',
      description: `${networkLabel} deposit (${txHash.slice(0, 10)}...)`,
      amount,
      currency: 'USD',
      status: 'Completed',
      date: today,
      txHash,
    };

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uid), {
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
        txHash,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }

    setState((prev) => ({
      ...prev,
      activationWallet: nextActivation,
      transactions: [newTx, ...prev.transactions],
    }));
    showToast(`$${amount.toFixed(2)} credited to Activation Wallet.`);
  };

  const handleStake = async (plan: StakingPlan, amount: number) => {
    if (!firebaseUser) return;
    if (state.kycStatus !== 'Approved' || isJurisdictionRestricted(state.profile.country)) {
      showToast('KYC approval in a permitted jurisdiction is required before staking.');
      return;
    }
    const uid = firebaseUser.uid;
    const today = formatDateShort();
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
      dailyRate: plan.dailyYieldPercent,
      durationDays: plan.durationDays,
      slvCredited: slvCredit,
      accruedProfit: 0,
      startDate: today,
      status: 'Running',
    };
    const txStake: TransactionRecord = {
      id: txStkId,
      type: 'Staking',
      description: `Allocated to ${plan.name} (${plan.durationDays}d)`,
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
    showToast(`Staked $${amount.toFixed(2)} and auto-credited ${slvCredit.toFixed(4)} SLV.`);
  };

  const handleSimulateDailyYield = async () => {
    if (!firebaseUser || state.activeStakes.length === 0) return;
    const uid = firebaseUser.uid;
    const today = formatDateShort();
    let totalYield = 0;
    const updatedStakes = state.activeStakes.map((s) => {
      const profit = s.principal * (s.dailyRate / 100);
      totalYield += profit;
      return { ...s, accruedProfit: s.accruedProfit + profit };
    });

    const nextIncome = state.incomeWallet + totalYield;
    const nextTotalEarning = state.totalEarning + totalYield;
    const payId = `pay-${Date.now()}`;
    const txId = `tx-pay-${Date.now()}`;

    const newPayout: PayoutRecord = {
      id: payId,
      type: 'Staking Yield',
      amount: totalYield,
      status: 'Completed',
      date: today,
    };
    const newTx: TransactionRecord = {
      id: txId,
      type: 'Payout',
      description: 'Daily vault staking yield credited to Income Wallet',
      amount: totalYield,
      currency: 'USD',
      status: 'Completed',
      date: today,
    };

    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'users', uid), {
        incomeWallet: nextIncome,
        totalEarning: nextTotalEarning,
        updatedAt: serverTimestamp(),
      });
      updatedStakes.forEach((s) => {
        if (s.status !== 'Completed') {
          batch.update(doc(db, 'users', uid, 'stakes', s.id), {
            accruedProfit: s.accruedProfit,
            status: s.status,
            updatedAt: serverTimestamp(),
          });
        }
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
      activeStakes: updatedStakes,
      payouts: [newPayout, ...prev.payouts],
      transactions: [newTx, ...prev.transactions],
    }));
    showToast('Daily staking payout credited to Income Wallet.');
  };

  const handleRequestWithdrawal = async (amount: number, network: string, address: string) => {
    if (!firebaseUser) return;
    if (state.kycStatus !== 'Approved' || isJurisdictionRestricted(state.profile.country)) {
      showToast('KYC approval in a permitted jurisdiction is required before withdrawing.');
      return;
    }
    const uid = firebaseUser.uid;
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
    }

    setState((prev) => ({
      ...prev,
      incomeWallet: nextIncome,
      withdrawals: [newWd, ...prev.withdrawals],
      transactions: [newTx, ...prev.transactions],
    }));
    showToast(`Withdrawal request for $${amount.toFixed(2)} queued for Admin approval.`);
  };

  const handleInternalTransfer = async (
    amount: number,
    mode: 'to-activation' | 'p2p',
    recipientId?: string
  ) => {
    if (!firebaseUser) return;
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
      jurisdictionStatus: payload.jurisdictionStatus,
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

  const handleToggleTwoFactor = async () => {
    if (!firebaseUser) return;
    const uid = firebaseUser.uid;
    const next = !state.profile.twoFactorEnabled;
    try {
      await updateDoc(doc(db, 'users', uid), {
        twoFactorEnabled: next,
        updatedAt: serverTimestamp(),
      });
      await logSecurityEvent(
        uid,
        next ? '2FA Enabled' : '2FA Disabled',
        next ? 'TOTP authenticator protection verified & enabled' : 'TOTP authenticator disabled',
        'TOTP Authenticator'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, twoFactorEnabled: next },
    }));
    showToast(next ? 'Two-Factor Authentication enabled.' : 'Two-Factor Authentication disabled.');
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
        onSelectSection={setActiveSection}
        onSignOut={handleSignOut}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <Header
          title={SECTION_TITLES[activeSection]}
          profile={state.profile}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onNavigate={setActiveSection}
          onResetDemo={handleResetDemo}
          onSignOut={handleSignOut}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1600px] w-full mx-auto">
          {activeSection === 'dashboard' && (
            <DashboardView
              state={state}
              onNavigate={setActiveSection}
              onOpenActivateModal={() => setActivateModalOpen(true)}
              onCopyText={handleCopyText}
            />
          )}

          {activeSection === 'staking' && (
            <StakingView
              state={state}
              onStake={handleStake}
              onSimulateDailyYield={handleSimulateDailyYield}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'live-markets' && <LiveMarketsView onNotify={showToast} />}

          {activeSection === 'deposit' && (
            <DepositView
              activationWallet={state.activationWallet}
              onDeposit={handleDeposit}
              onCopyText={handleCopyText}
            />
          )}

          {activeSection === 'withdrawals' && (
            <WithdrawalsView
              state={state}
              onRequestWithdrawal={handleRequestWithdrawal}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'transfer' && (
            <TransferView
              incomeWallet={state.incomeWallet}
              activationWallet={state.activationWallet}
              onInternalTransfer={handleInternalTransfer}
            />
          )}

          {activeSection === 'transactions' && <TransactionsView state={state} />}

          {activeSection === 'direct-referrals' && (
            <DirectReferralsView
              state={state}
              onCopyText={handleCopyText}
              onSimulateReferral={handleSimulateReferral}
              onRecordReferralStake={handleRecordReferralStake}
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
              onOpenJurisdictions={setActiveSection}
            />
          )}

          {activeSection === 'kyc' && (
            <KycVerificationView
              state={state}
              getAuthToken={() => firebaseUser.getIdToken()}
              onSubmitKyc={handleSubmitKyc}
              onNavigate={setActiveSection}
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
              twoFactorEnabled={state.profile.twoFactorEnabled}
              hasPasswordProvider={hasPasswordProvider}
              hasGoogleProvider={hasGoogleProvider}
              userEmail={firebaseUser.email || state.profile.email}
              securityEvents={state.securityEvents}
              onToggleTwoFactor={handleToggleTwoFactor}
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

          {activeSection === 'jurisdictions' && (
            <JurisdictionLawsView
              currentCountry={state.profile.country}
              onSetProfileCountry={(country) => handleSaveProfile({ country })}
              onNotify={showToast}
            />
          )}

          {activeSection === 'downloads' && (
            <DownloadsView onDownload={(title) => showToast(`Downloaded ${title}.`)} />
          )}

          {activeSection === 'admin' && isAdmin && (
            <AdminConsoleView
              withdrawals={adminWithdrawals}
              kycSubmissions={adminKycList}
              tickets={adminTickets}
              loading={adminLoading}
              onRefresh={loadAdminQueues}
              onDecideWithdrawal={handleAdminDecideWithdrawal}
              onDecideKyc={handleAdminDecideKyc}
              onRespondTicket={handleAdminRespondTicket}
            />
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
