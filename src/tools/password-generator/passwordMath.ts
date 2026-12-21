export interface PasswordOptions {
  length: number;
  uppercase: boolean;
  lowercase: boolean;
  digits: boolean;
  symbols: boolean;
  excludeAmbiguous: boolean;
}

export interface GeneratedPasswordResult {
  value: string;
  entropyBits: number;
  poolSize: number;
}

export interface StrengthEstimate {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Very Weak' | 'Weak' | 'Fair' | 'Strong' | 'Very Strong';
  hints: string[];
}

const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const DIGITS = '0123456789';
const SYMBOLS = '!@#$%^&*()-_=+[]{};:,.?/';
const AMBIGUOUS = new Set(['I', 'l', '1', 'O', '0', '|']);

function filterAmbiguous(chars: string, exclude: boolean): string {
  if (!exclude) return chars;
  return chars
    .split('')
    .filter((ch) => !AMBIGUOUS.has(ch))
    .join('');
}

function getCryptoRandomUint32(): number {
  if (typeof globalThis.crypto === 'undefined' || typeof globalThis.crypto.getRandomValues !== 'function') {
    throw new Error('Secure Web Crypto API (crypto.getRandomValues) is unavailable in this environment.');
  }
  const buf = new Uint32Array(1);
  globalThis.crypto.getRandomValues(buf);
  return buf[0];
}

export function secureRandomIndex(maxExclusive: number): number {
  if (maxExclusive <= 0 || !Number.isInteger(maxExclusive)) {
    throw new Error('Invalid random upper bound.');
  }
  if (maxExclusive === 1) return 0;
  const maxRange = 0x100000000;
  const limit = maxRange - (maxRange % maxExclusive);
  let sample = getCryptoRandomUint32();
  while (sample >= limit) {
    sample = getCryptoRandomUint32();
  }
  return sample % maxExclusive;
}

function secureShuffle(items: string[]): string[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = secureRandomIndex(i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function generatePassword(options: PasswordOptions): GeneratedPasswordResult {
  const length = Math.max(4, Math.min(128, Math.trunc(options.length)));
  const activePools: string[] = [];
  if (options.uppercase) activePools.push(filterAmbiguous(UPPER, options.excludeAmbiguous));
  if (options.lowercase) activePools.push(filterAmbiguous(LOWER, options.excludeAmbiguous));
  if (options.digits) activePools.push(filterAmbiguous(DIGITS, options.excludeAmbiguous));
  if (options.symbols) activePools.push(filterAmbiguous(SYMBOLS, options.excludeAmbiguous));

  const nonEmptyPools = activePools.filter((p) => p.length > 0);
  if (nonEmptyPools.length === 0) {
    throw new Error('Select at least one character class.');
  }

  const combined = nonEmptyPools.join('');
  const chars: string[] = [];

  for (const pool of nonEmptyPools) {
    if (chars.length < length) {
      chars.push(pool[secureRandomIndex(pool.length)]);
    }
  }
  while (chars.length < length) {
    chars.push(combined[secureRandomIndex(combined.length)]);
  }

  const shuffled = secureShuffle(chars).join('');
  const entropyBits = length * Math.log2(combined.length);
  return {
    value: shuffled,
    entropyBits,
    poolSize: combined.length,
  };
}

export function generateCodePassphrase(
  groups: number,
  groupLength: number,
  separator: string
): GeneratedPasswordResult {
  const safeGroups = Math.max(2, Math.min(10, Math.trunc(groups)));
  const safeLen = Math.max(3, Math.min(8, Math.trunc(groupLength)));
  const alphabet = filterAmbiguous(`${LOWER}${DIGITS}`, true);
  const parts: string[] = [];
  for (let g = 0; g < safeGroups; g += 1) {
    let chunk = '';
    for (let c = 0; c < safeLen; c += 1) {
      chunk += alphabet[secureRandomIndex(alphabet.length)];
    }
    parts.push(chunk);
  }
  const value = parts.join(separator);
  const totalChars = safeGroups * safeLen;
  const entropyBits = totalChars * Math.log2(alphabet.length);
  return {
    value,
    entropyBits,
    poolSize: alphabet.length,
  };
}

const SEQUENCE_SAMPLES = ['0123', '1234', '2345', '3456', '4567', '5678', '6789', 'abcd', 'bcde', 'qwer', 'asdf', 'zxcv', 'password', 'admin', 'letmein', 'welcome'];

export function estimatePasswordStrength(password: string): StrengthEstimate {
  if (!password) {
    return { score: 0, label: 'Very Weak', hints: ['Enter or generate a password to evaluate.'] };
  }
  const hints: string[] = [];
  let classes = 0;
  let pool = 0;
  if (/[a-z]/.test(password)) { classes += 1; pool += 26; }
  if (/[A-Z]/.test(password)) { classes += 1; pool += 26; }
  if (/[0-9]/.test(password)) { classes += 1; pool += 10; }
  if (/[^a-zA-Z0-9]/.test(password)) { classes += 1; pool += 32; }

  const rawEntropy = pool > 0 ? password.length * Math.log2(pool) : 0;
  const lower = password.toLowerCase();
  const hasRepeat = /(.)\1{2,}/.test(password);
  const hasSequence = SEQUENCE_SAMPLES.some((seq) => lower.includes(seq));

  let effectiveBits = rawEntropy;
  if (hasRepeat) {
    effectiveBits -= 14;
    hints.push('Avoid 3+ repeated characters in a row.');
  }
  if (hasSequence) {
    effectiveBits -= 20;
    hints.push('Avoid predictable keyboard or alphabetical sequences.');
  }
  if (password.length < 12) {
    hints.push('Use at least 12 characters (16+ recommended for important accounts).');
  }
  if (classes < 3) {
    hints.push('Mix uppercase, lowercase, numbers, or symbols.');
  }

  let score: 0 | 1 | 2 | 3 | 4 = 0;
  if (effectiveBits >= 90) score = 4;
  else if (effectiveBits >= 68) score = 3;
  else if (effectiveBits >= 48) score = 2;
  else if (effectiveBits >= 28) score = 1;

  const labels: readonly StrengthEstimate['label'][] = [
    'Very Weak',
    'Weak',
    'Fair',
    'Strong',
    'Very Strong',
  ];

  return {
    score,
    label: labels[score],
    hints,
  };
}
