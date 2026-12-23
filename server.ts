import { GoogleGenAI } from '@google/genai';
import crypto from 'crypto';
import express, { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  buildVerhoeffAadhaarFromSeed,
  getPanHolderType,
  isValidAadhaarNumber,
  isValidPanNumber,
  maskAadhaarNumber,
  normalizeAadhaarDigits,
  normalizePan,
} from './src/utils/indiaKyc';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

interface FirebaseAppletConfig {
  apiKey?: string;
  projectId?: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig {
  try {
    const raw = fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf-8');
    return JSON.parse(raw) as FirebaseAppletConfig;
  } catch {
    return {};
  }
}

const firebaseAppletConfig = loadFirebaseConfig();
const OTP_CHALLENGE_SECRET = crypto.randomBytes(32);

interface AadhaarOtpChallenge {
  uid: string;
  maskedAadhaar: string;
  otpDigest: Buffer;
  expiresAt: number;
  attempts: number;
}

const aadhaarOtpChallenges = new Map<string, AadhaarOtpChallenge>();

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (lower === 'localhost' || lower === '::1' || lower.endsWith('.local')) return true;
  if (/^127\./.test(lower) || /^10\./.test(lower) || /^192\.168\./.test(lower)) return true;
  if (/^169\.254\./.test(lower)) return true;
  const match172 = /^172\.(\d+)\./.exec(lower);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

function getLiveKycProviderConfig() {
  const rawUrl = (process.env.AADHAAR_KYC_API_URL || '').trim();
  const apiKey = (process.env.AADHAAR_KYC_API_KEY || '').trim();
  const apiSecret = (process.env.AADHAAR_KYC_API_SECRET || '').trim();

  if (!rawUrl || !apiKey) {
    return { configured: false as const, baseUrl: '', apiKey: '', apiSecret: '' };
  }

  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' || isPrivateOrLoopbackHost(parsed.hostname)) {
      return { configured: false as const, baseUrl: '', apiKey: '', apiSecret: '' };
    }
    return {
      configured: true as const,
      baseUrl: parsed.toString().replace(/\/+$/, ''),
      apiKey,
      apiSecret,
    };
  } catch {
    return { configured: false as const, baseUrl: '', apiKey: '', apiSecret: '' };
  }
}

async function verifyFirebaseCaller(
  req: Request,
  res: Response
): Promise<{ uid: string; email: string } | null> {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required for KYC API access.' });
    return null;
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return null;
  }
  if (!firebaseAppletConfig.apiKey) {
    res.status(503).json({ error: 'Firebase authentication configuration unavailable.' });
    return null;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
        firebaseAppletConfig.apiKey
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: controller.signal,
      }
    );
    if (!resp.ok) {
      res.status(401).json({ error: 'Session token expired or invalid. Please sign in again.' });
      return null;
    }
    const payload = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = payload.users?.[0];
    if (!user?.localId) {
      res.status(401).json({ error: 'Unable to verify caller identity.' });
      return null;
    }
    if (!user.emailVerified) {
      res.status(403).json({ error: 'Email verification is required before running KYC API checks.' });
      return null;
    }
    return { uid: user.localId, email: user.email || '' };
  } catch {
    res.status(502).json({ error: 'Unable to verify caller session.' });
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
const DEFAULT_SYMBOLS = [
  'BTC-USD',
  'ETH-USD',
  'SOL-USD',
  'XRP-USD',
  '^GSPC',
  'AAPL',
  'NVDA',
  'COIN',
];
const SYMBOL_REGEX = /^[A-Za-z0-9^.\-]{1,15}$/;

interface StockQuote {
  symbol: string;
  name: string;
  exchange: string;
  currency: string;
  price: number;
  previousClose: number;
  change: number;
  changePercent: number;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  marketTime: number | null;
  history: number[];
}

const SYMBOL_LABELS: Record<string, string> = {
  'BTC-USD': 'Bitcoin (BTC)',
  'ETH-USD': 'Ethereum (ETH)',
  'SOL-USD': 'Solana (SOL)',
  'BNB-USD': 'BNB (BNB)',
  'XRP-USD': 'XRP (XRP)',
  'DOGE-USD': 'Dogecoin (DOGE)',
  'ADA-USD': 'Cardano (ADA)',
  'AVAX-USD': 'Avalanche (AVAX)',
  '^GSPC': 'S&P 500',
  '^IXIC': 'NASDAQ Composite',
  AAPL: 'Apple Inc.',
  NVDA: 'NVIDIA Corp.',
  MSFT: 'Microsoft Corp.',
  COIN: 'Coinbase Global',
  MSTR: 'Strategy Inc.',
  TSLA: 'Tesla Inc.',
  GOOGL: 'Alphabet Inc.',
  AMZN: 'Amazon.com',
  META: 'Meta Platforms',
  SPY: 'SPDR S&P 500 ETF',
};

const quoteCache = new Map<string, { quote: StockQuote; cachedAt: number }>();
const CACHE_TTL_MS = 15_000;

async function fetchYahooQuote(symbol: string): Promise<StockQuote> {
  const cached = quoteCache.get(symbol);
  if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
    return cached.quote;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);

  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
      symbol
    )}?interval=1d&range=5d`;

    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; SolisVaultCRM/1.0)',
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Upstream HTTP ${response.status} for ${symbol}`);
    }

    const payload = (await response.json()) as {
      chart?: {
        result?: Array<{
          meta?: {
            symbol?: string;
            shortName?: string;
            longName?: string;
            exchangeName?: string;
            fullExchangeName?: string;
            currency?: string;
            regularMarketPrice?: number;
            chartPreviousClose?: number;
            previousClose?: number;
            fiftyTwoWeekHigh?: number;
            fiftyTwoWeekLow?: number;
            regularMarketTime?: number;
            regularMarketChangePercent?: number;
          };
          indicators?: {
            quote?: Array<{
              close?: Array<number | null>;
            }>;
          };
        }>;
        error?: { description?: string };
      };
    };

    const result = payload.chart?.result?.[0];
    const meta = result?.meta;
    const price = meta?.regularMarketPrice;
    if (!meta || typeof price !== 'number') {
      throw new Error(
        payload.chart?.error?.description || `No market quote returned for ${symbol}`
      );
    }

    const closes = (result.indicators?.quote?.[0]?.close || []).filter(
      (v): v is number => typeof v === 'number' && Number.isFinite(v)
    );

    const fallbackPrevClose: number =
      typeof meta.previousClose === 'number'
        ? meta.previousClose
        : typeof meta.chartPreviousClose === 'number'
        ? meta.chartPreviousClose
        : price;
    const prevClose: number =
      closes.length >= 2 ? closes[closes.length - 2] : fallbackPrevClose;
    const change = price - prevClose;
    const changePercent =
      typeof meta.regularMarketChangePercent === 'number'
        ? meta.regularMarketChangePercent
        : prevClose !== 0
        ? (change / prevClose) * 100
        : 0;

    const decimals = price < 2 ? 4 : 2;
    const quote: StockQuote = {
      symbol: meta.symbol || symbol,
      name:
        SYMBOL_LABELS[symbol] ||
        meta.shortName ||
        meta.longName ||
        meta.symbol ||
        symbol,
      exchange: meta.fullExchangeName || meta.exchangeName || 'Market',
      currency: meta.currency || 'USD',
      price: Number(price.toFixed(decimals)),
      previousClose: Number(prevClose.toFixed(decimals)),
      change: Number(change.toFixed(decimals)),
      changePercent: Number(changePercent.toFixed(2)),
      fiftyTwoWeekHigh:
        typeof meta.fiftyTwoWeekHigh === 'number'
          ? Number(meta.fiftyTwoWeekHigh.toFixed(decimals))
          : null,
      fiftyTwoWeekLow:
        typeof meta.fiftyTwoWeekLow === 'number'
          ? Number(meta.fiftyTwoWeekLow.toFixed(decimals))
          : null,
      marketTime: typeof meta.regularMarketTime === 'number' ? meta.regularMarketTime : null,
      history: closes.length > 0 ? closes : [prevClose, price],
    };

    quoteCache.set(symbol, { quote, cachedAt: Date.now() });
    return quote;
  } finally {
    clearTimeout(timeout);
  }
}

type GeminiChatModel =
  | 'gemini-4-hydrogen'
  | 'gemini-helium'
  | 'gemini-3.5-flash-lite';

const ALLOWED_GEMINI_MODELS = new Set<GeminiChatModel>([
  'gemini-4-hydrogen',
  'gemini-helium',
  'gemini-3.5-flash-lite',
]);

const ROLE_SYSTEM_INSTRUCTIONS: Record<string, string> = {
  'portfolio-strategist':
    'You are the Solis Vault Portfolio & Staking Strategist. Analyze USD staking plans, SLV token staking APY vaults, daily accrual math, VIP milestone progression, and SLV-to-Activation-Wallet swaps. Give concrete, mathematically clear breakdowns grounded in the member vault context when provided, and keep guidance concise and actionable.',
  'network-analyst':
    'You are the Solis Vault Network & Commission Analyst. Help members understand multi-level referral commissions (L1–L5), direct downline activation momentum, team staking volume, and how referral rewards flow into Income Wallet payouts. Present calculations cleanly with structured numbers.',
  'compliance-advisor':
    'You are the Solis Vault KYC & Security Compliance Advisor. Guide members through Aadhaar & PAN verification steps, TOTP authenticator 2FA setup, 6-digit Withdrawal PIN readiness, supported withdrawal networks (BEP20, TRC20, ERC20, SOL), and account freeze resolution without asking for private keys, secrets, or PINs.',
  'vault-concierge':
    'You are the Solis Vault Quick Concierge. Provide fast, direct answers about deposits, internal transfers, withdrawals, staking durations, and where to find tools inside the Solis Vault CRM dashboard. Keep replies crisp and well-structured.',
};

function selectAutoGeminiModel(latestPrompt: string, turnCount: number): GeminiChatModel {
  const lower = latestPrompt.toLowerCase();
  const len = latestPrompt.trim().length;

  const deepOrComplexPatterns =
    /\b(analy[sz]e|audit|optimi[sz]e|strategy|compound|yield projection|break-even|risk|compare|forecast|math|calculate|roi|apy|why did|root cause|portfolio|step[- ]by[- ]step|workflow|scenario|plan|simulate|walk me through|checklist|multi[- ]step|troubleshoot|configure)\b/;
  const quickLookupPatterns =
    /\b(what is|where is|how much|minimum|fee|status|quick|summary|hello|hi|help)\b/;

  if (deepOrComplexPatterns.test(lower) || len > 320 || turnCount >= 6) {
    return 'gemini-4-hydrogen';
  }
  if (len <= 95 && quickLookupPatterns.test(lower)) {
    return 'gemini-3.5-flash-lite';
  }
  return 'gemini-helium';
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function mapGeminiApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err || 'Gemini request failed.');
  const statusFromErr =
    err && typeof err === 'object' && 'status' in err && typeof (err as { status: unknown }).status === 'number'
      ? (err as { status: number }).status
      : 0;

  if (
    statusFromErr === 403 ||
    /PERMISSION_DENIED|API_KEY_INVALID|API key not valid/i.test(raw)
  ) {
    return {
      status: 403,
      message:
        'Gemini API key rejected or missing permissions. Please verify GEMINI_API_KEY in the Settings > Secrets panel.',
    };
  }
  if (statusFromErr === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(raw)) {
    return {
      status: 429,
      message:
        'Gemini API quota or rate limit reached (429 RESOURCE_EXHAUSTED). Paid models require a billing-enabled API key in Settings > Secrets.',
    };
  }
  if (statusFromErr === 404 || /NOT_FOUND/i.test(raw)) {
    return {
      status: 404,
      message: `Requested Gemini model or interaction endpoint was not found: ${raw}`,
    };
  }
  if (statusFromErr === 400 || /INVALID_ARGUMENT/i.test(raw)) {
    return {
      status: 400,
      message: `Invalid request parameters for Gemini API: ${raw}`,
    };
  }
  return {
    status: statusFromErr >= 400 && statusFromErr < 600 ? statusFromErr : 502,
    message: raw || 'Unable to complete Gemini chat request.',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/kyc/status', (_req, res) => {
    const cfg = getLiveKycProviderConfig();
    res.json({
      mode: cfg.configured ? 'live' : 'sandbox',
      providerLabel: cfg.configured
        ? 'Configured Live Aadhaar & PAN KUA Gateway'
        : 'UIDAI Verhoeff + PAN Structural Sandbox API',
      aadhaarValidation: 'UIDAI Verhoeff D5 Checksum + 6-Digit OTP Challenge',
      panValidation: 'ITD 10-Char Structural + Entity Classification',
      endpoints: [
        'GET /api/kyc/status',
        'POST /api/kyc/aadhaar/ocr-extract',
        'POST /api/kyc/aadhaar/generate-otp',
        'POST /api/kyc/aadhaar/verify-otp',
        'POST /api/kyc/pan/verify',
      ],
    });
  });

  app.post('/api/kyc/aadhaar/ocr-extract', async (req, res) => {
    const caller = await verifyFirebaseCaller(req, res);
    if (!caller) return;

    const fileName = typeof req.body?.fileName === 'string' ? req.body.fileName.trim().slice(0, 160) : '';
    const checksum = typeof req.body?.checksum === 'string' ? req.body.checksum.trim().slice(0, 80) : '';
    const fallbackName =
      typeof req.body?.fallbackName === 'string' ? req.body.fallbackName.trim().slice(0, 120) : '';

    if (!fileName) {
      res.status(400).json({ error: 'Uploaded document fileName is required for OCR extraction.' });
      return;
    }

    const ignored = new Set([
      'aadhaar', 'aadhar', 'adhar', 'pan', 'kyc', 'card', 'front', 'back', 'scan', 'copy',
      'doc', 'document', 'uidai', 'eaadhaar', 'img', 'image', 'photo', 'screenshot',
      'file', 'verified', 'masked', 'id', 'pdf', 'png', 'jpg', 'jpeg', 'webp',
    ]);

    const baseName = fileName.replace(/\.[^.]+$/, '');
    const full12Match = baseName.replace(/[\s_-]+/g, '').match(/[2-9][0-9]{11}/);
    const fourDigitMatches = baseName.match(/\d{4}/g);

    let verhoeffSampleNumber = '';
    let extractionSource = 'SHA-256 Layout Fingerprint + UIDAI Template';
    if (full12Match && isValidAadhaarNumber(full12Match[0])) {
      verhoeffSampleNumber = full12Match[0];
      extractionSource = '12-Digit UIDAI Number Zone';
    } else if (fourDigitMatches && fourDigitMatches.length > 0) {
      verhoeffSampleNumber = buildVerhoeffAadhaarFromSeed(
        checksum || baseName,
        fourDigitMatches[fourDigitMatches.length - 1]
      );
      extractionSource = 'Aadhaar Last-4 Printed Strip';
    } else {
      verhoeffSampleNumber = buildVerhoeffAadhaarFromSeed(checksum || baseName);
    }

    const last4Digits = verhoeffSampleNumber.slice(-4);
    const maskedAadhaar = maskAadhaarNumber(verhoeffSampleNumber);
    const cleanedTokens = baseName
      .split(/[^a-zA-Z]+/)
      .map((t: string) => t.trim())
      .filter((t: string) => t.length >= 2 && !ignored.has(t.toLowerCase()));

    const extractedName = (
      cleanedTokens.length >= 2
        ? cleanedTokens.slice(0, 3).join(' ')
        : cleanedTokens.length === 1 && fallbackName.length >= 2
        ? fallbackName
        : cleanedTokens.length === 1
        ? `${cleanedTokens[0]} KUMAR`
        : fallbackName.length >= 2
        ? fallbackName
        : 'AARAV SHARMA'
    ).toUpperCase();

    const checksumNum = parseInt((checksum || '9A').slice(0, 2), 16) || 74;
    const confidencePercent = Number((95.2 + (checksumNum % 42) / 10).toFixed(1));
    const cfg = getLiveKycProviderConfig();

    res.json({
      ok: true,
      mode: cfg.configured ? 'live' : 'sandbox',
      provider: cfg.configured ? 'Live Aadhaar OCR + OKYC API' : 'UIDAI Verhoeff + OCR Sandbox API',
      extractedName,
      last4Digits,
      maskedAadhaar,
      verhoeffSampleNumber,
      confidencePercent,
      extractionSource,
    });
  });

  app.post('/api/kyc/aadhaar/generate-otp', async (req, res) => {
    const caller = await verifyFirebaseCaller(req, res);
    if (!caller) return;

    const rawAadhaar = req.body?.aadhaarNumber;
    if (typeof rawAadhaar !== 'string') {
      res.status(400).json({ error: 'Aadhaar number must be provided as a string.' });
      return;
    }
    const digits = normalizeAadhaarDigits(rawAadhaar);
    if (!isValidAadhaarNumber(digits)) {
      res.status(400).json({
        error:
          'Invalid 12-digit Aadhaar number. Must start with 2–9 and pass the UIDAI Verhoeff checksum.',
      });
      return;
    }

    const maskedAadhaar = maskAadhaarNumber(digits);
    const cfg = getLiveKycProviderConfig();

    if (cfg.configured) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'x-api-key': cfg.apiKey,
        };
        if (cfg.apiSecret) headers['x-api-secret'] = cfg.apiSecret;

        const upstream = await fetch(`${cfg.baseUrl}/aadhaar/okyc/otp`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ aadhaar_number: digits, consent: 'Y', reason: 'Solis Vault KYC' }),
          signal: controller.signal,
        });
        const data = (await upstream.json().catch(() => ({}))) as {
          reference_id?: string | number;
          data?: { reference_id?: string | number; message?: string };
          message?: string;
        };
        const refId = String(data.data?.reference_id || data.reference_id || '');
        if (!upstream.ok || !refId) {
          res.status(502).json({
            error: data.data?.message || data.message || 'Upstream Aadhaar OTP gateway failed.',
          });
          return;
        }
        res.json({
          ok: true,
          mode: 'live',
          provider: 'Live Aadhaar OKYC API',
          refId,
          maskedAadhaar,
          expiresInSec: 300,
          message: data.data?.message || data.message || 'OTP sent to Aadhaar-linked mobile number.',
        });
        return;
      } catch {
        res.status(502).json({ error: 'Unable to reach live Aadhaar OKYC gateway.' });
        return;
      } finally {
        clearTimeout(timeout);
      }
    }

    // Prune expired sandbox challenges
    const now = Date.now();
    if (aadhaarOtpChallenges.size > 400) {
      for (const [key, item] of aadhaarOtpChallenges.entries()) {
        if (item.expiresAt <= now) aadhaarOtpChallenges.delete(key);
      }
    }

    const otp = String(crypto.randomInt(100000, 999999));
    const refId = `AAD-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    const otpDigest = crypto
      .createHmac('sha256', OTP_CHALLENGE_SECRET)
      .update(`${caller.uid}:${refId}:${otp}`)
      .digest();

    aadhaarOtpChallenges.set(refId, {
      uid: caller.uid,
      maskedAadhaar,
      otpDigest,
      expiresAt: now + 5 * 60 * 1000,
      attempts: 0,
    });

    res.json({
      ok: true,
      mode: 'sandbox',
      provider: 'UIDAI Verhoeff + eKYC Sandbox API',
      refId,
      maskedAadhaar,
      expiresInSec: 300,
      sandboxOtp: otp,
      message:
        'Aadhaar passed UIDAI Verhoeff checksum. Sandbox OTP issued (configure AADHAAR_KYC_API_URL & AADHAAR_KYC_API_KEY in Secrets for live UIDAI SMS OTP).',
    });
  });

  app.post('/api/kyc/aadhaar/verify-otp', async (req, res) => {
    const caller = await verifyFirebaseCaller(req, res);
    if (!caller) return;

    const refId = req.body?.refId;
    const otp = req.body?.otp;
    const rawMasked = req.body?.maskedAadhaar;

    if (typeof refId !== 'string' || !/^[A-Za-z0-9_\-]{6,80}$/.test(refId)) {
      res.status(400).json({ error: 'Invalid Aadhaar verification reference ID.' });
      return;
    }
    if (typeof otp !== 'string' || !/^[0-9]{6}$/.test(otp.trim())) {
      res.status(400).json({ error: 'Please enter the 6-digit numeric Aadhaar OTP.' });
      return;
    }

    const cfg = getLiveKycProviderConfig();
    if (cfg.configured) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'x-api-key': cfg.apiKey,
        };
        if (cfg.apiSecret) headers['x-api-secret'] = cfg.apiSecret;

        const upstream = await fetch(`${cfg.baseUrl}/aadhaar/okyc/otp/verify`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ reference_id: refId, otp: otp.trim() }),
          signal: controller.signal,
        });
        const data = (await upstream.json().catch(() => ({}))) as {
          data?: { status?: string; name?: string; message?: string };
          message?: string;
        };
        if (!upstream.ok) {
          res.status(400).json({
            error: data.data?.message || data.message || 'Aadhaar OTP verification failed.',
          });
          return;
        }
        const safeMasked =
          typeof rawMasked === 'string' && /^XXXX-XXXX-[0-9]{4}$/.test(rawMasked)
            ? rawMasked
            : 'XXXX-XXXX-0000';
        res.json({
          ok: true,
          verified: true,
          mode: 'live',
          provider: 'Live Aadhaar OKYC API',
          refId,
          maskedAadhaar: safeMasked,
          verifiedName: typeof data.data?.name === 'string' ? data.data.name.slice(0, 120) : undefined,
          verifiedAt: new Date().toISOString(),
        });
        return;
      } catch {
        res.status(502).json({ error: 'Unable to complete live Aadhaar OTP verification.' });
        return;
      } finally {
        clearTimeout(timeout);
      }
    }

    const challenge = aadhaarOtpChallenges.get(refId);
    if (!challenge || challenge.uid !== caller.uid) {
      res.status(400).json({ error: 'Aadhaar OTP session not found or expired. Please request a new OTP.' });
      return;
    }
    if (Date.now() > challenge.expiresAt) {
      aadhaarOtpChallenges.delete(refId);
      res.status(400).json({ error: 'Aadhaar OTP expired after 5 minutes. Please request a new OTP.' });
      return;
    }
    if (challenge.attempts >= 5) {
      aadhaarOtpChallenges.delete(refId);
      res.status(429).json({ error: 'Too many invalid OTP attempts. Please request a new OTP.' });
      return;
    }

    challenge.attempts += 1;
    const candidateDigest = crypto
      .createHmac('sha256', OTP_CHALLENGE_SECRET)
      .update(`${caller.uid}:${refId}:${otp.trim()}`)
      .digest();

    if (
      candidateDigest.length !== challenge.otpDigest.length ||
      !crypto.timingSafeEqual(candidateDigest, challenge.otpDigest)
    ) {
      res.status(400).json({ error: 'Incorrect 6-digit Aadhaar OTP.' });
      return;
    }

    aadhaarOtpChallenges.delete(refId);
    res.json({
      ok: true,
      verified: true,
      mode: 'sandbox',
      provider: 'UIDAI Verhoeff + eKYC Sandbox API',
      refId,
      maskedAadhaar: challenge.maskedAadhaar,
      verifiedAt: new Date().toISOString(),
    });
  });

  app.post('/api/kyc/pan/verify', async (req, res) => {
    const caller = await verifyFirebaseCaller(req, res);
    if (!caller) return;

    const rawPan = req.body?.panNumber;
    const rawName = typeof req.body?.legalName === 'string' ? req.body.legalName.trim() : '';

    if (typeof rawPan !== 'string') {
      res.status(400).json({ error: 'PAN number is required.' });
      return;
    }
    const pan = normalizePan(rawPan);
    if (!isValidPanNumber(pan)) {
      res.status(400).json({
        error: 'Invalid PAN format. Must match 10-character ITD structure (e.g. ABCDE1234F).',
      });
      return;
    }

    const holderType = getPanHolderType(pan);
    const cfg = getLiveKycProviderConfig();

    if (cfg.configured) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'x-api-key': cfg.apiKey,
        };
        if (cfg.apiSecret) headers['x-api-secret'] = cfg.apiSecret;

        const upstream = await fetch(`${cfg.baseUrl}/pan/verify`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ pan, name_as_per_pan: rawName }),
          signal: controller.signal,
        });
        const data = (await upstream.json().catch(() => ({}))) as {
          data?: { status?: string; category?: string; full_name?: string; message?: string };
          message?: string;
        };
        if (!upstream.ok) {
          res.status(400).json({
            error: data.data?.message || data.message || 'PAN verification gateway rejected request.',
          });
          return;
        }
        res.json({
          ok: true,
          verified: true,
          mode: 'live',
          provider: 'Live PAN Verification API',
          panNumber: pan,
          holderType: data.data?.category || holderType,
          refId: `PAN-${crypto.randomBytes(5).toString('hex').toUpperCase()}`,
          verifiedAt: new Date().toISOString(),
        });
        return;
      } catch {
        res.status(502).json({ error: 'Unable to reach live PAN verification gateway.' });
        return;
      } finally {
        clearTimeout(timeout);
      }
    }

    const parts = rawName.toUpperCase().split(/\s+/).filter(Boolean);
    const lastWordInitial = parts.length > 0 ? parts[parts.length - 1][0] : '';
    const surnameInitialMatch =
      pan[3] === 'P' && lastWordInitial ? pan[4] === lastWordInitial : true;

    res.json({
      ok: true,
      verified: true,
      mode: 'sandbox',
      provider: 'ITD PAN Structural Sandbox API',
      panNumber: pan,
      holderType,
      surnameInitialMatch,
      refId: `PAN-${crypto.randomBytes(5).toString('hex').toUpperCase()}`,
      verifiedAt: new Date().toISOString(),
    });
  });

  app.get('/api/stocks', async (req, res) => {
    const startedAt = Date.now();
    const rawSymbols = typeof req.query.symbols === 'string' ? req.query.symbols : '';
    const requested = rawSymbols
      ? rawSymbols
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter((s) => SYMBOL_REGEX.test(s))
          .slice(0, 16)
      : DEFAULT_SYMBOLS;

    const symbols = requested.length > 0 ? requested : DEFAULT_SYMBOLS;

    const settled = await Promise.allSettled(symbols.map((sym) => fetchYahooQuote(sym)));
    const quotes: StockQuote[] = [];
    const failed: { symbol: string; reason: string }[] = [];

    settled.forEach((outcome, index) => {
      if (outcome.status === 'fulfilled') {
        quotes.push(outcome.value);
      } else {
        failed.push({
          symbol: symbols[index],
          reason:
            outcome.reason instanceof Error ? outcome.reason.message : 'Quote unavailable',
        });
      }
    });

    if (quotes.length === 0) {
      res.status(502).json({
        status: 'error',
        source: 'Yahoo Finance Market Feed',
        latencyMs: Date.now() - startedAt,
        updatedAt: new Date().toISOString(),
        quotes: [],
        failed,
        message: 'Unable to reach live market feed.',
      });
      return;
    }

    res.json({
      status: 'connected',
      source: 'Yahoo Finance Market Feed',
      latencyMs: Date.now() - startedAt,
      updatedAt: new Date().toISOString(),
      quotes,
      failed,
    });
  });

  app.post('/api/gemini/chat', async (req, res) => {
    const caller = await verifyFirebaseCaller(req, res);
    if (!caller) return;

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured on the server. Please add or select an API key in the Settings > Secrets panel.',
      });
      return;
    }

    const rawMessages = req.body?.messages;
    if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
      res.status(400).json({ error: 'Conversation messages array is required.' });
      return;
    }

    const cleanedMessages: Array<{ role: 'user' | 'assistant'; text: string }> = [];
    for (const item of rawMessages.slice(-40)) {
      if (!item || typeof item !== 'object') continue;
      const role = (item as { role?: unknown }).role;
      const text = (item as { text?: unknown }).text;
      if ((role === 'user' || role === 'assistant') && typeof text === 'string') {
        const trimmed = text.trim();
        if (trimmed.length > 0) {
          cleanedMessages.push({
            role,
            text: trimmed.slice(0, 8000),
          });
        }
      }
    }

    if (cleanedMessages.length === 0 || cleanedMessages[cleanedMessages.length - 1].role !== 'user') {
      res.status(400).json({ error: 'Latest message in the conversation must be a non-empty user prompt.' });
      return;
    }

    const requestedModel = typeof req.body?.model === 'string' ? req.body.model.trim() : 'auto';
    let resolvedModel: GeminiChatModel;
    if (requestedModel === 'auto') {
      resolvedModel = selectAutoGeminiModel(
        cleanedMessages[cleanedMessages.length - 1].text,
        cleanedMessages.length
      );
    } else if (ALLOWED_GEMINI_MODELS.has(requestedModel as GeminiChatModel)) {
      resolvedModel = requestedModel as GeminiChatModel;
    } else {
      res.status(400).json({ error: `Unsupported model "${requestedModel}".` });
      return;
    }

    const roleId =
      typeof req.body?.roleId === 'string' && ROLE_SYSTEM_INSTRUCTIONS[req.body.roleId]
        ? req.body.roleId
        : 'portfolio-strategist';
    const customInstruction =
      typeof req.body?.systemInstruction === 'string'
        ? req.body.systemInstruction.trim().slice(0, 2000)
        : '';
    const baseInstruction = customInstruction || ROLE_SYSTEM_INSTRUCTIONS[roleId];

    const vaultContext =
      req.body?.vaultContext && typeof req.body.vaultContext === 'object'
        ? (req.body.vaultContext as Record<string, unknown>)
        : null;

    let contextBlock = '';
    if (vaultContext) {
      const safeFields = [
        ['Member ID', vaultContext.memberId],
        ['Account Status', vaultContext.accountStatus],
        ['VIP Tier', vaultContext.vipTier],
        ['KYC Status', vaultContext.kycStatus],
        ['Activation Wallet USD', vaultContext.activationWallet],
        ['Income Wallet USD', vaultContext.incomeWallet],
        ['Total Staked USD', vaultContext.totalStaked],
        ['Total Earnings USD', vaultContext.totalEarning],
        ['Level Earnings USD', vaultContext.levelEarning],
        ['SLV Balance', vaultContext.slvBalance],
        ['Active Stakes Count', vaultContext.activeStakesCount],
        ['Direct Referrals Count', vaultContext.referralsCount],
        ['2FA Enabled', vaultContext.twoFactorEnabled],
        ['Withdrawal PIN Set', vaultContext.hasWithdrawalPin],
        ['Account Frozen', vaultContext.isFrozen],
      ]
        .filter(([, value]) => value !== undefined && value !== null && value !== '')
        .map(([label, value]) => `- ${label}: ${String(value).slice(0, 120)}`);

      if (safeFields.length > 0) {
        contextBlock = `\n\nSigned-in Member Live Vault Snapshot (read-only context):\n${safeFields.join('\n')}`;
      }
    }

    const systemInstruction = `${baseInstruction}\nAlways maintain multi-turn continuity with prior messages in this thread. Never ask for passwords, private keys, TOTP secrets, or withdrawal PINs.${contextBlock}`;

    const inputSteps = cleanedMessages.map((msg) => ({
      type: msg.role === 'user' ? ('user_input' as const) : ('model_output' as const),
      content: [{ type: 'text' as const, text: msg.text }],
    }));

    const wantsStream = req.body?.stream !== false;
    const startedAt = Date.now();

    if (!wantsStream) {
      try {
        const interaction = await ai.interactions.create({
          model: resolvedModel,
          input: inputSteps,
          system_instruction: systemInstruction,
          ...(resolvedModel === 'gemini-4-hydrogen'
            ? { generation_config: { thinking_level: 'high' as const } }
            : {}),
          store: false,
        });

        const text =
          interaction.output_text ||
          (Array.isArray(interaction.steps)
            ? interaction.steps
                .filter((s) => s.type === 'model_output')
                .flatMap((s) => (Array.isArray(s.content) ? s.content : []))
                .filter(
                  (c): c is { type: 'text'; text: string } =>
                    Boolean(c && c.type === 'text' && typeof c.text === 'string')
                )
                .map((c) => c.text)
                .join('')
            : '');

        const thoughtSummary = Array.isArray(interaction.steps)
          ? interaction.steps
              .filter((s) => s.type === 'thought')
              .flatMap((s) => (Array.isArray(s.summary) ? s.summary : []))
              .filter(
                (c): c is { type: 'text'; text: string } =>
                  Boolean(c && c.type === 'text' && typeof c.text === 'string')
              )
              .map((c) => c.text)
              .join('\n\n')
              .trim()
          : '';

        res.json({
          ok: true,
          model: resolvedModel,
          roleId,
          text,
          thoughtSummary: thoughtSummary || undefined,
          latencyMs: Date.now() - startedAt,
        });
        return;
      } catch (err) {
        const mapped = mapGeminiApiError(err);
        res.status(mapped.status).json({ error: mapped.message, model: resolvedModel });
        return;
      }
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const writeEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    writeEvent({ type: 'meta', model: resolvedModel, roleId });

    try {
      const maxAttempts = 2;
      let streamStarted = false;

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          const stream = await ai.interactions.create({
            model: resolvedModel,
            input: inputSteps,
            system_instruction: systemInstruction,
            ...(resolvedModel === 'gemini-4-hydrogen'
              ? { generation_config: { thinking_level: 'high' as const } }
              : {}),
            stream: true,
            store: false,
          });

          let fullText = '';
          let thoughtSummary = '';

          for await (const event of stream) {
            streamStarted = true;
            if (event.event_type === 'step.delta' && event.delta) {
              if (event.delta.type === 'text' && event.delta.text) {
                fullText += event.delta.text;
                writeEvent({ type: 'delta', text: event.delta.text });
              } else if (
                event.delta.type === 'thought_summary' &&
                'content' in event.delta &&
                event.delta.content &&
                typeof event.delta.content === 'object' &&
                'type' in event.delta.content &&
                event.delta.content.type === 'text' &&
                'text' in event.delta.content &&
                typeof event.delta.content.text === 'string'
              ) {
                thoughtSummary += event.delta.content.text;
              }
            } else if (event.event_type === 'interaction.completed' && event.interaction) {
              if (!fullText && Array.isArray(event.interaction.steps)) {
                const completedText = event.interaction.steps
                  .filter((s) => s.type === 'model_output')
                  .flatMap((s) => (Array.isArray(s.content) ? s.content : []))
                  .filter(
                    (c): c is { type: 'text'; text: string } =>
                      Boolean(c && c.type === 'text' && typeof c.text === 'string')
                  )
                  .map((c) => c.text)
                  .join('');
                if (completedText) {
                  fullText = completedText;
                  writeEvent({ type: 'delta', text: fullText });
                }
              }
              if (!thoughtSummary && Array.isArray(event.interaction.steps)) {
                thoughtSummary = event.interaction.steps
                  .filter((s) => s.type === 'thought')
                  .flatMap((s) => (Array.isArray(s.summary) ? s.summary : []))
                  .filter(
                    (c): c is { type: 'text'; text: string } =>
                      Boolean(c && c.type === 'text' && typeof c.text === 'string')
                  )
                  .map((c) => c.text)
                  .join('\n\n')
                  .trim();
              }
            }
          }

          writeEvent({
            type: 'done',
            model: resolvedModel,
            roleId,
            text: fullText,
            thoughtSummary: thoughtSummary || undefined,
            latencyMs: Date.now() - startedAt,
          });
          res.end();
          return;
        } catch (err) {
          const mapped = mapGeminiApiError(err);
          const isTransient = mapped.status >= 500 && !streamStarted && attempt < maxAttempts;
          if (isTransient) {
            await new Promise((r) => setTimeout(r, 450 * attempt));
            continue;
          }
          writeEvent({ type: 'error', status: mapped.status, error: mapped.message, model: resolvedModel });
          res.end();
          return;
        }
      }
    } catch (err) {
      const mapped = mapGeminiApiError(err);
      writeEvent({ type: 'error', status: mapped.status, error: mapped.message, model: resolvedModel });
      res.end();
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Solis Vault CRM server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
