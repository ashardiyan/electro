const CACHE_NAME = 'al-rehman-electronics-v49';
const APP_SHELL = './index_pdf_product_name_selection_toolbar_v48.html';

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.add(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys
        .filter(key => key !== CACHE_NAME)
        .map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

// Prefer fresh content when online, with a cached app shell as the offline fallback.
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;

  const request = event.request.mode === 'navigate'
    ? new Request(event.request, { cache: 'no-cache' })
    : event.request;

  event.respondWith(
    fetch(request)
      .then(response => {
        if (response && response.status === 200 && response.type === 'basic') {
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, response.clone()));
        }
        return response;
      })
      .catch(() => caches.match(event.request)
        .then(response => response || (event.request.mode === 'navigate'
          ? caches.match(APP_SHELL)
          : Response.error())))
  );
});
