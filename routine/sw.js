// Stedel Routine: keeps the app working offline.
// Change V when files change, so phones pick up the new version.
const V = 'routine-v6';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png',
  './maskable-192.png', './maskable-512.png', './apple-touch-icon.png', './favicon.png',
  './header-light.svg', './header-dark.svg', './badge-96.png', '../fonts/lato-400.woff2', '../fonts/lato-700.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('routine-') && k !== V).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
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
    if (res.ok && res.status === 200) { const copy = res.clone(); caches.open(V).then(c => c.put(r, copy)); }
    return res;
  })));
});

// Optional reminders (Settings > Reminders): the server sends an empty push at 12:00 and 20:00, and the phone writes
// the message from today's progress, which the app keeps on this phone (cache "stedel-routine-state").
// Every push must show a notification, or iPhone and Chrome stop delivering them, so "all done" is shown quietly.
const pad = n => String(n).padStart(2, '0');
const todayKey = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
async function reminderText() {
  try {
    const c = await caches.open('stedel-routine-state');
    const r = await c.match(new URL('__today', self.registration.scope).href);
    const t = r && await r.json();
    if (t && t.date === todayKey() && t.due >= 0) {
      if (!t.due) return { body: 'Nothing planned today. Enjoy your day off.', silent: true };
      if (!t.left) return { body: 'All done today. Nice work.', silent: true };
      return { body: t.left === 1 ? '1 habit left today.' : t.left + ' habits left today.', silent: false };
    }
  } catch (e) {}
  return { body: 'Don\u2019t forget your routine.', silent: false };
}
self.addEventListener('push', e => {
  e.waitUntil(reminderText().then(m => self.registration.showNotification('Stedel Routine', {
    body: m.body, silent: m.silent, tag: 'routine', lang: 'en',
    icon: new URL('icon-192.png', self.registration.scope).href,
    badge: new URL('badge-96.png', self.registration.scope).href
  })));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const home = self.registration.scope;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if (c.url.startsWith(home) && 'focus' in c) return c.focus();
    return self.clients.openWindow(home);
  }));
});
