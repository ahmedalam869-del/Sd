import React from 'react';
import {
  ScanLine,
  FileText,
  Sparkles,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { buildVerhoeffAadhaarFromSeed, isValidAadhaarNumber, maskAadhaarNumber } from '../utils/indiaKyc';

export interface AadhaarOcrResult {
  extractedName: string;
  last4Digits: string;
  maskedAadhaar: string;
  verhoeffSampleNumber: string;
  confidencePercent: number;
  extractionSource: string;
}

const IGNORED_FILENAME_WORDS = new Set([
  'aadhaar',
  'aadhar',
  'adhar',
  'pan',
  'kyc',
  'card',
  'front',
  'back',
  'scan',
  'copy',
  'doc',
  'document',
  'uidai',
  'eaadhaar',
  'img',
  'image',
  'photo',
  'screenshot',
  'file',
  'verified',
  'masked',
  'id',
  'pdf',
  'png',
  'jpg',
  'jpeg',
  'webp',
]);

export function simulateAadhaarOcrExtraction(
  fileName: string,
  checksum: string,
  fallbackName: string
): AadhaarOcrResult {
  const baseName = fileName.replace(/\.[^.]+$/, '');
  const full12Match = baseName.replace(/[\s_-]+/g, '').match(/[2-9][0-9]{11}/);
  const fourDigitMatches = baseName.match(/\d{4}/g);

  let verhoeffSampleNumber = '';
  let extractionSource = 'SHA-256 Layout Fingerprint + UIDAI Template';

  if (full12Match && isValidAadhaarNumber(full12Match[0])) {
    verhoeffSampleNumber = full12Match[0];
    extractionSource = '12-Digit UIDAI Number Zone';
  } else if (fourDigitMatches && fourDigitMatches.length > 0) {
    const tail = fourDigitMatches[fourDigitMatches.length - 1];
    verhoeffSampleNumber = buildVerhoeffAadhaarFromSeed(checksum || baseName, tail);
    extractionSource = 'Aadhaar Last-4 Printed Strip';
  } else {
    verhoeffSampleNumber = buildVerhoeffAadhaarFromSeed(checksum || baseName);
  }

  const last4Digits = verhoeffSampleNumber.slice(-4);
  const maskedAadhaar = maskAadhaarNumber(verhoeffSampleNumber);

  // Parse holder name tokens from filename if present, else use profile/entered legal name
  const cleanedTokens = baseName
    .split(/[^a-zA-Z]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !IGNORED_FILENAME_WORDS.has(t.toLowerCase()));

  const extractedName = (
    cleanedTokens.length >= 2
      ? cleanedTokens.slice(0, 3).join(' ')
      : cleanedTokens.length === 1 && fallbackName.trim().length >= 2
      ? fallbackName.trim()
      : cleanedTokens.length === 1
      ? `${cleanedTokens[0]} KUMAR`
      : fallbackName.trim().length >= 2
      ? fallbackName.trim()
      : 'AARAV SHARMA'
  ).toUpperCase();

  const checksumNum = parseInt((checksum || '9A').slice(0, 2), 16) || 74;
  const confidencePercent = Number((95.2 + (checksumNum % 42) / 10).toFixed(1));

  return {
    extractedName,
    last4Digits,
    maskedAadhaar,
    verhoeffSampleNumber,
    confidencePercent,
    extractionSource,
  };
}

interface AadhaarOcrScannerProps {
  fileName: string;
  fileSizeKb: number;
  previewUrl: string | null;
  isImage: boolean;
  scanning: boolean;
  ocrResult: AadhaarOcrResult | null;
  disabled?: boolean;
  onRescan: () => void;
  onAutofillAadhaarInput: (aadhaarNumber: string) => void;
}

export const AadhaarOcrScanner: React.FC<AadhaarOcrScannerProps> = ({
  fileName,
  fileSizeKb,
  previewUrl,
  isImage,
  scanning,
  ocrResult,
  disabled,
  onRescan,
  onAutofillAadhaarInput,
}) => {
  if (!fileName) return null;

  return (
    <div className="rounded-xl bg-[var(--sv-input)] border border-[var(--sv-border)] p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ScanLine className={`w-4 h-4 text-[var(--sv-accent-text)] ${scanning ? 'animate-pulse' : ''}`} />
          <span className="text-xs font-bold text-[var(--sv-text-primary)]">
            Aadhaar Document Preview &amp; Simulated OCR Scanner
          </span>
        </div>
        <div className="flex items-center gap-2">
          {ocrResult && !scanning && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/25 text-[10px] font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
              <Sparkles className="w-3 h-3" />
              {ocrResult.confidencePercent}% OCR Match
            </span>
          )}
          <button
            type="button"
            disabled={scanning || disabled}
            onClick={onRescan}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--sv-surface)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-[11px] font-semibold text-[var(--sv-text-primary)] disabled:opacity-40 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 text-[var(--sv-accent-text)] ${scanning ? 'animate-spin' : ''}`} />
            <span>{scanning ? 'Scanning...' : 'Re-scan OCR'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-stretch">
        {/* Document Preview Box (5 cols) */}
        <div className="md:col-span-5 relative rounded-lg overflow-hidden border border-[var(--sv-border)] bg-[var(--sv-surface)] min-h-[148px] flex items-center justify-center">
          {isImage && previewUrl && previewUrl.startsWith('blob:') ? (
            <img
              src={previewUrl}
              alt="Uploaded Aadhaar document preview"
              className="w-full h-36 object-cover"
            />
          ) : (
            <div className="p-4 text-center space-y-2">
              <div className="w-10 h-10 rounded-lg bg-[var(--sv-accent-soft)] border border-[var(--sv-accent-border)] flex items-center justify-center mx-auto">
                <FileText className="w-5 h-5 text-[var(--sv-accent-text)]" />
              </div>
              <div className="text-xs font-semibold text-[var(--sv-text-primary)] break-all line-clamp-2">
                {fileName}
              </div>
              <div className="text-[10px] font-mono-tabular text-[var(--sv-text-muted)]">
                Document Sheet · {fileSizeKb} KB
              </div>
            </div>
          )}

          {/* Animated OCR Scan Sweep Overlay */}
          {scanning && (
            <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-[1px] flex flex-col items-center justify-center p-3 text-center">
              <div className="w-full h-0.5 bg-[var(--sv-accent)] shadow-[0_0_12px_var(--sv-accent)] animate-pulse mb-2" />
              <span className="text-[11px] font-semibold text-white">
                Scanning Aadhaar Name &amp; Last 4 Digits...
              </span>
              <span className="text-[10px] font-mono-tabular text-sky-300 mt-0.5">
                Running UIDAI Verhoeff Pattern Parser
              </span>
            </div>
          )}
        </div>

        {/* Extracted Fields Panel (7 cols) */}
        <div className="md:col-span-7 rounded-lg bg-[var(--sv-surface)] border border-[var(--sv-border)] p-3.5 flex flex-col justify-between space-y-3">
          {scanning ? (
            <div className="space-y-2.5 my-auto">
              <div className="text-xs font-semibold text-[var(--sv-text-primary)]">
                Simulated OCR Extraction In Progress...
              </div>
              <div className="h-1.5 w-full rounded-full bg-[var(--sv-input)] overflow-hidden">
                <div className="h-full w-2/3 bg-[var(--sv-accent)] rounded-full animate-pulse" />
              </div>
              <p className="text-[11px] text-[var(--sv-text-muted)]">
                Detecting holder legal name block and masking first 8 Aadhaar digits.
              </p>
            </div>
          ) : ocrResult ? (
            <>
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[var(--sv-text-subtle)]">
                  <span>Auto-Extracted OCR Output</span>
                  <span>{ocrResult.extractionSource}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="p-2.5 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)]">
                    <div className="text-[10px] text-[var(--sv-text-muted)] flex items-center gap-1">
                      <UserCheck className="w-3 h-3 text-[var(--sv-accent-text)]" />
                      <span>Extracted Name</span>
                    </div>
                    <div className="text-xs font-bold text-[var(--sv-text-primary)] mt-0.5 truncate">
                      {ocrResult.extractedName}
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-[var(--sv-input)] border border-[var(--sv-border)]">
                    <div className="text-[10px] text-[var(--sv-text-muted)] flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                      <span>Masked Aadhaar (Last 4)</span>
                    </div>
                    <div className="text-xs font-bold font-mono-tabular text-emerald-700 dark:text-emerald-400 mt-0.5">
                      {ocrResult.maskedAadhaar}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--sv-border-subtle)] text-[11px]">
                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  Name &amp; Last 4 ({ocrResult.last4Digits}) auto-filled in KYC form
                </span>
                {!disabled && (
                  <button
                    type="button"
                    onClick={() => onAutofillAadhaarInput(ocrResult.verhoeffSampleNumber)}
                    className="px-2.5 py-1 rounded-md bg-[var(--sv-accent-soft)] border border-[var(--sv-accent-border)] text-[11px] font-semibold text-[var(--sv-accent-text)] hover:opacity-90 cursor-pointer"
                  >
                    Fill Verhoeff Aadhaar in OTP Box
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="text-xs text-[var(--sv-text-muted)] my-auto">
              Click <strong>Re-scan OCR</strong> to extract Aadhaar name and last 4 digits.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
