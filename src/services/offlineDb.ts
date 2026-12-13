import type { OfflineTrackRecord, Track } from '../types/music';
import { userOfflineDbName } from '../utils/musicLogic';

const DB_VERSION = 1;
const STORE_NAME = 'tracks';

function openUserDb(userId: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const dbName = userOfflineDbName(userId);
    const request = indexedDB.open(dbName, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function saveOfflineTrack(
  userId: string,
  track: Track,
  blob: Blob,
  mimeType: string,
): Promise<OfflineTrackRecord> {
  const db = await openUserDb(userId);
  const record: OfflineTrackRecord = {
    id: track.id,
    track,
    blob,
    mimeType: mimeType || blob.type || 'audio/mp4',
    sizeBytes: blob.size,
    downloadedAt: Date.now(),
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => {
      db.close();
      resolve(record);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to cache track offline'));
    };
  });
}

export async function getAllOfflineTracks(userId: string): Promise<OfflineTrackRecord[]> {
  try {
    const db = await openUserDb(userId);
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        db.close();
        const records = (req.result as OfflineTrackRecord[] | undefined) ?? [];
        resolve(records.sort((a, b) => b.downloadedAt - a.downloadedAt));
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return [];
  }
}

export async function deleteOfflineTrack(userId: string, id: string): Promise<void> {
  const db = await openUserDb(userId);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to remove offline track'));
    };
  });
}

export async function clearOfflineTracks(userId: string): Promise<void> {
  const db = await openUserDb(userId);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to clear offline cache'));
    };
  });
}
