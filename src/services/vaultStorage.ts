import type {
  DeviceStorageStats,
  DownloadQueueItem,
  LocalProfilePayload,
  OfflineTrackRecord,
  Track,
} from '../types/music';

const DB_VERSION = 1;
const STORE_META = 'vault_meta';
const STORE_TRACKS = 'offline_tracks';

export function getVaultDbName(profileId: string): string {
  const safeId = profileId.replace(/[^a-zA-Z0-9_-]/g, '_') || 'vault';
  return `vespera_vault_${safeId}`;
}

function openVaultDb(profileId: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not available on this device'));
      return;
    }
    const dbName = getVaultDbName(profileId);
    const request = indexedDB.open(dbName, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META);
      }
      if (!db.objectStoreNames.contains(STORE_TRACKS)) {
        db.createObjectStore(STORE_TRACKS, { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open local database'));
  });
}

export async function saveLocalProfilePayload(
  profileId: string,
  payload: LocalProfilePayload,
): Promise<void> {
  const db = await openVaultDb(profileId);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    tx.objectStore(STORE_META).put(payload, 'profile_state');
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save profile state'));
    };
  });
}

export async function loadLocalProfilePayload(
  profileId: string,
): Promise<LocalProfilePayload | null> {
  try {
    const db = await openVaultDb(profileId);
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get('profile_state');
      req.onsuccess = () => {
        db.close();
        const res = req.result;
        if (res && typeof res === 'object') {
          resolve(res as LocalProfilePayload);
          return;
        }
        resolve(null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return null;
  }
}

export async function saveDownloadQueue(
  profileId: string,
  queue: DownloadQueueItem[],
): Promise<void> {
  const db = await openVaultDb(profileId);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    tx.objectStore(STORE_META).put(queue, 'download_queue');
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save download queue'));
    };
  });
}

export async function loadDownloadQueue(profileId: string): Promise<DownloadQueueItem[]> {
  try {
    const db = await openVaultDb(profileId);
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get('download_queue');
      req.onsuccess = () => {
        db.close();
        resolve(Array.isArray(req.result) ? (req.result as DownloadQueueItem[]) : []);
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

export async function saveEncryptedVaultPayload(
  profileId: string,
  encryptedPacked: string,
): Promise<void> {
  const db = await openVaultDb(profileId);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    tx.objectStore(STORE_META).put(encryptedPacked, 'payload');
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save payload'));
    };
  });
}

export async function loadEncryptedVaultPayload(
  profileId: string,
): Promise<string | null> {
  try {
    const db = await openVaultDb(profileId);
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get('payload');
      req.onsuccess = () => {
        db.close();
        resolve((req.result as string) || null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return null;
  }
}

async function mirrorTrackToOpfs(
  profileId: string,
  trackId: string,
  blob: Blob,
): Promise<void> {
  try {
    if (
      typeof navigator === 'undefined' ||
      !navigator.storage ||
      typeof navigator.storage.getDirectory !== 'function'
    ) {
      return;
    }
    const root = await navigator.storage.getDirectory();
    const safeProfile = profileId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeTrack = trackId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const dir = await root.getDirectoryHandle(`saplay_${safeProfile}`, { create: true });
    const fileHandle = await dir.getFileHandle(`${safeTrack}.bin`, { create: true });
    if (typeof fileHandle.createWritable === 'function') {
      const writable = await fileHandle.createWritable();
      await writable.write(blob);
      await writable.close();
    }
  } catch {
    // OPFS is optional enhancement on supported browsers; IndexedDB remains primary
  }
}

async function removeTrackFromOpfs(profileId: string, trackId: string): Promise<void> {
  try {
    if (
      typeof navigator === 'undefined' ||
      !navigator.storage ||
      typeof navigator.storage.getDirectory !== 'function'
    ) {
      return;
    }
    const root = await navigator.storage.getDirectory();
    const safeProfile = profileId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeTrack = trackId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const dir = await root.getDirectoryHandle(`saplay_${safeProfile}`);
    await dir.removeEntry(`${safeTrack}.bin`);
  } catch {
    // Ignore if absent
  }
}

export async function saveVaultTrack(
  profileId: string,
  track: Track,
  blob: Blob,
  mimeType: string,
): Promise<OfflineTrackRecord> {
  const db = await openVaultDb(profileId);
  const record: OfflineTrackRecord = {
    id: track.id,
    track,
    blob,
    mimeType: mimeType || blob.type || 'audio/mp4',
    sizeBytes: blob.size,
    downloadedAt: Date.now(),
  };

  void mirrorTrackToOpfs(profileId, track.id, blob);

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_TRACKS, 'readwrite');
    tx.objectStore(STORE_TRACKS).put(record);
    tx.oncomplete = () => {
      db.close();
      resolve(record);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save track to local device storage'));
    };
  });
}

export async function getVaultTracks(profileId: string): Promise<OfflineTrackRecord[]> {
  try {
    const db = await openVaultDb(profileId);
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_TRACKS, 'readonly');
      const req = tx.objectStore(STORE_TRACKS).getAll();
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

export async function deleteVaultTrack(profileId: string, trackId: string): Promise<void> {
  void removeTrackFromOpfs(profileId, trackId);
  const db = await openVaultDb(profileId);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_TRACKS, 'readwrite');
    tx.objectStore(STORE_TRACKS).delete(trackId);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to remove track from storage'));
    };
  });
}

export async function clearVaultTracks(profileId: string): Promise<void> {
  const db = await openVaultDb(profileId);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_TRACKS, 'readwrite');
    tx.objectStore(STORE_TRACKS).clear();
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to clear offline tracks'));
    };
  });
}

export async function wipeVaultDatabase(profileId: string): Promise<void> {
  const dbName = getVaultDbName(profileId);
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      resolve();
      return;
    }
    const req = indexedDB.deleteDatabase(dbName);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('Failed to wipe profile database'));
    req.onblocked = () => resolve();
  });
}

export async function calculateProfileStorageUsage(profileId: string): Promise<number> {
  try {
    const tracks = await getVaultTracks(profileId);
    const tracksBytes = tracks.reduce((acc, t) => acc + (t.sizeBytes || 0), 0);
    const metaPayload = await loadLocalProfilePayload(profileId);
    const metaBytes = metaPayload ? new Blob([JSON.stringify(metaPayload)]).size : 0;
    return tracksBytes + metaBytes;
  } catch {
    return 0;
  }
}

export async function requestPersistentDeviceStorage(): Promise<boolean> {
  if (
    typeof navigator !== 'undefined' &&
    navigator.storage &&
    typeof navigator.storage.persist === 'function'
  ) {
    try {
      return await navigator.storage.persist();
    } catch {
      return false;
    }
  }
  return false;
}

export async function checkStoragePersistence(): Promise<boolean> {
  if (
    typeof navigator !== 'undefined' &&
    navigator.storage &&
    typeof navigator.storage.persisted === 'function'
  ) {
    try {
      return await navigator.storage.persisted();
    } catch {
      return false;
    }
  }
  return false;
}

export async function getDeviceInternalStorageStats(
  profileUsageOrId: number | string,
): Promise<DeviceStorageStats> {
  const profileUsageBytes =
    typeof profileUsageOrId === 'string'
      ? await calculateProfileStorageUsage(profileUsageOrId)
      : profileUsageOrId;
  let allAppUsageBytes = profileUsageBytes;
  let deviceQuotaBytes = 10 * 1024 * 1024 * 1024;
  let isPersistent = false;
  const opfsSupported =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.storage && typeof navigator.storage.getDirectory === 'function');

  if (
    typeof navigator !== 'undefined' &&
    navigator.storage &&
    typeof navigator.storage.estimate === 'function'
  ) {
    try {
      const estimate = await navigator.storage.estimate();
      if (typeof estimate.usage === 'number') {
        allAppUsageBytes = estimate.usage;
      }
      if (typeof estimate.quota === 'number') {
        deviceQuotaBytes = estimate.quota;
      }
      isPersistent = await checkStoragePersistence();
    } catch {
      // Ignore
    }
  }

  const availableBytes = Math.max(0, deviceQuotaBytes - allAppUsageBytes);

  return {
    profileUsageBytes,
    allAppUsageBytes,
    deviceQuotaBytes,
    availableBytes,
    isPersistent,
    opfsSupported,
  };
}
