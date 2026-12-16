import type { Dataset, GraphData } from '../types';

/**
 * IndexedDB persistence. Datasets (small metadata) and graph payloads (large
 * typed arrays) live in separate object stores so listing datasets is cheap.
 */
const DB_NAME = 'iceberg';
const DB_VERSION = 1;
const DATASETS = 'datasets';
const GRAPH_DATA = 'graphData';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  return (dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DATASETS)) db.createObjectStore(DATASETS, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(GRAPH_DATA)) db.createObjectStore(GRAPH_DATA);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
}

function run<T>(store: string, mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  return openDB().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const req = op(tx.objectStore(store));
        tx.oncomplete = () => resolve(req ? req.result : (undefined as T));
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error ?? new Error('Transaction aborted'));
      }),
  );
}

export const db = {
  loadDatasets: () => run<Dataset[]>(DATASETS, 'readonly', (s) => s.getAll()),
  saveDataset: (ds: Dataset) => run(DATASETS, 'readwrite', (s) => void s.put(ds)),
  deleteDataset: (id: string) => run(DATASETS, 'readwrite', (s) => void s.delete(id)),
  loadGraphData: (id: string) => run<GraphData | undefined>(GRAPH_DATA, 'readonly', (s) => s.get(id)),
  saveGraphData: (id: string, data: GraphData) => run(GRAPH_DATA, 'readwrite', (s) => void s.put(data, id)),
  deleteGraphData: (id: string) => run(GRAPH_DATA, 'readwrite', (s) => void s.delete(id)),
};
