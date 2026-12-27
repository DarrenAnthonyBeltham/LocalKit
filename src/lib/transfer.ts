import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

export type TransferHandoffKind =
  | 'image-to-logo'
  | 'resume-to-cover-letter'
  | 'timesheet-to-invoice'
  | 'receipt-to-expense'
  | 'notes-to-flashcards'
  | 'expense-to-budget'
  | 'offer-to-contract'
  | 'universal-drop';

export type TransferTarget =
  | 'image-compressor'
  | 'pdf-merger'
  | 'invoice-logo'
  | 'cover-letter'
  | 'invoice-generator'
  | 'expense-pack'
  | 'flashcards'
  | 'budget-tracker'
  | 'contract-checklist';

export interface TransferHandoffPayloadMap {
  'image-to-logo': {
    name: string;
    mimeType: string;
  };
  'resume-to-cover-letter': {
    fullName: string;
    email?: string;
    phone?: string;
    summary?: string;
    skills?: string[];
    targetRole?: string;
  };
  'timesheet-to-invoice': {
    clientName?: string;
    currency?: string;
    items: Array<{ description: string; qty: number; rate: number }>;
    notes?: string;
  };
  'receipt-to-expense': {
    items: Array<{
      merchant: string;
      date: string;
      amount: number;
      currency: string;
      category: string;
      notes: string;
      fileName: string;
      imageDataUrl: string;
      imageWidth: number;
      imageHeight: number;
    }>;
  };
  'notes-to-flashcards': {
    deckTitle: string;
    cards: Array<{ front: string; back: string; tags?: string[] }>;
  };
  'expense-to-budget': {
    currency: string;
    items: Array<{ date: string; category: string; amount: number; note: string }>;
  };
  'offer-to-contract': {
    company: string;
    roleTitle: string;
    salaryRange: string;
    notes: string;
  };
  'universal-drop': {
    fileCount: number;
  };
}

export interface TransferAsset {
  id: string;
  target: TransferTarget;
  handoff?: TransferHandoffKind;
  source: string;
  name: string;
  mimeType: string;
  blob: Blob;
  payload?: unknown;
  createdAt: number;
}

interface TransferDB extends DBSchema {
  'localkit-transfer': {
    key: string;
    value: TransferAsset;
    indexes: {
      'by-target': TransferTarget;
      'by-handoff': TransferHandoffKind;
    };
  };
}

const TRANSFER_DB_NAME = 'localkit-transfer-db';
const TRANSFER_DB_VERSION = 2;
const TRANSFER_STORE = 'localkit-transfer';
const TRANSFER_TTL_MS = 15 * 60 * 1000;

let transferDbPromise: Promise<IDBPDatabase<TransferDB>> | null = null;

function getTransferDb(): Promise<IDBPDatabase<TransferDB>> {
  if (!transferDbPromise) {
    transferDbPromise = openDB<TransferDB>(TRANSFER_DB_NAME, TRANSFER_DB_VERSION, {
      upgrade(db, _oldVersion, _newVersion, transaction) {
        const store = db.objectStoreNames.contains(TRANSFER_STORE)
          ? transaction.objectStore(TRANSFER_STORE)
          : db.createObjectStore(TRANSFER_STORE, { keyPath: 'id' });

        if (!store.indexNames.contains('by-target')) {
          store.createIndex('by-target', 'target');
        }
        if (!store.indexNames.contains('by-handoff')) {
          store.createIndex('by-handoff', 'handoff');
        }
      },
      blocking(_currentVersion, _blockedVersion, event) {
        const target = event.target as IDBDatabase | null;
        target?.close();
        transferDbPromise = null;
      },
      terminated() {
        transferDbPromise = null;
      },
    }).catch((error) => {
      transferDbPromise = null;
      throw error;
    });
  }
  return transferDbPromise;
}

async function pruneExpiredTransfers(db: IDBPDatabase<TransferDB>): Promise<void> {
  const cutoff = Date.now() - TRANSFER_TTL_MS;
  const tx = db.transaction(TRANSFER_STORE, 'readwrite');
  const all = await tx.store.getAll();
  for (const item of all) {
    if (item.createdAt < cutoff) {
      await tx.store.delete(item.id);
    }
  }
  await tx.done;
}

export async function stageTransferFiles(
  target: TransferTarget,
  files: File[],
  source: string,
  handoff?: TransferHandoffKind
): Promise<string[]> {
  if (files.length === 0) return [];
  const db = await getTransferDb();
  await pruneExpiredTransfers(db);

  const prepared: TransferAsset[] = [];
  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    const buffer = new Uint8Array(await file.arrayBuffer());
    const mimeType = file.type || 'application/octet-stream';
    const blob = new Blob([buffer], { type: mimeType });
    prepared.push({
      id: crypto.randomUUID(),
      target,
      handoff,
      source,
      name: file.name || `asset-${i + 1}`,
      mimeType,
      blob,
      createdAt: Date.now() + i,
    });
  }

  const tx = db.transaction(TRANSFER_STORE, 'readwrite');
  for (const item of prepared) {
    await tx.store.put(item);
  }
  await tx.done;

  return prepared.map((item) => item.id);
}

export async function stageTransferBlob(
  target: TransferTarget,
  blob: Blob,
  name: string,
  source: string,
  handoff?: TransferHandoffKind
): Promise<string> {
  const db = await getTransferDb();
  await pruneExpiredTransfers(db);

  const buffer = new Uint8Array(await blob.arrayBuffer());
  const mimeType = blob.type || 'application/octet-stream';
  const normalizedBlob = new Blob([buffer], { type: mimeType });
  const id = crypto.randomUUID();

  await db.put(TRANSFER_STORE, {
    id,
    target,
    handoff,
    source,
    name: name || 'asset',
    mimeType,
    blob: normalizedBlob,
    createdAt: Date.now(),
  });

  return id;
}

export async function consumeTransferFiles(target: TransferTarget): Promise<File[]> {
  const db = await getTransferDb();
  const cutoff = Date.now() - TRANSFER_TTL_MS;
  const tx = db.transaction(TRANSFER_STORE, 'readwrite');
  const index = tx.store.index('by-target');
  const matching = await index.getAll(target);

  for (const item of matching) {
    await tx.store.delete(item.id);
  }
  await tx.done;

  return matching
    .filter((item) => item.createdAt >= cutoff)
    .sort((a, b) => a.createdAt - b.createdAt)
    .map(
      (item) =>
        new File([item.blob], item.name, {
          type: item.mimeType || item.blob.type || 'application/octet-stream',
          lastModified: item.createdAt,
        })
    );
}

export async function stageHandoffFiles(
  handoff: TransferHandoffKind,
  target: TransferTarget,
  files: File[],
  source: string
): Promise<string[]> {
  return stageTransferFiles(target, files, source, handoff);
}

export async function consumeHandoffFiles(handoff: TransferHandoffKind): Promise<File[]> {
  const db = await getTransferDb();
  const cutoff = Date.now() - TRANSFER_TTL_MS;
  const tx = db.transaction(TRANSFER_STORE, 'readwrite');
  const index = tx.store.index('by-handoff');
  const matching = await index.getAll(handoff);

  for (const item of matching) {
    await tx.store.delete(item.id);
  }
  await tx.done;

  return matching
    .filter((item) => item.createdAt >= cutoff)
    .sort((a, b) => a.createdAt - b.createdAt)
    .map(
      (item) =>
        new File([item.blob], item.name, {
          type: item.mimeType || item.blob.type || 'application/octet-stream',
          lastModified: item.createdAt,
        })
    );
}

export async function stageHandoffPayload<K extends TransferHandoffKind>(
  handoff: K,
  target: TransferTarget,
  payload: TransferHandoffPayloadMap[K],
  source: string
): Promise<string> {
  const db = await getTransferDb();
  await pruneExpiredTransfers(db);

  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  const blob = new Blob([new Uint8Array(bytes)], { type: 'application/json' });
  const id = crypto.randomUUID();

  await db.put(TRANSFER_STORE, {
    id,
    target,
    handoff,
    source,
    name: `${handoff}.json`,
    mimeType: 'application/json',
    blob,
    payload,
    createdAt: Date.now(),
  });

  return id;
}

export async function consumeHandoffPayloads<K extends TransferHandoffKind>(
  handoff: K
): Promise<Array<{ id: string; source: string; payload: TransferHandoffPayloadMap[K]; createdAt: number }>> {
  const db = await getTransferDb();
  const cutoff = Date.now() - TRANSFER_TTL_MS;
  const tx = db.transaction(TRANSFER_STORE, 'readwrite');
  const index = tx.store.index('by-handoff');
  const matching = await index.getAll(handoff);

  for (const item of matching) {
    await tx.store.delete(item.id);
  }
  await tx.done;

  return matching
    .filter((item) => item.createdAt >= cutoff && item.payload !== undefined)
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((item) => ({
      id: item.id,
      source: item.source,
      payload: item.payload as TransferHandoffPayloadMap[K],
      createdAt: item.createdAt,
    }));
}

export async function clearAllTransfers(): Promise<void> {
  const db = await getTransferDb();
  await db.clear(TRANSFER_STORE);
}

export async function countPendingTransfers(): Promise<number> {
  const db = await getTransferDb();
  return db.count(TRANSFER_STORE);
}
