// UIDAI Verhoeff dihedral group D5 checksum tables for 12-digit Aadhaar validation
const VERHOEFF_D: number[][] = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];

const VERHOEFF_P: number[][] = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

export const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

const PAN_HOLDER_TYPES: Record<string, string> = {
  P: 'Individual / Person',
  C: 'Company',
  H: 'Hindu Undivided Family (HUF)',
  F: 'Partnership Firm',
  A: 'Association of Persons (AOP)',
  T: 'Trust',
  B: 'Body of Individuals (BOI)',
  L: 'Local Authority',
  J: 'Artificial Juridical Person',
  G: 'Government Agency',
};

export function normalizeAadhaarDigits(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 12);
}

export function formatAadhaarInput(raw: string): string {
  const digits = normalizeAadhaarDigits(raw);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

export function maskAadhaarNumber(raw: string): string {
  const digits = normalizeAadhaarDigits(raw);
  if (digits.length < 4) return '';
  return `XXXX-XXXX-${digits.slice(-4)}`;
}

const VERHOEFF_INV = [0, 4, 3, 2, 1, 5, 6, 7, 8, 9];

export function isValidAadhaarNumber(raw: string): boolean {
  const digits = normalizeAadhaarDigits(raw);
  if (!/^[2-9][0-9]{11}$/.test(digits)) {
    return false;
  }
  let c = 0;
  const reversed = digits.split('').reverse().map(Number);
  for (let i = 0; i < reversed.length; i += 1) {
    c = VERHOEFF_D[c][VERHOEFF_P[i % 8][reversed[i]]];
  }
  return c === 0;
}

export function buildVerhoeffAadhaarFromSeed(seed: string, preferredLast4?: string): string {
  const hex = seed.replace(/[^0-9a-fA-F]/g, '') || '23456789123';
  const digits: number[] = [];
  const firstDigit = (parseInt(hex[0] || '2', 16) % 8) + 2; // 2..9 per UIDAI spec
  digits.push(firstDigit);
  for (let i = 1; i < 8; i += 1) {
    const code = parseInt(hex[i % hex.length] || String(i), 16) % 10;
    digits.push(code);
  }
  const tail = (preferredLast4 || '').replace(/\D/g, '').slice(-4);
  if (tail.length === 4) {
    digits.push(Number(tail[0]), Number(tail[1]), Number(tail[2]));
    // Compute Verhoeff check digit for position 0 of reversed array (12th digit)
    let c = 0;
    const rev11 = [...digits].reverse();
    for (let i = 0; i < rev11.length; i += 1) {
      c = VERHOEFF_D[c][VERHOEFF_P[(i + 1) % 8][rev11[i]]];
    }
    digits.push(VERHOEFF_INV[c]);
    return digits.join('');
  }
  for (let i = 8; i < 11; i += 1) {
    digits.push(parseInt(hex[i % hex.length] || String(i), 16) % 10);
  }
  let c = 0;
  const rev11 = [...digits].reverse();
  for (let i = 0; i < rev11.length; i += 1) {
    c = VERHOEFF_D[c][VERHOEFF_P[(i + 1) % 8][rev11[i]]];
  }
  digits.push(VERHOEFF_INV[c]);
  return digits.join('');
}

export function normalizePan(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 10);
}

export function isValidPanNumber(raw: string): boolean {
  return PAN_REGEX.test(normalizePan(raw));
}

export function getPanHolderType(raw: string): string {
  const pan = normalizePan(raw);
  if (pan.length < 4) return 'Unknown';
  return PAN_HOLDER_TYPES[pan[3]] || 'Registered Entity';
}
