export const BG_DOWNLOAD_SYNC_TAG = 'sa-play-download-sync';

export interface BackgroundSyncCapabilities {
  serviceWorkerReady: boolean;
  backgroundSyncSupported: boolean;
  backgroundFetchSupported: boolean;
}

export async function getBackgroundSyncCapabilities(): Promise<BackgroundSyncCapabilities> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return {
      serviceWorkerReady: false,
      backgroundSyncSupported: false,
      backgroundFetchSupported: false,
    };
  }
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const hasSync = Boolean(reg && 'sync' in reg);
    const hasBgFetch = Boolean(reg && 'backgroundFetch' in reg);
    return {
      serviceWorkerReady: Boolean(reg?.active || reg?.waiting || reg?.installing),
      backgroundSyncSupported: hasSync,
      backgroundFetchSupported: hasBgFetch,
    };
  } catch {
    return {
      serviceWorkerReady: false,
      backgroundSyncSupported: false,
      backgroundFetchSupported: false,
    };
  }
}

export async function registerBackgroundDownloadSync(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return false;
  }
  try {
    const reg = (await navigator.serviceWorker.ready) as ServiceWorkerRegistration & {
      sync?: { register: (tag: string) => Promise<void> };
    };
    if (reg.sync && typeof reg.sync.register === 'function') {
      await reg.sync.register(BG_DOWNLOAD_SYNC_TAG);
      return true;
    }
  } catch {
    // Fallback to online + visibilitychange listeners in browser
  }
  return false;
}

export function postAudioUrlToServiceWorkerCache(url: string): void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    navigator.serviceWorker.controller?.postMessage({
      type: 'CACHE_AUDIO_URL',
      url,
    });
  } catch {
    // Non-blocking
  }
}

export function subscribeSwDownloadSync(onSyncTrigger: () => void): () => void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return () => {};
  }
  const handler = (event: MessageEvent) => {
    const type = event.data?.type;
    if (type === 'SW_SYNC_PENDING_DOWNLOADS' || type === 'SW_BG_FETCH_SUCCESS') {
      onSyncTrigger();
    }
  };
  navigator.serviceWorker.addEventListener('message', handler);
  return () => {
    navigator.serviceWorker.removeEventListener('message', handler);
  };
}
