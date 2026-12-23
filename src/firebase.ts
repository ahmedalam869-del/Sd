import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const FIREBASE_RUNTIME_CONFIG = {
  projectId: firebaseConfig.projectId,
  authDomain: firebaseConfig.authDomain,
  firestoreDatabaseId: firebaseConfig.firestoreDatabaseId,
};

export interface FirebaseDiagnosticResult {
  ok: boolean;
  code: string;
  message: string;
  latencyMs: number;
  storageAvailable: boolean;
  environment: 'native-webview' | 'mobile-browser' | 'desktop-browser';
  origin: string;
  hostname: string;
}

export function detectRuntimeEnvironment(): FirebaseDiagnosticResult['environment'] {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'desktop-browser';
  }
  const ua = navigator.userAgent || '';
  const proto = window.location.protocol;
  const isCapacitorOrFile =
    proto === 'capacitor:' ||
    proto === 'ionic:' ||
    proto === 'file:' ||
    Boolean((window as unknown as { Capacitor?: unknown }).Capacitor) ||
    Boolean((window as unknown as { ReactNativeWebView?: unknown }).ReactNativeWebView) ||
    Boolean((window as unknown as { webkit?: { messageHandlers?: unknown } }).webkit?.messageHandlers);

  const isWebViewUa =
    /\bwv\b/i.test(ua) ||
    (/iPhone|iPad|iPod/i.test(ua) && !/Safari/i.test(ua)) ||
    /Android.*Version\/[\d.]+/i.test(ua);

  if (isCapacitorOrFile || isWebViewUa) {
    return 'native-webview';
  }
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) {
    return 'mobile-browser';
  }
  return 'desktop-browser';
}

export function checkWebStorageAvailable(): boolean {
  try {
    const key = '__sv_storage_test__';
    window.localStorage.setItem(key, '1');
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export async function runFirebaseDiagnostic(): Promise<FirebaseDiagnosticResult> {
  const startedAt = Date.now();
  const environment = detectRuntimeEnvironment();
  const storageAvailable = checkWebStorageAvailable();
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const hostname = typeof window !== 'undefined' ? window.location.hostname : '';

  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return {
      ok: true,
      code: 'connected',
      message: 'Connected to Firestore database and Firebase Auth SDK.',
      latencyMs: Date.now() - startedAt,
      storageAvailable,
      environment,
      origin,
      hostname,
    };
  } catch (error) {
    const raw = error instanceof Error ? error.message : String(error);
    const lower = raw.toLowerCase();
    let code = 'unknown';
    let message = raw;

    if (lower.includes('client is offline') || lower.includes('unavailable')) {
      code = 'offline';
      message =
        'Firestore client is offline or cannot reach Google servers. Check internet/VPN or verify firebase-applet-config.json.';
    } else if (lower.includes('permission') || lower.includes('insufficient')) {
      code = 'permission-denied';
      message =
        'Firestore security rules rejected the connection check. Redeploy firestore.rules or check project configuration.';
    } else if (lower.includes('quota')) {
      code = 'quota-exceeded';
      message = 'Firestore free-tier daily quota exceeded. Resets at midnight Pacific.';
    } else if (lower.includes('not_found') || lower.includes('not found')) {
      code = 'database-not-found';
      message = `Firestore database "${firebaseConfig.firestoreDatabaseId}" was not found in project "${firebaseConfig.projectId}".`;
    }

    return {
      ok: false,
      code,
      message,
      latencyMs: Date.now() - startedAt,
      storageAvailable,
      environment,
      origin,
      hostname,
    };
  }
}

export async function testConnection(): Promise<void> {
  const result = await runFirebaseDiagnostic();
  if (!result.ok) {
    console.error('Please check your Firebase configuration:', result.code, result.message);
  }
}

testConnection();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
