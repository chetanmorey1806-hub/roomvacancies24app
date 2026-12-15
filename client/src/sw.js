// Lets the app open without internet. Only the app's own files and the public room photos already seen are kept.
// Answers from /api are never stored, because the phone may be shared and they contain private details.
// The build fills these two in (see vite.config.js), so a new build replaces the old files.
const CACHE = 'rv24-__BUILD__';
const FILES = [/* __FILES__ */];
const PHOTOS = 'rv24-photos-v1';
const MAX_PHOTOS = 80;
async function firstCopy() {
  const page = await fetch('/', { cache: 'no-cache' });
  if (!page.ok) throw new Error('The app could not be saved for offline use');
  const cache = await caches.open(CACHE);
  await cache.put('/', page);
  await cache.addAll(FILES);
}
self.addEventListener('install', (e) => e.waitUntil(firstCopy().then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => ![CACHE, PHOTOS].includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

async function keep(name, request, limit) {
  const cache = await caches.open(name);
  const found = await cache.match(request, { ignoreVary: true }); // the stored copy was asked for without an Origin header
  if (found) return found;
  const res = await fetch(request);
  if (res.ok && res.status === 200) {
    await cache.put(request, res.clone());
    if (limit) { const keys = await cache.keys(); for (const old of keys.slice(0, keys.length - limit)) await cache.delete(old); }
  }
  return res;
}
self.addEventListener('fetch', (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api') || url.pathname.startsWith('/socket.io')) return;
  if (request.mode === 'navigate') {
    e.respondWith(fetch(request).then((res) => { if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put('/', copy))); } return res; }, () => caches.match('/')));
  } else if (url.pathname.startsWith('/assets/')) e.respondWith(keep(CACHE, request));
  else if (url.pathname.startsWith('/uploads/') && !request.headers.has('range') && request.destination === 'image') e.respondWith(keep(PHOTOS, request, MAX_PHOTOS));
});
