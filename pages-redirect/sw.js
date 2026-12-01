/* Replaces the app's old offline worker at this address: removes its saved copy of the app, then itself.
 * Data kept by the app (IndexedDB) is left alone. */
self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('splitkhata-offline-')).map((k) => caches.delete(k))))
      .then(() => self.registration.unregister()),
  );
});
