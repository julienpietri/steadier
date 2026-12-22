// Stedel Breathe: keeps the app working offline.
// Change V when files change, so phones pick up the new version.
const V = 'breathe-v12';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-v2-192.png', './icon-v2-512.png',
  './maskable-192.png', './maskable-512.png', './apple-touch-icon-v2.png', './favicon-v2.png',
  './header-light.svg', './header-dark.svg', '../fonts/lato-400.woff2', '../fonts/lato-700.woff2',
  // Walter's short clips (small) are kept for offline use; the long meditations are not.
  './audio/cue-in-1.mp3', './audio/cue-in-2.mp3', './audio/cue-in-3.mp3',
  './audio/cue-out-1.mp3', './audio/cue-out-2.mp3', './audio/cue-out-3.mp3',
  './audio/start-1.mp3', './audio/start-2.mp3', './audio/end-1.mp3', './audio/end-2.mp3'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('breathe-') && k !== V).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  // Long meditations stream from the network (phones ask for them in pieces).
  if (new URL(r.url).pathname.includes('/audio/med-')) return;
  // The page itself: try the network first so updates arrive, fall back to the saved copy offline.
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(V).then(c => c.put('./index.html', copy)); }
      return res;
    }).catch(() => caches.match('./index.html')));
    return;
  }
  // Everything else: saved copy first, network if missing.
  e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => {
    if (res.ok && res.status === 200 && !r.headers.has('range')) { const copy = res.clone(); caches.open(V).then(c => c.put(r, copy)); }
    return res;
  })));
});
