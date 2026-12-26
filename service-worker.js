importScripts('files.js');   // BUILD, FILES, VERSION
self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(VERSION);
  for (const f of FILES) {
    const r = await fetch(f, {cache: 'reload'});
    if (!r.ok) throw new Error('Could not cache ' + f);
    await cache.put(f, r);
  }
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('voidcherry-') && k !== VERSION) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => e.respondWith((async () => {
  const hit = await caches.match(e.request, {ignoreSearch: true});
  if (hit) return hit;
  try { return await fetch(e.request); }
  catch { return (e.request.mode === 'navigate' && await caches.match('index.html')) || new Response('Offline', {status: 503}); }
})()));
