import { settingsFromBackup, type BackupFile } from '../domain/backup.ts';
import { createSeedFoods, defaultSettings } from '../domain/seed.ts';
import {
  META_ID,
  SETTINGS_ID,
  type Food,
  type LoadedData,
  type LogEntry,
  type Meta,
  type Settings,
} from '../domain/types.ts';

const DB_NAME = 'protein-log';
/**
 * Schema v1 is the protein log. A later workout log can add stores here
 * (for example workouts and sets) without changing the request helpers.
 */
const DB_VERSION = 1;

export interface ProteinDb {
  load(): Promise<LoadedData>;
  saveSettings(settings: Settings): Promise<void>;
  putFood(food: Food): Promise<void>;
  putFoods(foods: Food[]): Promise<void>;
  deleteFood(id: string): Promise<void>;
  putEntry(entry: LogEntry): Promise<void>;
  deleteEntry(id: string): Promise<void>;
  replaceAll(backup: BackupFile): Promise<void>;
  markExported(at: string): Promise<void>;
  close(): void;
}

export function createDatabase(): ProteinDb {
  let connection: Promise<IDBDatabase> | null = null;

  function open(): Promise<IDBDatabase> {
    if (!connection) {
      connection = new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = (event) => {
          const db = request.result;
          const versionEvent = event as IDBVersionChangeEvent;
          upgrade(db, versionEvent.oldVersion);
        };
        request.onsuccess = () => {
          const db = request.result;
          db.onversionchange = () => {
            db.close();
            connection = null;
          };
          resolve(db);
        };
        request.onerror = () => {
          connection = null;
          reject(request.error ?? new Error('Could not open the local database.'));
        };
      });
    }
    return connection;
  }

  async function load(): Promise<LoadedData> {
    const db = await open();
    await seedIfEmpty(db);
    const [foods, entries, settings, meta] = await Promise.all([
      getAll<Food>(db, 'foods'),
      getAll<LogEntry>(db, 'entries'),
      getOne<Settings>(db, 'settings', SETTINGS_ID),
      getOne<Meta>(db, 'meta', META_ID),
    ]);
    if (!settings || !meta) throw new Error('The local database did not finish setting up.');
    return { foods, entries, settings, meta };
  }

  return {
    load,
    async saveSettings(settings) {
      await putOne('settings', { ...settings, id: SETTINGS_ID });
    },
    async putFood(food) {
      await putOne('foods', food);
    },
    async putFoods(foods) {
      await mutate(['foods'], (tx) => {
        const store = tx.objectStore('foods');
        for (const food of foods) store.put(food);
      });
    },
    async deleteFood(id) {
      await mutate(['foods'], (tx) => {
        tx.objectStore('foods').delete(id);
      });
    },
    async putEntry(entry) {
      await putOne('entries', entry);
    },
    async deleteEntry(id) {
      await mutate(['entries'], (tx) => {
        tx.objectStore('entries').delete(id);
      });
    },
    async replaceAll(backup) {
      const settings = settingsFromBackup(backup);
      await mutate(['foods', 'entries', 'settings'], (tx) => {
        const foods = tx.objectStore('foods');
        const entries = tx.objectStore('entries');
        const settingsStore = tx.objectStore('settings');
        foods.clear();
        entries.clear();
        settingsStore.clear();
        for (const food of backup.foods) foods.put(food);
        for (const entry of backup.entries) entries.put(entry);
        settingsStore.put(settings);
      });
    },
    async markExported(at) {
      const db = await open();
      const meta = await getOne<Meta>(db, 'meta', META_ID);
      if (!meta) throw new Error('The local database did not finish setting up.');
      await putOne('meta', { ...meta, last_export_at: at });
    },
    close() {
      void connection?.then((db) => db.close());
      connection = null;
    },
  };

  function putOne(store: string, value: unknown): Promise<void> {
    return mutate([store], (tx) => {
      tx.objectStore(store).put(value);
    });
  }

  async function mutate(stores: string[], write: (tx: IDBTransaction) => void): Promise<void> {
    const db = await open();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(stores, 'readwrite');
      write(tx);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('Could not save.'));
      tx.onabort = () => reject(tx.error ?? new Error('Save was aborted.'));
    });
  }
}

function upgrade(db: IDBDatabase, oldVersion: number): void {
  if (oldVersion < 1) {
    const foods = db.createObjectStore('foods', { keyPath: 'id' });
    foods.createIndex('sort_order', 'sort_order');
    const entries = db.createObjectStore('entries', { keyPath: 'id' });
    entries.createIndex('date_key', 'date_key');
    db.createObjectStore('settings', { keyPath: 'id' });
    db.createObjectStore('meta', { keyPath: 'id' });
  }
}

/**
 * Seed inside the success handler so every put stays on the same transaction.
 * Awaiting between IndexedDB requests lets the transaction commit early.
 */
function seedIfEmpty(db: IDBDatabase): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['foods', 'settings', 'meta'], 'readwrite');
    const settingsStore = tx.objectStore('settings');
    const request = settingsStore.get(SETTINGS_ID);
    request.onsuccess = () => {
      if (request.result) return;
      const now = new Date().toISOString();
      settingsStore.put(defaultSettings());
      tx.objectStore('meta').put({
        id: META_ID,
        installed_at: now,
        last_export_at: null,
      } satisfies Meta);
      const foods = tx.objectStore('foods');
      for (const food of createSeedFoods()) foods.put(food);
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Could not set up the log.'));
    tx.onabort = () => reject(tx.error ?? new Error('Could not set up the log.'));
  });
}

function getAll<T>(db: IDBDatabase, store: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const request = tx.objectStore(store).getAll();
    request.onsuccess = () => resolve(request.result as T[]);
    request.onerror = () => reject(request.error ?? new Error('Could not read the log.'));
  });
}

function getOne<T>(db: IDBDatabase, store: string, key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const request = tx.objectStore(store).get(key);
    request.onsuccess = () => resolve(request.result as T | undefined);
    request.onerror = () => reject(request.error ?? new Error('Could not read the log.'));
  });
}
