import React, { useEffect, useMemo, useState } from 'react';
import {
  FileCheck2,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Clock,
  XCircle,
  UploadCloud,
  Scale,
  FileText,
  Fingerprint,
  CreditCard,
  Send,
  KeyRound,
  Activity,
} from 'lucide-react';
import { KycDocumentType, KycSubmission, MemberState, NavSectionId } from '../../types/dashboard';
import { JURISDICTION_LAWS } from '../../data/jurisdictionLaws';
import {
  formatAadhaarInput,
  getPanHolderType,
  isValidAadhaarNumber,
  isValidPanNumber,
  maskAadhaarNumber,
  normalizeAadhaarDigits,
  normalizePan,
} from '../../utils/indiaKyc';
import {
  AadhaarOcrResult,
  AadhaarOcrScanner,
  simulateAadhaarOcrExtraction,
} from '../AadhaarOcrScanner';

export interface KycSubmitPayload {
  legalName: string;
  country: string;
  jurisdictionStatus: 'Licensed / Regulated' | 'Permitted' | 'Restricted';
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
}

interface KycVerificationViewProps {
  state: MemberState;
  getAuthToken: () => Promise<string | null>;
  onSubmitKyc: (payload: KycSubmitPayload) => Promise<void>;
  onNavigate: (section: NavSectionId) => void;
}

interface KycApiStatus {
  mode: 'live' | 'sandbox';
  providerLabel: string;
  endpoints?: string[];
}

async function computeFileChecksum(file: File): Promise<string> {
  try {
    if (window.crypto?.subtle) {
      const buf = await file.arrayBuffer();
      const digest = await window.crypto.subtle.digest('SHA-256', buf);
      return Array.from(new Uint8Array(digest))
        .slice(0, 12)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase();
    }
  } catch {
    // Fallback fingerprint below
  }
  return `SHA-${file.size.toString(16).toUpperCase()}-${Date.now().toString(16).toUpperCase()}`;
}

export const KycVerificationView: React.FC<KycVerificationViewProps> = ({
  state,
  getAuthToken,
  onSubmitKyc,
  onNavigate,
}) => {
  const existing: KycSubmission | null = state.kycSubmission;

  const [legalName, setLegalName] = useState(
    existing?.legalName || state.profile.fullName || ''
  );
  const [country, setCountry] = useState(
    existing?.country || state.profile.country || JURISDICTION_LAWS[0].country
  );
  const [dateOfBirth, setDateOfBirth] = useState(existing?.dateOfBirth || '');
  const [documentType, setDocumentType] = useState<KycDocumentType>(
    existing?.documentType || 'Passport'
  );
  const [documentLast4, setDocumentLast4] = useState(existing?.documentLast4 || '');
  const [taxId, setTaxId] = useState(existing?.taxId || '');
  const [fileName, setFileName] = useState(existing?.documentFileName || '');
  const [fileSizeKb, setFileSizeKb] = useState<number>(existing?.documentFileSizeKb || 0);
  const [checksum, setChecksum] = useState(existing?.documentChecksum || '');
  const [selfieConfirmed, setSelfieConfirmed] = useState(
    existing?.selfieConfirmed ?? false
  );
  const [submitting, setSubmitting] = useState(false);

  // Aadhaar & PAN API verification state
  const [apiStatus, setApiStatus] = useState<KycApiStatus>({
    mode: 'sandbox',
    providerLabel: 'UIDAI Verhoeff + PAN Structural Sandbox API',
  });
  const [aadhaarInput, setAadhaarInput] = useState('');
  const [aadhaarOtp, setAadhaarOtp] = useState('');
  const [aadhaarOtpSentRef, setAadhaarOtpSentRef] = useState('');
  const [aadhaarSandboxHint, setAadhaarSandboxHint] = useState<string | null>(null);
  const [aadhaarMasked, setAadhaarMasked] = useState(existing?.aadhaarMasked || '');
  const [aadhaarRefId, setAadhaarRefId] = useState(existing?.aadhaarRefId || '');
  const [aadhaarVerified, setAadhaarVerified] = useState(
    Boolean(existing?.aadhaarApiVerified)
  );
  const [aadhaarBusy, setAadhaarBusy] = useState(false);
  const [aadhaarMsg, setAadhaarMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [panInput, setPanInput] = useState(existing?.panNumber || '');
  const [panVerified, setPanVerified] = useState(Boolean(existing?.panApiVerified));
  const [panBusy, setPanBusy] = useState(false);
  const [panMsg, setPanMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [kycProvider, setKycProvider] = useState(existing?.kycProvider || '');

  // Document preview & simulated Aadhaar OCR scanner state
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewIsImage, setPreviewIsImage] = useState(false);
  const [ocrScanning, setOcrScanning] = useState(false);
  const [ocrResult, setOcrResult] = useState<AadhaarOcrResult | null>(null);
  const [apiPingBusy, setApiPingBusy] = useState(false);
  const [showApiEndpoints, setShowApiEndpoints] = useState(false);

  const refreshApiStatus = async () => {
    setApiPingBusy(true);
    try {
      const r = await fetch('/api/kyc/status');
      if (r.ok) {
        const data = (await r.json()) as KycApiStatus;
        if (data?.providerLabel) setApiStatus(data);
      }
    } catch {
      // ignore transient network check error
    } finally {
      setApiPingBusy(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    fetch('/api/kyc/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: KycApiStatus | null) => {
        if (!cancelled && data?.providerLabel) {
          setApiStatus(data);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const matchedLaw = useMemo(
    () =>
      JURISDICTION_LAWS.find(
        (j) => j.country.toLowerCase() === country.trim().toLowerCase()
      ) || JURISDICTION_LAWS[0],
    [country]
  );

  const isIndiaFlow =
    matchedLaw.isoCode === 'IN' ||
    documentType === 'Aadhaar Card' ||
    documentType === 'PAN Card' ||
    documentType === 'Aadhaar & PAN Combo';

  const isRestrictedCountry = matchedLaw.status === 'Restricted';
  const requiresTaxId =
    matchedLaw.kycRequired.toLowerCase().includes('tin') ||
    matchedLaw.kycRequired.toLowerCase().includes('ssn') ||
    matchedLaw.kycRequired.toLowerCase().includes('pan') ||
    matchedLaw.isoCode === 'US' ||
    matchedLaw.isoCode === 'GB' ||
    matchedLaw.isoCode === 'DE' ||
    matchedLaw.isoCode === 'IN';

  const aadhaarDigits = normalizeAadhaarDigits(aadhaarInput);
  const aadhaarChecksumOk =
    aadhaarDigits.length === 12 && isValidAadhaarNumber(aadhaarDigits);
  const normalizedPan = normalizePan(panInput);
  const panFormatOk = isValidPanNumber(normalizedPan);

  const needsAadhaarApi =
    documentType === 'Aadhaar Card' || documentType === 'Aadhaar & PAN Combo';
  const needsPanApi =
    documentType === 'PAN Card' || documentType === 'Aadhaar & PAN Combo';

  const canSubmit =
    state.kycStatus !== 'Approved' &&
    legalName.trim().length >= 2 &&
    country.trim().length >= 2 &&
    dateOfBirth.trim().length >= 4 &&
    documentLast4.trim().length >= 2 &&
    fileName.trim().length > 0 &&
    checksum.trim().length >= 8 &&
    selfieConfirmed &&
    (!requiresTaxId || taxId.trim().length >= 4) &&
    (!needsAadhaarApi || aadhaarVerified) &&
    (!needsPanApi || panVerified);

  const handleCountryChange = (nextCountry: string) => {
    setCountry(nextCountry);
    if (
      nextCountry.toLowerCase() === 'india' &&
      (documentType === 'Passport' || documentType === 'National ID')
    ) {
      setDocumentType('Aadhaar & PAN Combo');
    }
  };

  const handleUseIndiaPreset = () => {
    setCountry('India');
    setDocumentType('Aadhaar & PAN Combo');
  };

  const handleSendAadhaarOtp = async () => {
    if (!aadhaarChecksumOk || aadhaarBusy) return;
    setAadhaarBusy(true);
    setAadhaarMsg(null);
    setAadhaarSandboxHint(null);
    try {
      const token = await getAuthToken();
      if (!token) {
        setAadhaarMsg({ ok: false, text: 'Please sign in with a verified email session first.' });
        return;
      }
      const resp = await fetch('/api/kyc/aadhaar/generate-otp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ aadhaarNumber: aadhaarDigits }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        refId?: string;
        maskedAadhaar?: string;
        provider?: string;
        sandboxOtp?: string;
        message?: string;
        error?: string;
      };
      if (!resp.ok || !data.ok || !data.refId) {
        setAadhaarMsg({ ok: false, text: data.error || 'Failed to initiate Aadhaar OTP.' });
        return;
      }
      setAadhaarOtpSentRef(data.refId);
      setAadhaarMasked(data.maskedAadhaar || maskAadhaarNumber(aadhaarDigits));
      setKycProvider(data.provider || apiStatus.providerLabel);
      setAadhaarVerified(false);
      if (data.sandboxOtp) {
        setAadhaarSandboxHint(data.sandboxOtp);
      }
      setAadhaarMsg({
        ok: true,
        text: data.message || `OTP issued (Ref: ${data.refId}).`,
      });
    } catch {
      setAadhaarMsg({ ok: false, text: 'Network error calling Aadhaar KYC API.' });
    } finally {
      setAadhaarBusy(false);
    }
  };

  const handleVerifyAadhaarOtp = async () => {
    if (!aadhaarOtpSentRef || aadhaarOtp.trim().length !== 6 || aadhaarBusy) return;
    setAadhaarBusy(true);
    setAadhaarMsg(null);
    try {
      const token = await getAuthToken();
      if (!token) {
        setAadhaarMsg({ ok: false, text: 'Authentication token unavailable.' });
        return;
      }
      const resp = await fetch('/api/kyc/aadhaar/verify-otp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          refId: aadhaarOtpSentRef,
          otp: aadhaarOtp.trim(),
          maskedAadhaar: aadhaarMasked,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        verified?: boolean;
        refId?: string;
        maskedAadhaar?: string;
        provider?: string;
        error?: string;
      };
      if (!resp.ok || !data.verified) {
        setAadhaarMsg({ ok: false, text: data.error || 'OTP verification failed.' });
        return;
      }
      const finalMasked = data.maskedAadhaar || aadhaarMasked || maskAadhaarNumber(aadhaarDigits);
      setAadhaarMasked(finalMasked);
      setAadhaarRefId(data.refId || aadhaarOtpSentRef);
      setAadhaarVerified(true);
      setAadhaarSandboxHint(null);
      setAadhaarOtp('');
      setAadhaarInput('');
      setKycProvider(data.provider || apiStatus.providerLabel);
      setDocumentLast4(finalMasked.slice(-4));
      setAadhaarMsg({
        ok: true,
        text: `Aadhaar ${finalMasked} verified via API (Ref: ${data.refId || aadhaarOtpSentRef}). Raw 12-digit number cleared from form.`,
      });
    } catch {
      setAadhaarMsg({ ok: false, text: 'Network error verifying Aadhaar OTP.' });
    } finally {
      setAadhaarBusy(false);
    }
  };

  const handleVerifyPan = async () => {
    if (!panFormatOk || panBusy) return;
    setPanBusy(true);
    setPanMsg(null);
    try {
      const token = await getAuthToken();
      if (!token) {
        setPanMsg({ ok: false, text: 'Please sign in with a verified email session first.' });
        return;
      }
      const resp = await fetch('/api/kyc/pan/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          panNumber: normalizedPan,
          legalName: legalName.trim(),
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        verified?: boolean;
        panNumber?: string;
        holderType?: string;
        surnameInitialMatch?: boolean;
        provider?: string;
        refId?: string;
        error?: string;
      };
      if (!resp.ok || !data.verified) {
        setPanMsg({ ok: false, text: data.error || 'PAN verification failed.' });
        return;
      }
      const verifiedPan = data.panNumber || normalizedPan;
      setPanInput(verifiedPan);
      setPanVerified(true);
      setTaxId(verifiedPan);
      if (!documentLast4) {
        setDocumentLast4(verifiedPan.slice(-4));
      }
      setKycProvider((prev) => prev || data.provider || apiStatus.providerLabel);
      const surnameNote =
        data.surnameInitialMatch === false
          ? ' Note: 5th PAN letter differs from entered last name initial — Admin will double-check.'
          : '';
      setPanMsg({
        ok: true,
        text: `PAN ${verifiedPan} verified (${data.holderType || getPanHolderType(verifiedPan)} · Ref: ${data.refId}).${surnameNote}`,
      });
    } catch {
      setPanMsg({ ok: false, text: 'Network error calling PAN KYC API.' });
    } finally {
      setPanBusy(false);
    }
  };

  const runAadhaarOcrScan = async (
    targetFileName: string,
    targetChecksum: string,
    nameFallback: string
  ) => {
    if (!targetFileName) return;
    setOcrScanning(true);
    const minSweepDelay = new Promise((resolve) => setTimeout(resolve, 750));
    let extracted: AadhaarOcrResult | null = null;
    try {
      const token = await getAuthToken();
      if (token) {
        const resp = await fetch('/api/kyc/aadhaar/ocr-extract', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            fileName: targetFileName,
            checksum: targetChecksum,
            fallbackName: nameFallback,
          }),
        });
        if (resp.ok) {
          const data = (await resp.json()) as AadhaarOcrResult & { ok?: boolean; provider?: string };
          if (data.ok && data.extractedName && data.last4Digits) {
            extracted = {
              extractedName: data.extractedName,
              last4Digits: data.last4Digits,
              maskedAadhaar: data.maskedAadhaar,
              verhoeffSampleNumber: data.verhoeffSampleNumber,
              confidencePercent: data.confidencePercent,
              extractionSource: data.extractionSource,
            };
            if (data.provider) {
              setKycProvider((prev) => prev || data.provider || '');
            }
          }
        }
      }
    } catch {
      // Fallback to local simulated OCR parser below
    }

    if (!extracted) {
      extracted = simulateAadhaarOcrExtraction(targetFileName, targetChecksum, nameFallback);
    }

    await minSweepDelay;
    setOcrResult(extracted);
    setLegalName(extracted.extractedName);
    setDocumentLast4(extracted.last4Digits);
    if (!aadhaarVerified) {
      setAadhaarMasked(extracted.maskedAadhaar);
    }
    setOcrScanning(false);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const cleanName = file.name.slice(0, 150);
    const sizeKb = Math.max(1, Math.round(file.size / 1024));
    const isImg = file.type.startsWith('image/');

    if (previewUrl && previewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(previewUrl);
    }
    setPreviewIsImage(isImg);
    setPreviewUrl(isImg ? URL.createObjectURL(file) : null);
    setFileName(cleanName);
    setFileSizeKb(sizeKb);

    const hash = await computeFileChecksum(file);
    setChecksum(hash);

    const lower = cleanName.toLowerCase();
    const shouldAutoScan =
      isIndiaFlow ||
      lower.includes('aadhaar') ||
      lower.includes('aadhar') ||
      lower.includes('adhar') ||
      lower.includes('uidai') ||
      documentType === 'National ID';
    if (shouldAutoScan) {
      await runAadhaarOcrScan(cleanName, hash, legalName || state.profile.fullName);
    } else {
      setOcrResult(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    try {
      await onSubmitKyc({
        legalName: legalName.trim().toUpperCase(),
        country: matchedLaw.country,
        jurisdictionStatus: matchedLaw.status,
        dateOfBirth: dateOfBirth.trim(),
        documentType,
        documentLast4: documentLast4.trim().toUpperCase(),
        taxId: taxId.trim().toUpperCase(),
        ...(aadhaarMasked ? { aadhaarMasked } : {}),
        ...(aadhaarRefId ? { aadhaarRefId } : {}),
        ...(aadhaarVerified ? { aadhaarApiVerified: true } : {}),
        ...(panFormatOk ? { panNumber: normalizedPan } : {}),
        ...(panVerified ? { panApiVerified: true } : {}),
        ...(kycProvider ? { kycProvider } : {}),
        documentFileName: fileName,
        documentFileSizeKb: fileSizeKb,
        documentChecksum: checksum,
        selfieConfirmed,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const statusMeta = {
    Unverified: {
      classes: 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/30',
      icon: AlertTriangle,
      headline: 'KYC Verification Required',
      sub: 'Staking and withdrawal operations are locked until your identity and jurisdiction compliance are approved.',
    },
    Pending: {
      classes: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30',
      icon: Clock,
      headline: 'KYC Submission Under Admin Review',
      sub: 'Your identity packet has been queued for the Compliance Admin. Staking & withdrawals unlock upon approval.',
    },
    Approved: {
      classes: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
      icon: CheckCircle2,
      headline: 'KYC Verified & Compliant',
      sub: 'Full staking vaults, SLV auto-credits, and withdrawal requests are unlocked for your account.',
    },
    Rejected: {
      classes: 'bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/30',
      icon: XCircle,
      headline: 'KYC Verification Rejected — Action Needed',
      sub: state.kycNote || existing?.reviewerNote || 'Please update your identity document details and resubmit.',
    },
  }[state.kycStatus];

  const StatusIcon = statusMeta.icon;

  return (
    <div className="space-y-4">
      {/* Status Banner */}
      <div className={`border rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 ${statusMeta.classes}`}>
        <div className="flex items-start gap-3">
          <StatusIcon className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-bold">{statusMeta.headline}</div>
            <p className="text-xs opacity-90 mt-0.5">{statusMeta.sub}</p>
          </div>
        </div>
        <span className="px-3 py-1 rounded-lg bg-[var(--sv-surface)] border border-[var(--sv-border)] text-[11px] font-mono-tabular font-semibold text-[var(--sv-text-primary)]">
          {state.kycTier}
        </span>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* KYC Document Form (7 cols) */}
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-7 bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sv-border-subtle)] pb-3">
            <div className="flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-[var(--sv-accent-text)]" />
              <h2 className="text-sm font-semibold text-[var(--sv-text-primary)]">
                Identity &amp; Jurisdiction Document Submission
              </h2>
            </div>
            <div className="flex items-center gap-2">
              {matchedLaw.isoCode !== 'IN' && state.kycStatus !== 'Approved' && (
                <button
                  type="button"
                  onClick={handleUseIndiaPreset}
                  className="px-2.5 py-1 rounded-md bg-[var(--sv-accent-soft)] border border-[var(--sv-accent-border)] text-[11px] font-semibold text-[var(--sv-accent-text)] hover:opacity-90 cursor-pointer"
                >
                  Aadhaar &amp; PAN eKYC (India)
                </button>
              )}
              <span className="text-[11px] font-mono-tabular text-[var(--sv-text-muted)]">
                Member: {state.profile.memberId}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="kyc-legal-name" className="block text-xs text-[var(--sv-text-muted)] mb-1.5">
                Full Legal Name (Per ID / PAN)
              </label>
              <input
                id="kyc-legal-name"
                type="text"
                required
                disabled={state.kycStatus === 'Approved'}
                value={legalName}
                onChange={(e) => setLegalName(e.target.value)}
                className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] disabled:opacity-60 rounded-lg px-3.5 py-2.5 text-xs text-[var(--sv-text-primary)] outline-hidden"
              />
            </div>

            <div>
              <label htmlFor="kyc-dob" className="block text-xs text-[var(--sv-text-muted)] mb-1.5">
                Date of Birth
              </label>
              <input
                id="kyc-dob"
                type="date"
                required
                disabled={state.kycStatus === 'Approved'}
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] disabled:opacity-60 rounded-lg px-3.5 py-2.5 text-xs font-mono-tabular text-[var(--sv-text-primary)] outline-hidden"
              />
            </div>

            <div className="sm:col-span-2">
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="kyc-country" className="text-xs text-[var(--sv-text-muted)]">
                  Tax Residence / Jurisdiction
                </label>
                <button
                  type="button"
                  onClick={() => onNavigate('jurisdictions')}
                  className="text-[11px] text-[var(--sv-accent-text)] hover:underline cursor-pointer"
                >
                  Inspect 20 Country Laws &rarr;
                </button>
              </div>
              <select
                id="kyc-country"
                disabled={state.kycStatus === 'Approved'}
                value={matchedLaw.country}
                onChange={(e) => handleCountryChange(e.target.value)}
                className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] disabled:opacity-60 rounded-lg px-3.5 py-2.5 text-xs text-[var(--sv-text-primary)] outline-hidden"
              >
                {JURISDICTION_LAWS.map((j) => (
                  <option key={j.id} value={j.country}>
                    {j.country} ({j.isoCode}) — {j.status}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="kyc-doc-type" className="block text-xs text-[var(--sv-text-muted)] mb-1.5">
                Government Document Type
              </label>
              <select
                id="kyc-doc-type"
                disabled={state.kycStatus === 'Approved'}
                value={documentType}
                onChange={(e) => setDocumentType(e.target.value as KycDocumentType)}
                className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] disabled:opacity-60 rounded-lg px-3.5 py-2.5 text-xs text-[var(--sv-text-primary)] outline-hidden"
              >
                <option value="Aadhaar & PAN Combo">Aadhaar &amp; PAN Combo (India eKYC)</option>
                <option value="Aadhaar Card">Aadhaar Card (UIDAI API)</option>
                <option value="PAN Card">PAN Card (Income Tax Dept)</option>
                <option value="Passport">Passport</option>
                <option value="National ID">National ID Card</option>
                <option value="Driver License">Driver&apos;s License</option>
              </select>
            </div>

            <div>
              <label htmlFor="kyc-doc-last4" className="block text-xs text-[var(--sv-text-muted)] mb-1.5">
                Document ID (Last 4–6 Characters)
              </label>
              <input
                id="kyc-doc-last4"
                type="text"
                maxLength={12}
                required
                disabled={state.kycStatus === 'Approved'}
                placeholder="e.g. 9482A"
                value={documentLast4}
                onChange={(e) => setDocumentLast4(e.target.value)}
                className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] disabled:opacity-60 rounded-lg px-3.5 py-2.5 text-xs font-mono-tabular uppercase text-[var(--sv-text-primary)] outline-hidden"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="kyc-tax-id" className="block text-xs text-[var(--sv-text-muted)] mb-1.5">
                {matchedLaw.isoCode === 'IN' || documentType.includes('PAN')
                  ? 'PAN / Tax Identification Number (Required)'
                  : `Tax Identification Number (TIN / SSN) ${requiresTaxId ? '(Required for jurisdiction)' : '(Optional)'}`}
              </label>
              <input
                id="kyc-tax-id"
                type="text"
                maxLength={32}
                required={requiresTaxId}
                disabled={state.kycStatus === 'Approved'}
                placeholder={
                  matchedLaw.isoCode === 'IN' || documentType.includes('PAN')
                    ? 'e.g. ABCDE1234F (Auto-filled via PAN API)'
                    : requiresTaxId
                    ? 'Required by local AML/Tax statute'
                    : 'Optional tax reference'
                }
                value={taxId}
                onChange={(e) => setTaxId(e.target.value)}
                className="w-full bg-[var(--sv-input)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] disabled:opacity-60 rounded-lg px-3.5 py-2.5 text-xs font-mono-tabular uppercase text-[var(--sv-text-primary)] outline-hidden"
              />
            </div>
          </div>

          {/* Dedicated India Aadhaar & PAN API Verification Panel */}
          {isIndiaFlow && (
            <div className="rounded-xl bg-[var(--sv-input)] border border-[var(--sv-accent-border)] p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sv-border-subtle)] pb-2.5">
                <div className="flex items-center gap-2">
                  <Fingerprint className="w-4 h-4 text-[var(--sv-accent-text)]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--sv-text-primary)]">
                    Aadhaar &amp; PAN Live eKYC API Verification
                  </h3>
                  {(aadhaarVerified || panVerified) && (
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[10px] font-bold border ${
                        (!needsAadhaarApi || aadhaarVerified) && (!needsPanApi || panVerified)
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/45 sv-success-glow'
                          : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                      }`}
                    >
                      <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400 sv-check-pop" />
                      <span>
                        {(!needsAadhaarApi || aadhaarVerified) && (!needsPanApi || panVerified)
                          ? 'Verified Status'
                          : '1/2 Checks Verified'}
                      </span>
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[10px] font-semibold border ${
                      apiStatus.mode === 'live'
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                        : 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/30'
                    }`}
                  >
                    <Activity className="w-3 h-3" />
                    <span>{apiStatus.providerLabel}</span>
                  </span>
                  <button
                    type="button"
                    disabled={apiPingBusy}
                    onClick={() => {
                      refreshApiStatus();
                      setShowApiEndpoints((v) => !v);
                    }}
                    className="px-2 py-0.5 rounded-md bg-[var(--sv-surface)] border border-[var(--sv-border)] text-[10px] font-semibold text-[var(--sv-text-secondary)] hover:text-[var(--sv-text-primary)] cursor-pointer"
                  >
                    {apiPingBusy ? 'Checking...' : showApiEndpoints ? 'Hide API' : 'API Info'}
                  </button>
                </div>
              </div>

              {showApiEndpoints && (
                <div className="p-2.5 rounded-lg bg-[var(--sv-surface)] border border-[var(--sv-border)] text-[11px] space-y-1">
                  <div className="font-semibold text-[var(--sv-text-primary)]">
                    Active Backend Aadhaar &amp; PAN API Routes ({apiStatus.mode.toUpperCase()} Mode)
                  </div>
                  <div className="font-mono-tabular text-[10px] text-[var(--sv-text-muted)] space-y-0.5">
                    {(
                      apiStatus.endpoints || [
                        'GET /api/kyc/status',
                        'POST /api/kyc/aadhaar/ocr-extract',
                        'POST /api/kyc/aadhaar/generate-otp',
                        'POST /api/kyc/aadhaar/verify-otp',
                        'POST /api/kyc/pan/verify',
                      ]
                    ).map((ep) => (
                      <div key={ep}>{ep}</div>
                    ))}
                  </div>
                </div>
              )}

              {/* Aadhaar OTP API Block */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="kyc-aadhaar-num" className="text-xs font-semibold text-[var(--sv-text-primary)]">
                    1. Aadhaar Number Verification (12-Digit UIDAI Verhoeff + OTP)
                  </label>
                  {aadhaarVerified && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Verified ({aadhaarMasked})
                    </span>
                  )}
                </div>

                {!aadhaarVerified ? (
                  <div className="space-y-2.5">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        id="kyc-aadhaar-num"
                        type="text"
                        inputMode="numeric"
                        maxLength={14}
                        disabled={state.kycStatus === 'Approved' || aadhaarBusy}
                        placeholder="Enter 12-digit Aadhaar (e.g. 2345 6789 0125)"
                        value={aadhaarInput}
                        onChange={(e) => {
                          setAadhaarInput(formatAadhaarInput(e.target.value));
                          setAadhaarMsg(null);
                        }}
                        className="flex-1 bg-[var(--sv-surface)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3.5 py-2 text-xs font-mono-tabular text-[var(--sv-text-primary)] outline-hidden"
                      />
                      <button
                        type="button"
                        disabled={!aadhaarChecksumOk || aadhaarBusy || state.kycStatus === 'Approved'}
                        onClick={handleSendAadhaarOtp}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] disabled:opacity-40 text-[var(--sv-accent-ink)] text-xs font-bold shrink-0 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{aadhaarBusy ? 'Sending...' : 'Send Aadhaar OTP'}</span>
                      </button>
                    </div>

                    {aadhaarDigits.length > 0 && (
                      <div className="text-[11px] font-mono-tabular">
                        {aadhaarChecksumOk ? (
                          <span className="text-emerald-700 dark:text-emerald-400">
                            UIDAI Verhoeff Checksum Passed · Will be stored masked as {maskAadhaarNumber(aadhaarDigits)}
                          </span>
                        ) : (
                          <span className="text-amber-700 dark:text-amber-300">
                            {aadhaarDigits.length < 12
                              ? `${12 - aadhaarDigits.length} more digit(s) needed (must start with 2–9)`
                              : 'Invalid Verhoeff checksum — check your 12-digit Aadhaar number'}
                          </span>
                        )}
                      </div>
                    )}

                    {aadhaarOtpSentRef && (
                      <div className="p-3 rounded-lg bg-[var(--sv-surface)] border border-[var(--sv-border)] space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="text-[var(--sv-text-secondary)]">
                            OTP Reference: <strong className="font-mono-tabular">{aadhaarOtpSentRef}</strong>
                          </span>
                          {aadhaarSandboxHint && (
                            <span className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 font-mono-tabular font-bold text-sky-700 dark:text-sky-300">
                              Sandbox Test OTP: {aadhaarSandboxHint}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            placeholder="Enter 6-digit Aadhaar OTP"
                            value={aadhaarOtp}
                            onChange={(e) =>
                              setAadhaarOtp(e.target.value.replace(/\D/g, '').slice(0, 6))
                            }
                            className="flex-1 bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg px-3 py-2 text-xs font-mono-tabular text-[var(--sv-text-primary)] outline-hidden"
                          />
                          <button
                            type="button"
                            disabled={aadhaarOtp.length !== 6 || aadhaarBusy}
                            onClick={handleVerifyAadhaarOtp}
                            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white text-xs font-bold shrink-0 cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            <span>{aadhaarBusy ? 'Verifying...' : 'Verify Aadhaar OTP'}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/40 sv-success-glow flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-700 dark:text-emerald-300">
                    <span className="inline-flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 sv-check-pop" />
                      <span>
                        Masked ID: <strong className="font-mono-tabular">{aadhaarMasked}</strong> · API Ref:{' '}
                        <strong className="font-mono-tabular">{aadhaarRefId}</strong>
                      </span>
                    </span>
                    {state.kycStatus !== 'Approved' && (
                      <button
                        type="button"
                        onClick={() => {
                          setAadhaarVerified(false);
                          setAadhaarOtpSentRef('');
                        }}
                        className="text-[11px] underline cursor-pointer"
                      >
                        Re-verify
                      </button>
                    )}
                  </div>
                )}

                {aadhaarMsg && (
                  <div
                    className={`text-[11px] ${
                      aadhaarMsg.ok
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {aadhaarMsg.text}
                  </div>
                )}
              </div>

              {/* PAN Verification API Block */}
              <div className="space-y-2.5 pt-2 border-t border-[var(--sv-border-subtle)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="kyc-pan-num" className="text-xs font-semibold text-[var(--sv-text-primary)]">
                    2. PAN Card Verification (10-Char Permanent Account Number)
                  </label>
                  {panVerified ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/45 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 sv-success-glow">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 sv-check-pop" />
                      <span>Verified · {normalizedPan}</span>
                    </span>
                  ) : panFormatOk ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3 h-3 sv-check-pop" />
                      <span>Format Valid</span>
                    </span>
                  ) : null}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <input
                      id="kyc-pan-num"
                      type="text"
                      maxLength={10}
                      disabled={state.kycStatus === 'Approved' || panBusy}
                      placeholder="ABCDE1234F"
                      value={panInput}
                      onChange={(e) => {
                        setPanInput(normalizePan(e.target.value));
                        setPanVerified(false);
                        setPanMsg(null);
                      }}
                      className={`w-full bg-[var(--sv-surface)] border rounded-lg pl-3.5 pr-9 py-2 text-xs font-mono-tabular uppercase text-[var(--sv-text-primary)] outline-hidden transition-all ${
                        panVerified
                          ? 'border-emerald-500/60 sv-success-glow'
                          : panFormatOk
                          ? 'border-emerald-500/40'
                          : 'border-[var(--sv-border)] focus:border-[var(--sv-accent)]'
                      }`}
                    />
                    {(panVerified || panFormatOk) && (
                      <span
                        aria-label={panVerified ? 'PAN verified checkmark' : 'Valid PAN format checkmark'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none flex items-center justify-center"
                      >
                        <CheckCircle2
                          className={`w-4 h-4 sv-check-pop ${
                            panVerified
                              ? 'text-emerald-500 drop-shadow-[0_0_8px_rgba(16,185,129,0.75)]'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        />
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={!panFormatOk || panBusy || state.kycStatus === 'Approved'}
                    onClick={handleVerifyPan}
                    className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border disabled:opacity-40 text-xs font-bold shrink-0 cursor-pointer transition-all ${
                      panVerified
                        ? 'bg-emerald-500/15 border-emerald-500/45 text-emerald-700 dark:text-emerald-300 sv-success-glow'
                        : 'bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border-[var(--sv-border)] text-[var(--sv-text-primary)]'
                    }`}
                  >
                    {panVerified ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 sv-check-pop" />
                    ) : (
                      <CreditCard className="w-3.5 h-3.5 text-[var(--sv-accent-text)]" />
                    )}
                    <span>
                      {panBusy ? 'Checking...' : panVerified ? 'PAN Verified' : 'Verify PAN API'}
                    </span>
                  </button>
                </div>

                {panVerified && (
                  <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/40 sv-success-glow flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-700 dark:text-emerald-300">
                    <span className="inline-flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 sv-check-pop" />
                      <span>
                        PAN <strong className="font-mono-tabular">{normalizedPan}</strong> validated &amp; linked ({getPanHolderType(normalizedPan)})
                      </span>
                    </span>
                    <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold uppercase tracking-wider">
                      Verified
                    </span>
                  </div>
                )}

                {normalizedPan.length > 0 && !panVerified && (
                  <div className="text-[11px] font-mono-tabular">
                    {panFormatOk ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Valid PAN Format · Category: {getPanHolderType(normalizedPan)}</span>
                      </span>
                    ) : (
                      <span className="text-amber-700 dark:text-amber-300">
                        Must be 5 letters + 4 digits + 1 letter (e.g. ABCDE1234F)
                      </span>
                    )}
                  </div>
                )}

                {panMsg && (
                  <div
                    className={`text-[11px] ${
                      panMsg.ok
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {panMsg.text}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Document File Verification Picker */}
          <div>
            <span className="block text-xs text-[var(--sv-text-muted)] mb-1.5">
              Upload Government ID / Masked Aadhaar or PAN Scan (PDF, PNG, JPG — locally hashed)
            </span>
            <label className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-[var(--sv-input)] border border-dashed border-[var(--sv-border-strong)] hover:border-[var(--sv-accent)] cursor-pointer transition-colors">
              <div className="flex items-center gap-3 min-w-0">
                <UploadCloud className="w-5 h-5 text-[var(--sv-accent-text)] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--sv-text-primary)] truncate">
                    {fileName || 'Select identity document file...'}
                  </div>
                  <div className="text-[11px] text-[var(--sv-text-muted)] font-mono-tabular mt-0.5 truncate">
                    {checksum
                      ? `${fileSizeKb} KB · SHA-256: ${checksum}`
                      : 'Max 25 MB · Metadata & cryptographic hash stored'}
                  </div>
                </div>
              </div>
              <input
                type="file"
                accept=".pdf,image/*"
                disabled={state.kycStatus === 'Approved'}
                onChange={handleFileChange}
                className="sr-only"
              />
              <span className="px-3 py-1.5 rounded-lg bg-[var(--sv-surface-elevated)] border border-[var(--sv-border)] text-[11px] font-semibold text-[var(--sv-text-primary)] shrink-0">
                {fileName ? 'Replace File' : 'Choose File'}
              </span>
            </label>
          </div>

          {fileName && (
            <AadhaarOcrScanner
              fileName={fileName}
              fileSizeKb={fileSizeKb}
              previewUrl={previewUrl}
              isImage={previewIsImage}
              scanning={ocrScanning}
              ocrResult={ocrResult}
              disabled={state.kycStatus === 'Approved'}
              onRescan={() =>
                runAadhaarOcrScan(fileName, checksum, legalName || state.profile.fullName)
              }
              onAutofillAadhaarInput={(sampleNum) => {
                if (!isIndiaFlow) {
                  setCountry('India');
                  setDocumentType('Aadhaar & PAN Combo');
                }
                setAadhaarInput(formatAadhaarInput(sampleNum));
                setAadhaarVerified(false);
                setAadhaarMsg({
                  ok: true,
                  text: 'Loaded OCR-extracted Verhoeff Aadhaar number. Click "Send Aadhaar OTP" to complete API verification.',
                });
              }}
            />
          )}

          {/* Attestation */}
          <label className="flex items-start gap-2.5 text-xs text-[var(--sv-text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              disabled={state.kycStatus === 'Approved'}
              checked={selfieConfirmed}
              onChange={(e) => setSelfieConfirmed(e.target.checked)}
              className="mt-0.5 accent-[var(--sv-accent)]"
            />
            <span>
              I certify that the submitted document matches my legal identity and that I comply with
              all digital asset &amp; tax rules in <strong>{matchedLaw.country}</strong> (only masked
              Aadhaar digits &amp; verification references are stored).
            </span>
          </label>

          {state.kycStatus !== 'Approved' && (
            <div className="space-y-2">
              {(needsAadhaarApi && !aadhaarVerified) || (needsPanApi && !panVerified) ? (
                <div className="text-[11px] text-amber-700 dark:text-amber-300">
                  Complete the{' '}
                  {needsAadhaarApi && !aadhaarVerified ? 'Aadhaar OTP verification' : ''}
                  {needsAadhaarApi && !aadhaarVerified && needsPanApi && !panVerified ? ' and ' : ''}
                  {needsPanApi && !panVerified ? 'PAN API verification' : ''} above before submitting.
                </div>
              ) : null}
              <button
                type="submit"
                disabled={!canSubmit || submitting}
                className="w-full py-2.5 px-4 rounded-xl bg-[var(--sv-accent)] hover:bg-[var(--sv-accent-hover)] disabled:opacity-40 disabled:cursor-not-allowed text-[var(--sv-accent-ink)] text-xs font-bold transition-colors cursor-pointer"
              >
                {submitting
                  ? 'Submitting KYC Packet...'
                  : state.kycStatus === 'Pending'
                  ? 'Update Pending KYC Submission'
                  : 'Submit KYC for Admin Approval'}
              </button>
            </div>
          )}
        </form>

        {/* Live Linked Jurisdiction Rules Card (5 cols) */}
        <div className="xl:col-span-5 bg-[var(--sv-surface)] border border-[var(--sv-border)] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--sv-border-subtle)] pb-3">
            <div className="flex items-center gap-2">
              <Scale className="w-4 h-4 text-[var(--sv-accent-text)]" />
              <h3 className="text-sm font-semibold text-[var(--sv-text-primary)]">
                Jurisdiction Law Check: {matchedLaw.country}
              </h3>
            </div>
            <span className="px-2 py-0.5 rounded-md bg-[var(--sv-input)] border border-[var(--sv-border)] text-[11px] font-mono-tabular font-bold text-[var(--sv-accent-text)]">
              {matchedLaw.isoCode}
            </span>
          </div>

          {isRestrictedCountry && (
            <div className="p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-300 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Restricted Regulatory Regime</span>
              </div>
              <p className="leading-relaxed">
                {matchedLaw.country} is classified as <strong>Restricted</strong>. Admin review
                and additional statutory documentation apply before staking or withdrawals may be authorized.
              </p>
            </div>
          )}

          <div className="bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-lg p-3.5 space-y-1">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--sv-text-subtle)]">
              Required AML / KYC Standard
            </div>
            <div className="text-xs font-semibold text-sky-700 dark:text-sky-300">
              {matchedLaw.kycRequired}
            </div>
            <div className="text-[11px] text-[var(--sv-text-muted)]">
              Regulator: {matchedLaw.regulator}
            </div>
          </div>

          <div className="space-y-2.5 text-xs">
            <div>
              <div className="font-semibold text-[var(--sv-table-col)] uppercase text-[11px]">
                Staking Rule
              </div>
              <p className="text-[var(--sv-text-secondary)] mt-1 leading-relaxed">
                {matchedLaw.stakingRule}
              </p>
            </div>

            <div>
              <div className="font-semibold text-[var(--sv-table-col)] uppercase text-[11px]">
                Tax &amp; Reporting
              </div>
              <p className="text-[var(--sv-text-secondary)] mt-1 leading-relaxed">
                {matchedLaw.taxSummary}
              </p>
            </div>

            <div>
              <div className="font-semibold text-[var(--sv-table-col)] uppercase text-[11px]">
                Statutes Referenced
              </div>
              <ul className="mt-1.5 space-y-1">
                {matchedLaw.keyStatutes.map((s) => (
                  <li key={s} className="flex items-center gap-2 text-[var(--sv-text-primary)]">
                    <FileText className="w-3.5 h-3.5 text-[var(--sv-accent-text)] shrink-0" />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="pt-3 border-t border-[var(--sv-border-subtle)] flex items-center gap-2 text-[11px] text-[var(--sv-text-muted)]">
            <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <span>
              Submitting KYC updates your profile country to {matchedLaw.country} and notifies the Compliance Admin.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
