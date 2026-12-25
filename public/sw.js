/* Battle Zone Crossplay - Safe Network-First Service Worker */
const CACHE_NAME = 'battlezone-crossplay-v3';

const APP_SHELL = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-192-maskable.png',
  '/icons/icon-512-maskable.png',
  '/icons/apple-touch-icon.png',
  '/src/assets/images/hero_commando_1797840257969.jpg',
  '/src/assets/images/hero_cyborg_1797840258188.jpg',
  '/src/assets/images/hero_medic_1797840260996.jpg',
  '/src/assets/images/hero_shadow_1797840257785.jpg',
  '/src/assets/images/lobby_arena_bg_1797840260625.jpg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(precache());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// Saves the app shell plus the hashed JS/CSS files that index.html points to
async function precache() {
  const cache = await caches.open(CACHE_NAME);
  let assets = [];
  try {
    const html = await (await fetch('/index.html', { cache: 'no-cache' })).text();
    assets = Array.from(html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g), (m) => m[1]);
  } catch {
    // Offline during install: keep going with the fixed list
  }
  // Skip individual failures so install never breaks
  await Promise.allSettled([...APP_SHELL, ...assets].map((url) => cache.add(url)));
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

function shouldBypass(request, url) {
  // Never intercept non-GET or non-http(s) requests (ws, wss, chrome-extension, etc.)
  if (request.method !== 'GET') return true;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return true;

  // Never interfere with Vite HMR / dev endpoints
  if (
    url.pathname.startsWith('/@vite') ||
    url.pathname.startsWith('/@react-refresh') ||
    url.pathname.startsWith('/__vite') ||
    url.searchParams.has('t')
  ) {
    return true;
  }

  // Never intercept PeerJS signaling, WebRTC, or cross-origin API traffic
  const host = url.hostname.toLowerCase();
  if (
    host.includes('peerjs') ||
    host.includes('0.peerjs.com') ||
    url.pathname.includes('/peerjs') ||
    url.pathname.startsWith('/api/')
  ) {
    return true;
  }

  // Only cache same-origin requests (avoid breaking external CDNs / fonts / analytics)
  if (url.origin !== self.location.origin) {
    return true;
  }

  return false;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (shouldBypass(request, url)) {
    return;
  }

  // Navigation requests: network-first with cached shell fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/index.html', copy)).catch(() => {});
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          return cached || caches.match('/index.html') || caches.match('/');
        })
    );
    return;
  }

  // Static same-origin assets: network-first with cache fallback
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        return new Response('Offline', { status: 503, statusText: 'Offline' });
      })
  );
});
