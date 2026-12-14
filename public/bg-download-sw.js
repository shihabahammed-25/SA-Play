const AUDIO_CACHE_NAME = 'sa-play-offline-audio-v1';
const BG_SYNC_TAG = 'sa-play-download-sync';

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'CACHE_AUDIO_URL' && typeof data.url === 'string') {
    event.waitUntil(
      (async () => {
        try {
          const cache = await caches.open(AUDIO_CACHE_NAME);
          const existing = await cache.match(data.url);
          if (!existing) {
            const response = await fetch(data.url);
            if (response.ok) {
              await cache.put(data.url, response.clone());
            }
          }
        } catch {
          // Cross-origin opaque/network failure is handled gracefully by IndexedDB client worker
        }
      })(),
    );
  }
});

self.addEventListener('sync', (event) => {
  if (event.tag === BG_SYNC_TAG) {
    event.waitUntil(
      (async () => {
        const allClients = await self.clients.matchAll({
          type: 'window',
          includeUncontrolled: true,
        });
        for (const client of allClients) {
          client.postMessage({ type: 'SW_SYNC_PENDING_DOWNLOADS' });
        }
      })(),
    );
  }
});

self.addEventListener('backgroundfetchsuccess', (event) => {
  const bgFetch = event.registration;
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(AUDIO_CACHE_NAME);
        const records = await bgFetch.matchAll();
        for (const record of records) {
          const response = await record.responseReady;
          if (response && response.ok) {
            await cache.put(record.request, response.clone());
          }
        }
        const allClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const client of allClients) {
          client.postMessage({ type: 'SW_BG_FETCH_SUCCESS', id: bgFetch.id });
        }
      } catch {
        // Ignore
      }
    })(),
  );
});

self.addEventListener('backgroundfetchfail', (event) => {
  const bgFetch = event.registration;
  event.waitUntil(
    (async () => {
      const allClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of allClients) {
        client.postMessage({ type: 'SW_BG_FETCH_FAIL', id: bgFetch.id });
      }
    })(),
  );
});
