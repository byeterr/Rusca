const CACHE_NAME = 'rusca-a2-b1-v2';

const CORE_ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.json',
  './data/vocabulary.json',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

const IMAGE_ASSETS = [
  './images/agitate.jpg',
  './images/analyze.jpg',
  './images/applaud.jpg',
  './images/arrest.jpg',
  './images/attack.jpg',
  './images/celebrate.jpg',
  './images/city_bench.jpg',
  './images/clothes.jpg',
  './images/craft.jpg',
  './images/door_key.jpg',
  './images/emotion.jpg',
  './images/finance.jpg',
  './images/fire.jpg',
  './images/food.jpg',
  './images/health.jpg',
  './images/kitchen_cook.jpg',
  './images/learn.jpg',
  './images/mental.jpg',
  './images/motion.jpg',
  './images/music.jpg',
  './images/nature.jpg',
  './images/rent.jpg',
  './images/run.jpg',
  './images/see.jpg',
  './images/sleep.jpg',
  './images/speech.jpg',
  './images/task_done.jpg',
  './images/thank.jpg',
  './images/time.jpg',
  './images/travel.jpg',
  './images/water.jpg',
  './images/work_tools.jpg',
  './images/worry.jpg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(CORE_ASSETS);
      await Promise.allSettled(
        IMAGE_ASSETS.map((url) => cache.add(url))
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  const isStaticMedia =
    url.pathname.includes('/images/') || url.pathname.includes('/icons/');

  if (isStaticMedia) {
    // Cache-first for images and icons
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        });
      })
    );
    return;
  }

  // Network-first with cache fallback for HTML, JS, CSS, JSON
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() =>
        caches.match(event.request).then((cached) => {
          if (cached) return cached;
          if (event.request.mode === 'navigate') {
            return caches.match('./index.html');
          }
          return undefined;
        })
      )
  );
});
