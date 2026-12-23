import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { QrCode, Download, Copy, Check, Wallet, Link2 } from 'lucide-react';

interface DepositQrCardProps {
  networkLabel: string;
  asset: string;
  uriScheme: string;
  treasuryAddress: string;
  usdAmount: number;
  onCopyText: (text: string, label: string) => void;
}

function validateAddressHint(asset: string, networkLabel: string, addr: string): string | null {
  const trimmed = addr.trim();
  if (!trimmed) return 'Enter a wallet address to generate its QR code.';
  if (asset === 'BTC' && !/^(bc1|[13])[a-zA-HJ-NP-Z0-9]{20,60}$/.test(trimmed)) {
    return 'Bitcoin addresses typically start with bc1, 1, or 3.';
  }
  if (
    (asset === 'ETH' || asset === 'USDC' || networkLabel.includes('BEP-20')) &&
    !/^0x[a-fA-F0-9]{40}$/.test(trimmed)
  ) {
    return 'EVM / ETH addresses are 42 characters starting with 0x.';
  }
  if (networkLabel.includes('TRC-20') && !/^T[a-zA-Z0-9]{30,36}$/.test(trimmed)) {
    return 'TRON TRC-20 USDT addresses start with T (34 chars).';
  }
  return null;
}

export const DepositQrCard: React.FC<DepositQrCardProps> = ({
  networkLabel,
  asset,
  uriScheme,
  treasuryAddress,
  usdAmount,
  onCopyText,
}) => {
  const [addressMode, setAddressMode] = useState<'treasury' | 'custom'>('treasury');
  const [customAddress, setCustomAddress] = useState('');
  const [payloadFormat, setPayloadFormat] = useState<'raw' | 'uri'>('raw');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedPayload, setCopiedPayload] = useState(false);

  const activeAddress = useMemo(() => {
    if (addressMode === 'custom' && customAddress.trim()) {
      return customAddress.trim();
    }
    return treasuryAddress;
  }, [addressMode, customAddress, treasuryAddress]);

  const addressWarning =
    addressMode === 'custom' ? validateAddressHint(asset, networkLabel, customAddress) : null;

  const qrPayload = useMemo(() => {
    if (!activeAddress) return '';
    if (payloadFormat === 'raw') return activeAddress;
    const params = new URLSearchParams();
    params.set('label', `Solis Vault ${asset}`);
    if (usdAmount > 0 && (asset === 'USDT' || asset === 'USDC')) {
      params.set('amount', usdAmount.toFixed(2));
    }
    return `${uriScheme}:${activeAddress}?${params.toString()}`;
  }, [activeAddress, asset, payloadFormat, uriScheme, usdAmount]);

  useEffect(() => {
    let cancelled = false;
    if (!qrPayload) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(qrPayload, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 224,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [qrPayload]);

  const handleCopyPayload = () => {
    if (!qrPayload) return;
    onCopyText(qrPayload, `${networkLabel} QR payload`);
    setCopiedPayload(true);
    setTimeout(() => setCopiedPayload(false), 1800);
  };

  return (
    <div className="bg-[var(--sv-input)] border border-[var(--sv-border)] rounded-xl p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <QrCode className="w-4 h-4 text-[var(--sv-accent-text)]" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--sv-text-primary)]">
            Instant Scan QR Generator ({asset})
          </h3>
        </div>

        <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[var(--sv-surface)] border border-[var(--sv-border)]">
          <button
            type="button"
            onClick={() => setAddressMode('treasury')}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold cursor-pointer ${
              addressMode === 'treasury'
                ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)] font-bold'
                : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
            }`}
          >
            <Wallet className="w-3 h-3" />
            <span>Vault Address</span>
          </button>
          <button
            type="button"
            onClick={() => setAddressMode('custom')}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold cursor-pointer ${
              addressMode === 'custom'
                ? 'bg-[var(--sv-accent)] text-[var(--sv-accent-ink)] font-bold'
                : 'text-[var(--sv-text-muted)] hover:text-[var(--sv-text-primary)]'
            }`}
          >
            <span>Custom Address</span>
          </button>
        </div>
      </div>

      {addressMode === 'custom' && (
        <div className="space-y-1.5">
          <label
            htmlFor="deposit-custom-qr-address"
            className="block text-[11px] text-[var(--sv-text-muted)]"
          >
            Custom {networkLabel} Address
          </label>
          <input
            id="deposit-custom-qr-address"
            type="text"
            maxLength={120}
            placeholder={
              asset === 'BTC'
                ? 'bc1q...'
                : networkLabel.includes('TRC-20')
                ? 'T...'
                : '0x...'
            }
            value={customAddress}
            onChange={(e) => setCustomAddress(e.target.value)}
            className="w-full bg-[var(--sv-surface)] border border-[var(--sv-border)] focus:border-[var(--sv-accent)] rounded-lg px-3 py-2 text-xs font-mono-tabular text-[var(--sv-text-primary)] outline-hidden"
          />
          {addressWarning && (
            <p className="text-[11px] text-amber-700 dark:text-amber-300">{addressWarning}</p>
          )}
        </div>
      )}

      <div className="flex flex-col sm:flex-row items-center gap-4">
        {/* High-contrast white QR frame for instant phone scanning */}
        <div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-sm shrink-0 flex items-center justify-center w-[184px] h-[184px]">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`${networkLabel} scan QR code`}
              className="w-full h-full object-contain"
            />
          ) : (
            <span className="text-[11px] text-slate-500 text-center px-3">
              Enter an address to render QR code
            </span>
          )}
        </div>

        <div className="flex-1 min-w-0 w-full space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[var(--sv-text-muted)]">
              QR Payload Format
            </span>
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[var(--sv-surface)] border border-[var(--sv-border)]">
              <button
                type="button"
                onClick={() => setPayloadFormat('raw')}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                  payloadFormat === 'raw'
                    ? 'bg-[var(--sv-accent-soft)] text-[var(--sv-accent-text)]'
                    : 'text-[var(--sv-text-muted)]'
                }`}
              >
                Address Only
              </button>
              <button
                type="button"
                onClick={() => setPayloadFormat('uri')}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                  payloadFormat === 'uri'
                    ? 'bg-[var(--sv-accent-soft)] text-[var(--sv-accent-text)]'
                    : 'text-[var(--sv-text-muted)]'
                }`}
              >
                <Link2 className="w-2.5 h-2.5" />
                <span>Payment URI</span>
              </button>
            </div>
          </div>

          <div className="p-2.5 rounded-lg bg-[var(--sv-surface)] border border-[var(--sv-border)]">
            <div className="text-[10px] uppercase tracking-wider text-[var(--sv-text-subtle)] mb-1">
              Encoded Scannable String ({networkLabel})
            </div>
            <code className="block text-[11px] font-mono-tabular text-[var(--sv-text-primary)] break-all">
              {qrPayload || '—'}
            </code>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!qrPayload}
              onClick={handleCopyPayload}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--sv-surface-elevated)] hover:bg-[var(--sv-surface-hover)] border border-[var(--sv-border)] text-xs font-semibold text-[var(--sv-text-primary)] disabled:opacity-40 cursor-pointer"
            >
              {copiedPayload ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5 text-[var(--sv-accent-text)]" />}
              <span>{copiedPayload ? 'Copied Payload' : 'Copy QR Payload'}</span>
            </button>

            {qrDataUrl && (
              <a
                href={qrDataUrl}
                download={`solis-vault-${asset.toLowerCase()}-deposit-qr.png`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--sv-accent-soft)] hover:opacity-90 border border-[var(--sv-accent-border)] text-xs font-semibold text-[var(--sv-accent-text)]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download QR</span>
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
