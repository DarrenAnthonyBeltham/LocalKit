export const BACKUP_SCHEMA_VERSION = 2;
export const MAX_BACKUP_BYTES = 50 * 1024 * 1024;
export const ENCRYPTED_BACKUP_ITERATIONS = 210000;

export const PORTABLE_DRAFT_KEYS: readonly string[] = [
  'localkit_vcard_qr_draft_v1',
  'localkit_timesheet_timer',
  'localkit_form_autofill_profile',
  'localkit_pay_calculator_v1',
  'localkit_contract_custom_rules',
  'localkit-ocr-lang',
  'localkit_unit_favorites',
  'localkit_manual_fx_v1',
  'localkit_date_holidays_v1',
  'localkit_pomodoro_settings_v1',
];

export const EXCLUDED_BACKUP_KEYS: readonly string[] = [
  'localkit_pro_license',
  'localkit_ad_pass',
  'localkit_theme',
];

export interface BackupRecord {
  id: string;
  category: string;
  name: string;
  updatedAt: string;
  payload: unknown;
}

export interface BackupClientProfile {
  id: string;
  name: string;
  email: string;
  address: string;
  taxId: string;
  notes: string;
  updatedAt: string;
}

export interface LocalKitBackupV2 {
  schemaVersion: 2;
  exportedAt: string;
  app: 'localkit';
  records: BackupRecord[];
  clients: BackupClientProfile[];
  drafts: Record<string, string>;
}

export interface EncryptedBackupEnvelope {
  schemaVersion: 2;
  encrypted: true;
  app: 'localkit';
  algorithm: 'AES-GCM';
  kdf: 'PBKDF2';
  iterations: number;
  salt: string;
  iv: string;
  ciphertext: string;
  exportedAt: string;
}

export type ImportMode = 'merge' | 'replace';

export interface ValidatedBackup {
  schemaVersion: 1 | 2;
  records: BackupRecord[];
  clients: BackupClientProfile[];
  drafts: Record<string, string>;
  skippedInvalid: number;
}

export interface ImportSummary {
  schemaVersion: 1 | 2;
  mode: ImportMode;
  encrypted: boolean;
  recordsImported: number;
  clientsImported: number;
  draftsImported: number;
  skippedInvalid: number;
}

export function isCryptoSubtleAvailable(): boolean {
  return (
    typeof globalThis !== 'undefined' &&
    Boolean(globalThis.crypto && globalThis.crypto.subtle && globalThis.crypto.getRandomValues)
  );
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function deriveAesKey(
  passphrase: string,
  salt: Uint8Array,
  iterations: number
): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await globalThis.crypto.subtle.importKey(
    'raw',
    new Uint8Array(enc.encode(passphrase)),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return globalThis.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: new Uint8Array(salt),
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptBackupJson(
  plainJson: string,
  passphrase: string
): Promise<EncryptedBackupEnvelope> {
  if (!isCryptoSubtleAvailable()) {
    throw new Error('Encrypted backups require Web Crypto (HTTPS or localhost).');
  }
  if (passphrase.length < 6) {
    throw new Error('Passphrase must be at least 6 characters.');
  }

  const salt = new Uint8Array(16);
  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(salt);
  globalThis.crypto.getRandomValues(iv);

  const key = await deriveAesKey(passphrase, salt, ENCRYPTED_BACKUP_ITERATIONS);
  const plaintext = new TextEncoder().encode(plainJson);
  const cipherBuffer = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: new Uint8Array(iv) },
    key,
    new Uint8Array(plaintext)
  );

  return {
    schemaVersion: 2,
    encrypted: true,
    app: 'localkit',
    algorithm: 'AES-GCM',
    kdf: 'PBKDF2',
    iterations: ENCRYPTED_BACKUP_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(cipherBuffer)),
    exportedAt: new Date().toISOString(),
  };
}

export function isEncryptedBackupObject(value: unknown): value is EncryptedBackupEnvelope {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Partial<EncryptedBackupEnvelope>;
  return (
    obj.encrypted === true &&
    obj.algorithm === 'AES-GCM' &&
    obj.kdf === 'PBKDF2' &&
    typeof obj.salt === 'string' &&
    typeof obj.iv === 'string' &&
    typeof obj.ciphertext === 'string' &&
    typeof obj.iterations === 'number'
  );
}

export function isEncryptedBackupText(jsonText: string): boolean {
  try {
    return isEncryptedBackupObject(JSON.parse(jsonText));
  } catch {
    return false;
  }
}

export async function decryptBackupEnvelope(
  envelope: EncryptedBackupEnvelope,
  passphrase: string
): Promise<string> {
  if (!isCryptoSubtleAvailable()) {
    throw new Error('Decrypting backups requires Web Crypto (HTTPS or localhost).');
  }
  if (!passphrase) {
    throw new Error('Enter the backup passphrase to decrypt this file.');
  }
  if (envelope.iterations < 10000 || envelope.iterations > 2000000) {
    throw new Error('Unsupported encryption parameters in backup file.');
  }

  let salt: Uint8Array;
  let iv: Uint8Array;
  let ciphertext: Uint8Array;
  try {
    salt = base64ToBytes(envelope.salt);
    iv = base64ToBytes(envelope.iv);
    ciphertext = base64ToBytes(envelope.ciphertext);
  } catch {
    throw new Error('Encrypted backup file is corrupted.');
  }

  try {
    const key = await deriveAesKey(passphrase, salt, envelope.iterations);
    const plainBuffer = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: new Uint8Array(iv) },
      key,
      new Uint8Array(ciphertext)
    );
    return new TextDecoder().decode(new Uint8Array(plainBuffer));
  } catch {
    throw new Error('Incorrect passphrase or corrupted encrypted backup.');
  }
}

export function parseAndValidateBackup(
  jsonText: string,
  validCategories: ReadonlySet<string>
): ValidatedBackup {
  const byteSize = new TextEncoder().encode(jsonText).byteLength;
  if (byteSize > MAX_BACKUP_BYTES) {
    throw new Error('Backup file exceeds the 50 MB safety limit.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Invalid JSON backup file.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid backup structure.');
  }

  const obj = parsed as {
    schemaVersion?: unknown;
    records?: unknown;
    clients?: unknown;
    drafts?: unknown;
  };

  if (!Array.isArray(obj.records)) {
    throw new Error('Backup is missing a valid records array.');
  }

  const schemaVersion: 1 | 2 = obj.schemaVersion === 2 ? 2 : 1;
  const records: BackupRecord[] = [];
  const clients: BackupClientProfile[] = [];
  const drafts: Record<string, string> = {};
  let skippedInvalid = 0;

  for (const item of obj.records) {
    if (!item || typeof item !== 'object') {
      skippedInvalid += 1;
      continue;
    }
    const r = item as Partial<BackupRecord>;
    if (
      typeof r.id !== 'string' ||
      !r.id.trim() ||
      typeof r.category !== 'string' ||
      !validCategories.has(r.category) ||
      typeof r.name !== 'string' ||
      !r.name.trim()
    ) {
      skippedInvalid += 1;
      continue;
    }
    records.push({
      id: r.id,
      category: r.category,
      name: r.name,
      updatedAt: typeof r.updatedAt === 'string' && r.updatedAt ? r.updatedAt : new Date().toISOString(),
      payload: r.payload,
    });
  }

  if (obj.clients !== undefined) {
    if (!Array.isArray(obj.clients)) {
      throw new Error('Backup clients field is invalid.');
    }
    for (const item of obj.clients) {
      if (!item || typeof item !== 'object') {
        skippedInvalid += 1;
        continue;
      }
      const c = item as Partial<BackupClientProfile>;
      if (typeof c.id !== 'string' || !c.id.trim() || typeof c.name !== 'string' || !c.name.trim()) {
        skippedInvalid += 1;
        continue;
      }
      clients.push({
        id: c.id,
        name: c.name,
        email: typeof c.email === 'string' ? c.email : '',
        address: typeof c.address === 'string' ? c.address : '',
        taxId: typeof c.taxId === 'string' ? c.taxId : '',
        notes: typeof c.notes === 'string' ? c.notes : '',
        updatedAt: typeof c.updatedAt === 'string' && c.updatedAt ? c.updatedAt : new Date().toISOString(),
      });
    }
  }

  if (obj.drafts !== undefined) {
    if (!obj.drafts || typeof obj.drafts !== 'object' || Array.isArray(obj.drafts)) {
      throw new Error('Backup drafts field is invalid.');
    }
    const allowedKeys = new Set(PORTABLE_DRAFT_KEYS);
    for (const [key, value] of Object.entries(obj.drafts as Record<string, unknown>)) {
      if (!allowedKeys.has(key) || typeof value !== 'string') {
        skippedInvalid += 1;
        continue;
      }
      drafts[key] = value;
    }
  }

  return {
    schemaVersion,
    records,
    clients,
    drafts,
    skippedInvalid,
  };
}
