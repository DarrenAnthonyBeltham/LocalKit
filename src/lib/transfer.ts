import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

export type TransferTarget = 'image-compressor' | 'pdf-merger' | 'invoice-logo';

export interface TransferAsset {
  id: string;
  target: TransferTarget;
  source: string;
  name: string;
  mimeType: string;
  blob: Blob;
  createdAt: number;
}

interface TransferDB extends DBSchema {
  'localkit-transfer': {
    key: string;
    value: TransferAsset;
    indexes: { 'by-target': TransferTarget };
  };
}

const TRANSFER_DB_NAME = 'localkit-transfer-db';
const TRANSFER_STORE = 'localkit-transfer';
const TRANSFER_TTL_MS = 15 * 60 * 1000;

let transferDbPromise: Promise<IDBPDatabase<TransferDB>> | null = null;

function getTransferDb(): Promise<IDBPDatabase<TransferDB>> {
  if (!transferDbPromise) {
    transferDbPromise = openDB<TransferDB>(TRANSFER_DB_NAME, 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(TRANSFER_STORE)) {
          const store = db.createObjectStore(TRANSFER_STORE, { keyPath: 'id' });
          store.createIndex('by-target', 'target');
        }
      },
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
  source: string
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
  source: string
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

export async function clearAllTransfers(): Promise<void> {
  const db = await getTransferDb();
  await db.clear(TRANSFER_STORE);
}

export async function countPendingTransfers(): Promise<number> {
  const db = await getTransferDb();
  return db.count(TRANSFER_STORE);
}
