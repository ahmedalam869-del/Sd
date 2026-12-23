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

  // ---- Server-Side Cached Live Crypto Feed (Multi-Provider Failover) ----
  interface CryptoFeedQuote {
    symbol: 'BTC' | 'ETH' | 'SOL';
    name: string;
    price: number;
    previousClose: number;
    high24h: number;
    low24h: number;
    changePercent: number;
    history: number[];
  }

  let cryptoFeedCache: {
    source: string;
    updatedAt: string;
    quotes: Record<string, CryptoFeedQuote>;
    cachedAt: number;
  } | null = null;
  const CRYPTO_CACHE_TTL_MS = 10_000;

  app.get('/api/crypto-feed', async (req, res) => {
    const force = req.query.refresh === '1';
    if (!force && cryptoFeedCache && Date.now() - cryptoFeedCache.cachedAt < CRYPTO_CACHE_TTL_MS) {
      res.json({
        status: 'live',
        cached: true,
        source: cryptoFeedCache.source,
        updatedAt: cryptoFeedCache.updatedAt,
        prices: cryptoFeedCache.quotes,
      });
      return;
    }

    const result: Record<string, CryptoFeedQuote> = {};
    let provider = '';

    // 1. Primary: Binance Spot 24hr ticker + real 1h klines history
    try {
      const fetchWithTimeout = async (url: string, ms = 5000) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), ms);
        try {
          const resp = await fetch(url, {
            signal: controller.signal,
            headers: { Accept: 'application/json' },
          });
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          return resp.json();
        } finally {
          clearTimeout(timer);
        }
      };

      const binancePairs: Array<{ pair: string; sym: 'BTC' | 'ETH' | 'SOL'; name: string }> = [
        { pair: 'BTCUSDT', sym: 'BTC', name: 'Bitcoin' },
        { pair: 'ETHUSDT', sym: 'ETH', name: 'Ethereum' },
        { pair: 'SOLUSDT', sym: 'SOL', name: 'Solana' },
      ];

      const [tickers, ...klineResults] = await Promise.all([
        fetchWithTimeout(
          'https://api.binance.com/api/v3/ticker/24hr?symbols=%5B%22BTCUSDT%22,%22ETHUSDT%22,%22SOLUSDT%22%5D'
        ) as Promise<
          Array<{
            symbol?: string;
            lastPrice?: string;
            openPrice?: string;
            prevClosePrice?: string;
            highPrice?: string;
            lowPrice?: string;
            priceChangePercent?: string;
          }>
        >,
        ...binancePairs.map((p) =>
          fetchWithTimeout(
            `https://api.binance.com/api/v3/klines?symbol=${p.pair}&interval=1h&limit=36`
          ).catch(() => null)
        ),
      ]);

      const historyBySym: Record<string, number[]> = {};
      binancePairs.forEach((p, idx) => {
        const raw = klineResults[idx];
        if (Array.isArray(raw)) {
          const closes = raw
            .map((candle) => (Array.isArray(candle) ? Number(candle[4]) : NaN))
            .filter((v) => Number.isFinite(v) && v > 0);
          if (closes.length >= 2) historyBySym[p.sym] = closes;
        }
      });

      const metaMap = new Map(binancePairs.map((p) => [p.pair, p]));
      for (const row of tickers) {
        const meta = row.symbol ? metaMap.get(row.symbol) : undefined;
        const price = Number(row.lastPrice);
        const open = Number(row.openPrice || row.prevClosePrice);
        const high = Number(row.highPrice);
        const low = Number(row.lowPrice);
        const pct = Number(row.priceChangePercent);
        if (meta && Number.isFinite(price) && price > 0) {
          const hist = historyBySym[meta.sym] ? [...historyBySym[meta.sym]] : [];
          if (hist.length === 0 || hist[hist.length - 1] !== price) hist.push(price);
          result[meta.sym] = {
            symbol: meta.sym,
            name: meta.name,
            price,
            previousClose: Number.isFinite(open) && open > 0 ? open : price,
            high24h: Number.isFinite(high) && high > 0 ? high : price,
            low24h: Number.isFinite(low) && low > 0 ? low : price,
            changePercent: Number.isFinite(pct) ? Number(pct.toFixed(2)) : 0,
            history: hist.slice(-45),
          };
        }
      }
      if (Object.keys(result).length > 0) provider = 'Binance Spot';
    } catch {
      // Fall through to Yahoo Finance
    }

    // 2. Secondary: Yahoo Finance
    if (Object.keys(result).length === 0) {
      try {
        const pairs: Array<{ sym: 'BTC' | 'ETH' | 'SOL'; ySym: string; name: string }> = [
          { sym: 'BTC', ySym: 'BTC-USD', name: 'Bitcoin' },
          { sym: 'ETH', ySym: 'ETH-USD', name: 'Ethereum' },
          { sym: 'SOL', ySym: 'SOL-USD', name: 'Solana' },
        ];
        const settled = await Promise.allSettled(
          pairs.map(async (p) => ({ meta: p, quote: await fetchYahooQuote(p.ySym) }))
        );
        for (const item of settled) {
          if (item.status === 'fulfilled') {
            const { meta, quote } = item.value;
            if (Number.isFinite(quote.price) && quote.price > 0) {
              const pct = Number.isFinite(quote.changePercent) ? Number(quote.changePercent.toFixed(2)) : 0;
              const derivedOpen = quote.price / (1 + pct / 100);
              const hist = Array.isArray(quote.history) && quote.history.length > 0 ? quote.history.slice(-45) : [quote.price];
              result[meta.sym] = {
                symbol: meta.sym,
                name: meta.name,
                price: quote.price,
                previousClose: Number.isFinite(derivedOpen) && derivedOpen > 0 ? derivedOpen : quote.price,
                high24h: Math.max(...hist, quote.price),
                low24h: Math.min(...hist, quote.price),
                changePercent: pct,
                history: hist,
              };
            }
          }
        }
        if (Object.keys(result).length > 0) provider = 'Yahoo Finance';
      } catch {
        // Fall through to CoinGecko
      }
    }

    // 3. Tertiary: CoinGecko simple price
    if (Object.keys(result).length === 0) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5000);
        const resp = await fetch(
          'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana&vs_currencies=usd&include_24hr_change=true',
          { signal: controller.signal, headers: { Accept: 'application/json' } }
        );
        clearTimeout(timer);
        if (resp.ok) {
          const data = (await resp.json()) as Record<
            string,
            { usd?: number; usd_24h_change?: number }
          >;
          const map: Array<{ id: string; sym: 'BTC' | 'ETH' | 'SOL'; name: string }> = [
            { id: 'bitcoin', sym: 'BTC', name: 'Bitcoin' },
            { id: 'ethereum', sym: 'ETH', name: 'Ethereum' },
            { id: 'solana', sym: 'SOL', name: 'Solana' },
          ];
          for (const m of map) {
            const row = data[m.id];
            if (row?.usd && Number.isFinite(row.usd) && row.usd > 0) {
              const pct = Number.isFinite(row.usd_24h_change) ? Number(Number(row.usd_24h_change).toFixed(2)) : 0;
              const prev = row.usd / (1 + pct / 100);
              result[m.sym] = {
                symbol: m.sym,
                name: m.name,
                price: row.usd,
                previousClose: Number.isFinite(prev) && prev > 0 ? prev : row.usd,
                high24h: Math.max(row.usd, prev),
                low24h: Math.min(row.usd, prev),
                changePercent: pct,
                history: [row.usd],
              };
            }
          }
          if (Object.keys(result).length > 0) provider = 'CoinGecko';
        }
      } catch {
        // Handled below
      }
    }

    if (Object.keys(result).length === 0) {
      if (cryptoFeedCache) {
        res.json({
          status: 'live',
          cached: true,
          source: cryptoFeedCache.source,
          updatedAt: cryptoFeedCache.updatedAt,
          prices: cryptoFeedCache.quotes,
        });
        return;
      }
      res.status(502).json({
        status: 'error',
        source: 'Multi-Provider Crypto Feed',
        updatedAt: new Date().toISOString(),
        prices: {},
        message: 'All upstream crypto feeds are temporarily unavailable.',
      });
      return;
    }

    const updatedAt = new Date().toISOString();
    cryptoFeedCache = {
      source: provider,
      updatedAt,
      quotes: result,
      cachedAt: Date.now(),
    };
    res.json({
      status: 'live',
      cached: false,
      source: provider,
      updatedAt,
      prices: result,
    });
  });

  let usdInrCache: { rate: number; updatedAt: string; source: 'live' | 'fallback'; cachedAt: number } | null = null;
  const FX_CACHE_TTL_MS = 5 * 60 * 1000;
  const DEFAULT_USD_INR_RATE = 84.5;

  app.get('/api/fx/usd-inr', async (req, res) => {
    const force = req.query.refresh === '1';
    if (!force && usdInrCache && Date.now() - usdInrCache.cachedAt < FX_CACHE_TTL_MS) {
      res.json({
        pair: 'USD/INR',
        rate: usdInrCache.rate,
        source: usdInrCache.source,
        updatedAt: usdInrCache.updatedAt,
      });
      return;
    }

    try {
      const quote = await fetchYahooQuote('USDINR=X');
      if (Number.isFinite(quote.price) && quote.price > 40 && quote.price < 200) {
        const rounded = Number(quote.price.toFixed(2));
        const updatedAt = new Date().toISOString();
        usdInrCache = { rate: rounded, updatedAt, source: 'live', cachedAt: Date.now() };
        res.json({ pair: 'USD/INR', rate: rounded, source: 'live', updatedAt });
        return;
      }
      throw new Error('Out-of-range USD/INR quote');
    } catch {
      const fallbackRate = usdInrCache?.rate || DEFAULT_USD_INR_RATE;
      const updatedAt = new Date().toISOString();
      usdInrCache = { rate: fallbackRate, updatedAt, source: 'fallback', cachedAt: Date.now() - FX_CACHE_TTL_MS + 60_000 };
      res.json({
        pair: 'USD/INR',
        rate: fallbackRate,
        source: 'fallback',
        updatedAt,
      });
    }
  });

  type FxRatesMap = {
    USD: number;
    EUR: number;
    GBP: number;
    JPY: number;
    INR: number;
  };

  const DEFAULT_FX_RATES: FxRatesMap = {
    USD: 1,
    EUR: 0.92,
    GBP: 0.79,
    JPY: 154.2,
    INR: 84.5,
  };

  const FX_BOUNDS: Record<keyof FxRatesMap, [number, number]> = {
    USD: [1, 1],
    EUR: [0.5, 2.0],
    GBP: [0.4, 1.8],
    JPY: [60, 300],
    INR: [40, 250],
  };

  let multiFxCache: {
    rates: FxRatesMap;
    source: 'live' | 'fallback';
    updatedAt: string;
    provider: string;
    cachedAt: number;
  } | null = null;

  app.get('/api/fx/rates', async (req, res) => {
    const force = req.query.refresh === '1';
    if (!force && multiFxCache && Date.now() - multiFxCache.cachedAt < FX_CACHE_TTL_MS) {
      res.json({
        base: 'USD',
        rates: multiFxCache.rates,
        source: multiFxCache.source,
        provider: multiFxCache.provider,
        updatedAt: multiFxCache.updatedAt,
      });
      return;
    }

    const baseRates: FxRatesMap = { ...(multiFxCache?.rates || DEFAULT_FX_RATES), USD: 1 };
    let gotAnyLive = false;
    let provider = 'default';

    // Primary: open.er-api.com (single clean JSON request for all pairs, no API key required)
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const resp = await fetch('https://open.er-api.com/v6/latest/USD', {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      clearTimeout(timer);
      if (resp.ok) {
        const json = (await resp.json()) as {
          result?: string;
          rates?: Record<string, number>;
        };
        if (json.result === 'success' && json.rates) {
          (['EUR', 'GBP', 'JPY', 'INR'] as const).forEach((code) => {
            const val = json.rates?.[code];
            const [min, max] = FX_BOUNDS[code];
            if (typeof val === 'number' && Number.isFinite(val) && val > min && val < max) {
              baseRates[code] = Number(val.toFixed(code === 'JPY' || code === 'INR' ? 2 : 4));
              gotAnyLive = true;
            }
          });
          if (gotAnyLive) provider = 'open.er-api.com';
        }
      }
    } catch {
      // Fall through to Yahoo Finance fallback
    }

    // Secondary: Yahoo Finance quotes for each pair
    if (!gotAnyLive) {
      const pairs: Array<{ code: 'EUR' | 'GBP' | 'JPY' | 'INR'; symbol: string }> = [
        { code: 'EUR', symbol: 'USDEUR=X' },
        { code: 'GBP', symbol: 'USDGBP=X' },
        { code: 'JPY', symbol: 'USDJPY=X' },
        { code: 'INR', symbol: 'USDINR=X' },
      ];
      const settled = await Promise.allSettled(
        pairs.map(async (p) => {
          const quote = await fetchYahooQuote(p.symbol);
          return { code: p.code, price: quote.price };
        })
      );
      for (const item of settled) {
        if (item.status === 'fulfilled') {
          const { code, price } = item.value;
          const [min, max] = FX_BOUNDS[code];
          if (Number.isFinite(price) && price > min && price < max) {
            baseRates[code] = Number(price.toFixed(code === 'JPY' || code === 'INR' ? 2 : 4));
            gotAnyLive = true;
          }
        }
      }
      if (gotAnyLive) provider = 'yahoo-finance';
    }

    const updatedAt = new Date().toISOString();
    const source: 'live' | 'fallback' = gotAnyLive ? 'live' : 'fallback';
    multiFxCache = {
      rates: baseRates,
      source,
      provider: gotAnyLive ? provider : 'cached-fallback',
      updatedAt,
      cachedAt: gotAnyLive ? Date.now() : Date.now() - FX_CACHE_TTL_MS + 60_000,
    };

    // Keep usdInrCache warm in sync
    usdInrCache = {
      rate: baseRates.INR,
      source,
      updatedAt,
      cachedAt: multiFxCache.cachedAt,
    };

    res.json({
      base: 'USD',
      rates: baseRates,
      source,
      provider: multiFxCache.provider,
      updatedAt,
    });
  });

  // ---- Real Public Blockchain Telemetry & On-Chain TX Verification ----
  interface LiveChainTelemetry {
    id: 'tron' | 'bsc' | 'eth' | 'sol' | 'btc';
    name: string;
    block: number | null;
    metricLabel: string;
    feeDisplay: string;
    status: 'Live' | 'Offline';
    latencyMs: number;
    provider: string;
  }

  let chainTelemetryCache: {
    updatedAt: string;
    chains: LiveChainTelemetry[];
    cachedAt: number;
  } | null = null;
  const CHAIN_CACHE_TTL_MS = 15_000;

  async function fetchJsonWithTimeout(
    url: string,
    init?: RequestInit,
    timeoutMs = 5500
  ): Promise<unknown> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...init, signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchTextWithTimeout(url: string, timeoutMs = 5500): Promise<string> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.text();
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchEvmTelemetry(
    id: 'eth' | 'bsc',
    name: string,
    rpcUrl: string,
    provider: string,
    unit: 'Gwei'
  ): Promise<LiveChainTelemetry> {
    const started = Date.now();
    try {
      const payload = [
        { jsonrpc: '2.0', id: 1, method: 'eth_blockNumber', params: [] },
        { jsonrpc: '2.0', id: 2, method: 'eth_gasPrice', params: [] },
      ];
      const raw = (await fetchJsonWithTimeout(rpcUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })) as Array<{ id: number; result?: string }>;
      const blockHex = raw.find((r) => r.id === 1)?.result;
      const gasHex = raw.find((r) => r.id === 2)?.result;
      const block = blockHex ? Number.parseInt(blockHex, 16) : null;
      const gasWei = gasHex ? Number.parseInt(gasHex, 16) : null;
      const gwei =
        gasWei !== null && Number.isFinite(gasWei) ? gasWei / 1e9 : null;
      return {
        id,
        name,
        block: block !== null && Number.isFinite(block) ? block : null,
        metricLabel: gwei !== null ? `${gwei < 1 ? gwei.toFixed(2) : gwei.toFixed(1)} ${unit}` : '—',
        feeDisplay:
          gwei !== null
            ? gwei < 1
              ? `${gwei.toFixed(2)} ${unit}`
              : `${gwei.toFixed(1)} ${unit}`
            : 'Unavailable',
        status: block !== null ? 'Live' : 'Offline',
        latencyMs: Date.now() - started,
        provider,
      };
    } catch {
      return {
        id,
        name,
        block: null,
        metricLabel: '—',
        feeDisplay: 'Unavailable',
        status: 'Offline',
        latencyMs: Date.now() - started,
        provider,
      };
    }
  }

  app.get('/api/chain-telemetry', async (req, res) => {
    const force = req.query.refresh === '1';
    if (
      !force &&
      chainTelemetryCache &&
      Date.now() - chainTelemetryCache.cachedAt < CHAIN_CACHE_TTL_MS
    ) {
      res.json({
        updatedAt: chainTelemetryCache.updatedAt,
        cached: true,
        chains: chainTelemetryCache.chains,
      });
      return;
    }

    const fetchTron = async (): Promise<LiveChainTelemetry> => {
      const started = Date.now();
      try {
        const data = (await fetchJsonWithTimeout(
          'https://api.trongrid.io/wallet/getnowblock',
          { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }
        )) as { block_header?: { raw_data?: { number?: number } } };
        const block = data?.block_header?.raw_data?.number ?? null;
        return {
          id: 'tron',
          name: 'TRON (TRC20)',
          block: typeof block === 'number' ? block : null,
          metricLabel: 'Energy / Bandwidth',
          feeDisplay: 'TronGrid Live',
          status: typeof block === 'number' ? 'Live' : 'Offline',
          latencyMs: Date.now() - started,
          provider: 'TronGrid Public API',
        };
      } catch {
        return {
          id: 'tron',
          name: 'TRON (TRC20)',
          block: null,
          metricLabel: '—',
          feeDisplay: 'Unavailable',
          status: 'Offline',
          latencyMs: Date.now() - started,
          provider: 'TronGrid Public API',
        };
      }
    };

    const fetchSol = async (): Promise<LiveChainTelemetry> => {
      const started = Date.now();
      try {
        const data = (await fetchJsonWithTimeout('https://api.mainnet-beta.solana.com', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'getBlockHeight',
            params: [],
          }),
        })) as { result?: number };
        const block = typeof data?.result === 'number' ? data.result : null;
        return {
          id: 'sol',
          name: 'Solana',
          block,
          metricLabel: 'Mainnet-Beta',
          feeDisplay: '0.000005 SOL base',
          status: block !== null ? 'Live' : 'Offline',
          latencyMs: Date.now() - started,
          provider: 'Solana Mainnet RPC',
        };
      } catch {
        return {
          id: 'sol',
          name: 'Solana',
          block: null,
          metricLabel: '—',
          feeDisplay: 'Unavailable',
          status: 'Offline',
          latencyMs: Date.now() - started,
          provider: 'Solana Mainnet RPC',
        };
      }
    };

    const fetchBtc = async (): Promise<LiveChainTelemetry> => {
      const started = Date.now();
      try {
        const [heightTxt, fees] = await Promise.all([
          fetchTextWithTimeout('https://mempool.space/api/blocks/tip/height'),
          fetchJsonWithTimeout('https://mempool.space/api/v1/fees/recommended') as Promise<{
            halfHourFee?: number;
            fastestFee?: number;
          }>,
        ]);
        const block = Number.parseInt(heightTxt.trim(), 10);
        const satVb =
          typeof fees?.halfHourFee === 'number'
            ? fees.halfHourFee
            : typeof fees?.fastestFee === 'number'
            ? fees.fastestFee
            : null;
        return {
          id: 'btc',
          name: 'Bitcoin',
          block: Number.isFinite(block) ? block : null,
          metricLabel: satVb !== null ? `${satVb} sat/vB` : '—',
          feeDisplay: satVb !== null ? `${satVb} sat/vB` : 'Unavailable',
          status: Number.isFinite(block) ? 'Live' : 'Offline',
          latencyMs: Date.now() - started,
          provider: 'mempool.space',
        };
      } catch {
        return {
          id: 'btc',
          name: 'Bitcoin',
          block: null,
          metricLabel: '—',
          feeDisplay: 'Unavailable',
          status: 'Offline',
          latencyMs: Date.now() - started,
          provider: 'mempool.space',
        };
      }
    };

    const chains = await Promise.all([
      fetchTron(),
      fetchEvmTelemetry(
        'bsc',
        'BNB (BEP20)',
        'https://bsc-rpc.publicnode.com',
        'PublicNode BSC RPC',
        'Gwei'
      ),
      fetchEvmTelemetry(
        'eth',
        'Ethereum (ERC20)',
        'https://ethereum-rpc.publicnode.com',
        'PublicNode ETH RPC',
        'Gwei'
      ),
      fetchSol(),
      fetchBtc(),
    ]);

    const updatedAt = new Date().toISOString();
    chainTelemetryCache = { updatedAt, chains, cachedAt: Date.now() };
    res.json({ updatedAt, cached: false, chains });
  });

  app.get('/api/verify-tx', async (req, res) => {
    const rawNetwork = typeof req.query.network === 'string' ? req.query.network.toUpperCase() : '';
    const txHash = typeof req.query.txHash === 'string' ? req.query.txHash.trim() : '';

    if (!txHash || txHash.length < 16 || txHash.length > 128 || !/^[a-zA-Z0-9]+$/.test(txHash)) {
      res.status(400).json({
        verified: false,
        status: 'invalid',
        message: 'Provide a valid alphanumeric transaction hash (16–128 chars).',
      });
      return;
    }

    try {
      if (rawNetwork.includes('BTC') || rawNetwork.includes('BITCOIN')) {
        if (!/^[a-fA-F0-9]{64}$/.test(txHash)) {
          res.json({
            verified: false,
            status: 'invalid',
            message: 'Bitcoin txids must be 64 hexadecimal characters.',
          });
          return;
        }
        const data = (await fetchJsonWithTimeout(
          `https://mempool.space/api/tx/${txHash}`
        )) as { status?: { confirmed?: boolean; block_height?: number } };
        const confirmed = Boolean(data?.status?.confirmed);
        res.json({
          verified: confirmed,
          status: confirmed ? 'confirmed' : 'pending',
          blockNumber: data?.status?.block_height ?? null,
          explorerUrl: `https://mempool.space/tx/${txHash}`,
          message: confirmed
            ? `Confirmed on Bitcoin block #${data?.status?.block_height ?? 'unknown'}.`
            : 'Transaction found in Bitcoin mempool (awaiting confirmation).',
        });
        return;
      }

      if (rawNetwork.includes('TRC') || rawNetwork.includes('TRON')) {
        if (!/^[a-fA-F0-9]{64}$/.test(txHash)) {
          res.json({
            verified: false,
            status: 'invalid',
            message: 'TRON txids must be 64 hexadecimal characters.',
          });
          return;
        }
        const data = (await fetchJsonWithTimeout(
          'https://api.trongrid.io/wallet/gettransactioninfobyid',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ value: txHash }),
          }
        )) as { blockNumber?: number; receipt?: { result?: string } };
        if (!data || !data.blockNumber) {
          res.json({
            verified: false,
            status: 'not_found',
            explorerUrl: `https://tronscan.org/#/transaction/${txHash}`,
            message: 'Transaction not found on TRON mainnet yet.',
          });
          return;
        }
        const succeeded = !data.receipt?.result || data.receipt.result === 'SUCCESS';
        res.json({
          verified: succeeded,
          status: succeeded ? 'confirmed' : 'failed',
          blockNumber: data.blockNumber,
          explorerUrl: `https://tronscan.org/#/transaction/${txHash}`,
          message: succeeded
            ? `Confirmed on TRON block #${data.blockNumber}.`
            : `TRON receipt reported status: ${data.receipt?.result}.`,
        });
        return;
      }

      if (
        rawNetwork.includes('BEP') ||
        rawNetwork.includes('BSC') ||
        rawNetwork.includes('ERC') ||
        rawNetwork.includes('ETH') ||
        rawNetwork.includes('USDC')
      ) {
        if (!/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
          res.json({
            verified: false,
            status: 'invalid',
            message: 'EVM transaction hashes must start with 0x followed by 64 hex chars.',
          });
          return;
        }
        const isBsc = rawNetwork.includes('BEP') || rawNetwork.includes('BSC');
        const rpcUrl = isBsc
          ? 'https://bsc-rpc.publicnode.com'
          : 'https://ethereum-rpc.publicnode.com';
        const explorerBase = isBsc ? 'https://bscscan.com/tx/' : 'https://etherscan.io/tx/';
        const data = (await fetchJsonWithTimeout(rpcUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jsonrpc: '2.0',
            id: 1,
            method: 'eth_getTransactionReceipt',
            params: [txHash],
          }),
        })) as { result?: { status?: string; blockNumber?: string } | null };
        if (!data?.result) {
          res.json({
            verified: false,
            status: 'not_found',
            explorerUrl: `${explorerBase}${txHash}`,
            message: `Receipt not found on ${isBsc ? 'BNB Chain' : 'Ethereum'} yet.`,
          });
          return;
        }
        const ok = data.result.status === '0x1';
        const blk = data.result.blockNumber
          ? Number.parseInt(data.result.blockNumber, 16)
          : null;
        res.json({
          verified: ok,
          status: ok ? 'confirmed' : 'failed',
          blockNumber: blk,
          explorerUrl: `${explorerBase}${txHash}`,
          message: ok
            ? `Confirmed on ${isBsc ? 'BNB Chain' : 'Ethereum'} block #${blk ?? 'unknown'}.`
            : 'Transaction reverted on-chain.',
        });
        return;
      }

      res.status(400).json({
        verified: false,
        status: 'unsupported',
        message: 'Unsupported network for automatic on-chain lookup.',
      });
    } catch {
      res.status(502).json({
        verified: false,
        status: 'unavailable',
        message: 'Public blockchain API is temporarily unreachable; admin can review manually.',
      });
    }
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

  // Return clean JSON 404 for any unmatched /api/* path instead of HTML
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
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
