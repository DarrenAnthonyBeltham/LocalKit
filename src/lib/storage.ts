import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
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
  | 'bills';

export interface SavedRecord {
  id: string;
  category: RecordCategory;
  name: string;
  updatedAt: string;
  payload: unknown;
}

export interface StorageStats {
  recordCount: number;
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

let dbPromise: Promise<IDBPDatabase<LocalKitDB>> | null = null;

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB<LocalKitDB>('localkit-db', 1, {
      upgrade(db) {
        const store = db.createObjectStore('records', { keyPath: 'id' });
        store.createIndex('by-category', 'category');
      },
    });
  }
  return dbPromise;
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
  return JSON.stringify({ exportedAt: new Date().toISOString(), records }, null, 2);
}

export async function importAllData(jsonText: string): Promise<number> {
  const parsed = JSON.parse(jsonText) as { records?: SavedRecord[] };
  if (!Array.isArray(parsed.records)) {
    throw new Error('Invalid backup format.');
  }
  const db = await getDb();
  const tx = db.transaction('records', 'readwrite');
  for (const item of parsed.records) {
    if (item.id && item.category && item.name) {
      await tx.store.put(item);
    }
  }
  await tx.done;
  return parsed.records.length;
}

export async function getStorageStats(): Promise<StorageStats> {
  const db = await getDb();
  const recordCount = await db.count('records');
  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;

  try {
    if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.estimate === 'function') {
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

  return { recordCount, usageBytes, quotaBytes };
}

export async function wipeAllLocalData(): Promise<void> {
  const db = await getDb();
  await db.clear('records');
  await clearAllTransfers();

  try {
    await new Promise<void>((resolve) => {
      const req = indexedDB.deleteDatabase('localkit-clients-db');
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
      req.onblocked = () => resolve();
    });
  } catch {}

  if (typeof window !== 'undefined') {
    let licenseCleared = false;
    try {
      const keysToDelete: string[] = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (key && key.startsWith('localkit_') && key !== 'localkit_theme') {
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
