// Keeps the 22 MB people finder on this computer, so the page opens without internet and doesn't use data every day.
const CACHE = 'doorcount-1';
const PAGE = ['./', 'app.js', 'counter.js', 'finder.js', 'pretend.js', 'words.js', 'style.css', 'icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PAGE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((names) => Promise.all(names.filter((n) => n.startsWith('doorcount-') && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim()));
});

async function keep(request, response) {
  if (response.status === 200) (await caches.open(CACHE)).put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || request.headers.has('range')) return;
  const saved = () => caches.match(request, { ignoreSearch: true });
  if (url.pathname.includes('/vendor/')) {
    event.respondWith(saved().then((hit) => hit || fetch(request).then((r) => keep(request, r)))); // these files never change
  } else {
    event.respondWith(fetch(request).then((r) => keep(request, r)).catch(async () => (await saved()) || Response.error())); // newest version first
  }
});
