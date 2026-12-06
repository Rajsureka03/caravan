// Caravan service worker (Dec 1, 2026): makes the site installable as an app and keeps the last
// version of the page for offline launches. Network first, so users always get the newest deploy.
// Never touches /api, /s or other sites (Supabase, CDNs).
var CACHE = 'caravan-shell-v1';
var SHELL = ['/', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).catch(function () {}));
  self.skipWaiting();
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || /^\/(api|s)\//.test(u.pathname)) return;
  if (r.mode === 'navigate') {
    e.respondWith(fetch(r).then(function (res) {
      var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put('/', copy); }); return res;
    }).catch(function () { return caches.match('/'); }));
    return;
  }
  if (SHELL.indexOf(u.pathname) > -1) {
    e.respondWith(fetch(r).catch(function () { return caches.match(u.pathname); }));
  }
});

// Dec 2, 2026 (Pass 55): arrival alerts. The push-send function sends { title, body, url, tag }.
self.addEventListener('push', function (e) {
  var d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = { title: 'Caravan', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Caravan', { body: d.body || '', icon: '/icon-192.png', badge: '/icon-192.png', tag: d.tag || undefined, renotify: !!d.tag, data: { url: d.url || '/' } }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var to = new URL((e.notification.data && e.notification.data.url) || '/', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (L) {
    for (var i = 0; i < L.length; i++) { var c = L[i]; if (new URL(c.url).origin === self.location.origin && 'focus' in c) { if ('navigate' in c) c.navigate(to).catch(function () {}); return c.focus(); } }
    return self.clients.openWindow ? self.clients.openWindow(to) : null;
  }));
});
