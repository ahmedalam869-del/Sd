const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateBase32Secret(byteLength = 20): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);

  let bits = 0;
  let value = 0;
  let output = '';

  for (let i = 0; i < bytes.length; i += 1) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function formatSecretForDisplay(secret: string): string {
  return secret
    .replace(/[^A-Z2-7]/gi, '')
    .toUpperCase()
    .replace(/(.{4})/g, '$1 ')
    .trim();
}

export function buildOtpAuthUri(
  secret: string,
  accountLabel: string,
  issuer = 'SolisVaultCRM'
): string {
  const cleanSecret = secret.replace(/[^A-Z2-7]/gi, '').toUpperCase();
  const label = encodeURIComponent(`${issuer}:${accountLabel}`);
  return `otpauth://totp/${label}?secret=${cleanSecret}&issuer=${encodeURIComponent(
    issuer
  )}&algorithm=SHA1&digits=6&period=30`;
}

function decodeBase32(input: string): Uint8Array {
  const cleaned = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const output: number[] = [];

  for (let i = 0; i < cleaned.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(output);
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function generateTotpToken(
  secret: string,
  counterOffset = 0,
  periodSeconds = 30
): Promise<string> {
  const keyBytes = decodeBase32(secret);
  if (keyBytes.length === 0) {
    throw new Error('Invalid TOTP Base32 secret.');
  }
  const keyBuffer = new ArrayBuffer(keyBytes.length);
  new Uint8Array(keyBuffer).set(keyBytes);

  const counter = Math.floor(Date.now() / 1000 / periodSeconds) + counterOffset;
  const counterBytes = new Uint8Array(8);
  const view = new DataView(counterBytes.buffer);
  const high = Math.floor(counter / 0x100000000);
  const low = counter >>> 0;
  view.setUint32(0, high, false);
  view.setUint32(4, low, false);

  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBuffer,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign']
  );

  const sigBuffer = await crypto.subtle.sign('HMAC', cryptoKey, counterBytes);
  const hmac = new Uint8Array(sigBuffer);
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const otp = (binary % 1000000).toString().padStart(6, '0');
  return otp;
}

export async function verifyTotpToken(
  secret: string,
  token: string,
  window = 1
): Promise<boolean> {
  const normalized = token.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) return false;

  let matched = false;
  for (let offset = -window; offset <= window; offset += 1) {
    const expected = await generateTotpToken(secret, offset);
    if (constantTimeEqual(expected, normalized)) {
      matched = true;
    }
  }
  return matched;
}

export function generatePinSalt(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashWithdrawalPin(pin: string, salt: string): Promise<string> {
  const normalized = pin.trim();
  if (!/^\d{6}$/.test(normalized)) {
    throw new Error('Withdrawal PIN must be exactly 6 digits.');
  }
  const encoded = new TextEncoder().encode(`${salt}:${normalized}`);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function verifyWithdrawalPin(
  pin: string,
  salt: string,
  expectedHash: string
): Promise<boolean> {
  const normalized = pin.trim();
  if (!/^\d{6}$/.test(normalized) || !salt || !expectedHash) return false;
  const computed = await hashWithdrawalPin(normalized, salt);
  return constantTimeEqual(computed, expectedHash);
}
