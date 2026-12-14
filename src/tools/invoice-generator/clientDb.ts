import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { ClientProfile } from './types';

interface ClientsDB extends DBSchema {
  clients: {
    key: string;
    value: ClientProfile;
    indexes: { 'by-name': string };
  };
}

const DB_NAME = 'localkit-clients-db';
const DB_VERSION = 1;

let clientsDbPromise: Promise<IDBPDatabase<ClientsDB>> | null = null;

function getClientsDb(): Promise<IDBPDatabase<ClientsDB>> {
  if (!clientsDbPromise) {
    clientsDbPromise = openDB<ClientsDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('clients')) {
          const store = db.createObjectStore('clients', { keyPath: 'id' });
          store.createIndex('by-name', 'name');
        }
      },
    });
  }
  return clientsDbPromise;
}

export async function listClients(): Promise<ClientProfile[]> {
  const db = await getClientsDb();
  const items = await db.getAll('clients');
  return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function saveClient(client: ClientProfile): Promise<void> {
  const db = await getClientsDb();
  await db.put('clients', client);
}

export async function deleteClient(id: string): Promise<void> {
  const db = await getClientsDb();
  await db.delete('clients', id);
}
