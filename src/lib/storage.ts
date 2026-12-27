import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import {
  BACKUP_SCHEMA_VERSION,
  PORTABLE_DRAFT_KEYS,
  decryptBackupEnvelope,
  encryptBackupJson,
  isEncryptedBackupObject,
  parseAndValidateBackup,
  type BackupClientProfile,
  type ImportMode,
  type ImportSummary,
  type LocalKitBackupV2,
} from './backup';
import { clearAllTransfers } from './transfer';

export type RecordCategory =
  | 'invoices'
  | 'resumes'
  | 'animations'
  | 'timesheets'
  | 'expenses'
  | 'cover-letters'
  | 'jobs'
  | 'flashcards'
  | 'citations'
  | 'grades'
  | 'assignments'
  | 'bills'
  | 'ledgers'
  | 'budgets'
  | 'households'
  | 'loans'
  | 'qr-presets'
  | 'text-snippets'
  | 'timetables'
  | 'habits'
  | 'focus-sessions'
  | 'reminders'
  | 'receipts';

export const VALID_RECORD_CATEGORIES: ReadonlySet<string> = new Set<RecordCategory>([
  'invoices',
  'resumes',
  'animations',
  'timesheets',
  'expenses',
  'cover-letters',
  'jobs',
  'flashcards',
  'citations',
  'grades',
  'assignments',
  'bills',
  'ledgers',
  'budgets',
  'households',
  'loans',
  'qr-presets',
  'text-snippets',
  'timetables',
  'habits',
  'focus-sessions',
  'reminders',
  'receipts',
]);

export interface SavedRecord {
  id: string;
  category: RecordCategory;
  name: string;
  updatedAt: string;
  payload: unknown;
}

export interface StorageStats {
  recordCount: number;
  clientCount: number;
  draftCount: number;
  usageBytes: number | null;
  quotaBytes: number | null;
}

interface LocalKitDB extends DBSchema {
  records: {
    key: string;
    value: SavedRecord;
    indexes: { 'by-category': RecordCategory };
  };
}

interface ClientsDB extends DBSchema {
  clients: {
    key: string;
    value: BackupClientProfile;
    indexes: { 'by-name': string };
  };
}

let dbPromise: Promise<IDBPDatabase<LocalKitDB>> | null = null;
let clientsDbPromise: Promise<IDBPDatabase<ClientsDB>> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<LocalKitDB>('localkit-db', 1, {
      upgrade(db) {
        const store = db.createObjectStore('records', { keyPath: 'id' });
        store.createIndex('by-category', 'category');
      },
      blocking(_currentVersion, _blockedVersion, event) {
        const target = event.target as IDBDatabase | null;
        target?.close();
        dbPromise = null;
      },
      terminated() {
        dbPromise = null;
      },
    }).catch((error) => {
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

function getClientsDb() {
  if (!clientsDbPromise) {
    clientsDbPromise = openDB<ClientsDB>('localkit-clients-db', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('clients')) {
          const store = db.createObjectStore('clients', { keyPath: 'id' });
          store.createIndex('by-name', 'name');
        }
      },
      blocking(_currentVersion, _blockedVersion, event) {
        const target = event.target as IDBDatabase | null;
        target?.close();
        clientsDbPromise = null;
      },
      terminated() {
        clientsDbPromise = null;
      },
    }).catch((error) => {
      clientsDbPromise = null;
      throw error;
    });
  }
  return clientsDbPromise;
}

function readPortableDrafts(): Record<string, string> {
  const drafts: Record<string, string> = {};
  if (typeof window === 'undefined') return drafts;
  try {
    for (const key of PORTABLE_DRAFT_KEYS) {
      const value = window.localStorage.getItem(key);
      if (typeof value === 'string') {
        drafts[key] = value;
      }
    }
  } catch {}
  return drafts;
}

export async function saveRecord(record: SavedRecord): Promise<void> {
  const db = await getDb();
  await db.put('records', record);
}

export async function listRecords(category: RecordCategory): Promise<SavedRecord[]> {
  const db = await getDb();
  const items = await db.getAllFromIndex('records', 'by-category', category);
  return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function deleteRecord(id: string): Promise<void> {
  const db = await getDb();
  await db.delete('records', id);
}

export async function exportAllData(): Promise<string> {
  const db = await getDb();
  const records = await db.getAll('records');

  let clients: BackupClientProfile[] = [];
  try {
    const cdb = await getClientsDb();
    clients = await cdb.getAll('clients');
  } catch {
    clients = [];
  }

  const drafts = readPortableDrafts();
  const backup: LocalKitBackupV2 = {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    app: 'localkit',
    records,
    clients,
    drafts,
  };

  return JSON.stringify(backup, null, 2);
}

export async function exportVaultBackup(options?: { passphrase?: string }): Promise<{
  json: string;
  encrypted: boolean;
}> {
  const plainJson = await exportAllData();
  const passphrase = options?.passphrase?.trim() ?? '';
  if (passphrase.length > 0) {
    const envelope = await encryptBackupJson(plainJson, passphrase);
    return {
      json: JSON.stringify(envelope, null, 2),
      encrypted: true,
    };
  }
  return { json: plainJson, encrypted: false };
}

export async function importVaultBackup(
  jsonText: string,
  options?: { mode?: ImportMode; passphrase?: string }
): Promise<ImportSummary> {
  const mode: ImportMode = options?.mode === 'replace' ? 'replace' : 'merge';
  let plainText = jsonText;
  let encrypted = false;

  let probe: unknown;
  try {
    probe = JSON.parse(jsonText);
  } catch {
    throw new Error('Invalid JSON backup file.');
  }

  if (isEncryptedBackupObject(probe)) {
    encrypted = true;
    plainText = await decryptBackupEnvelope(probe, options?.passphrase ?? '');
  }

  const validated = parseAndValidateBackup(plainText, VALID_RECORD_CATEGORIES);

  const db = await getDb();
  const recordsTx = db.transaction('records', 'readwrite');
  if (mode === 'replace') {
    await recordsTx.store.clear();
  }
  for (const item of validated.records) {
    await recordsTx.store.put({
      id: item.id,
      category: item.category as RecordCategory,
      name: item.name,
      updatedAt: item.updatedAt,
      payload: item.payload,
    });
  }
  await recordsTx.done;

  let clientsImported = 0;
  if (mode === 'replace' || validated.clients.length > 0) {
    const cdb = await getClientsDb();
    const clientsTx = cdb.transaction('clients', 'readwrite');
    if (mode === 'replace') {
      await clientsTx.store.clear();
    }
    for (const client of validated.clients) {
      await clientsTx.store.put(client);
      clientsImported += 1;
    }
    await clientsTx.done;
  }

  let draftsImported = 0;
  if (typeof window !== 'undefined') {
    try {
      if (mode === 'replace') {
        for (const key of PORTABLE_DRAFT_KEYS) {
          window.localStorage.removeItem(key);
        }
      }
      for (const [key, value] of Object.entries(validated.drafts)) {
        window.localStorage.setItem(key, value);
        draftsImported += 1;
      }
      if ('localkit-ocr-lang' in validated.drafts) {
        window.dispatchEvent(
          new CustomEvent('ocr-language-changed', {
            detail: validated.drafts['localkit-ocr-lang'],
          })
        );
      }
    } catch {}
  }

  return {
    schemaVersion: validated.schemaVersion,
    mode,
    encrypted,
    recordsImported: validated.records.length,
    clientsImported,
    draftsImported,
    skippedInvalid: validated.skippedInvalid,
  };
}

export async function importAllData(jsonText: string): Promise<number> {
  const summary = await importVaultBackup(jsonText, { mode: 'merge' });
  return summary.recordsImported;
}

export async function getStorageStats(): Promise<StorageStats> {
  const db = await getDb();
  const recordCount = await db.count('records');

  let clientCount = 0;
  try {
    const cdb = await getClientsDb();
    clientCount = await cdb.count('clients');
  } catch {
    clientCount = 0;
  }

  const draftCount = Object.keys(readPortableDrafts()).length;
  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;

  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.storage &&
      typeof navigator.storage.estimate === 'function'
    ) {
      const estimate = await navigator.storage.estimate();
      if (typeof estimate.usage === 'number') {
        usageBytes = estimate.usage;
      }
      if (typeof estimate.quota === 'number') {
        quotaBytes = estimate.quota;
      }
    }
  } catch {
    usageBytes = null;
    quotaBytes = null;
  }

  return { recordCount, clientCount, draftCount, usageBytes, quotaBytes };
}

export async function wipeAllLocalData(): Promise<void> {
  const db = await getDb();
  await db.clear('records');
  await clearAllTransfers();

  try {
    const cdb = await getClientsDb();
    await cdb.clear('clients');
  } catch {}

  if (typeof window !== 'undefined') {
    let licenseCleared = false;
    try {
      const keysToDelete: string[] = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (
          key &&
          ((key.startsWith('localkit_') && key !== 'localkit_theme') ||
            key === 'localkit-ocr-lang')
        ) {
          keysToDelete.push(key);
        }
      }
      for (const key of keysToDelete) {
        if (key === 'localkit_pro_license' || key === 'localkit_ad_pass') {
          licenseCleared = true;
        }
        localStorage.removeItem(key);
      }
    } catch {}

    window.dispatchEvent(new CustomEvent('ocr-language-changed', { detail: 'eng' }));

    if (licenseCleared) {
      window.dispatchEvent(
        new CustomEvent('pro-status-changed', {
          detail: {
            isPro: false,
            source: 'none',
            key: '',
            email: '',
            verifiedAt: '',
            expiresAt: '',
            passesUsedToday: 0,
            dailyLimit: 3,
          },
        })
      );
    }
  }
}
