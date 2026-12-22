var CACHE = 'yn-v50';
var CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js';
var VENDOR = './vendor/supabase.js';
var SHELL = [
  './', './index.html', './style.css', './app.js', './config.js', './manifest.json',
  './icons/icon-192.png', './icons/icon-512.png', './vendor/supabase.js'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var u = new URL(req.url);
  if (u.href === CDN) {
    e.respondWith(caches.match(CDN).then(function (h) { return h || fetch(CDN).then(function (r) { var c = r.clone(); caches.open(CACHE).then(function (x) { x.put(CDN, c); }); return r; }); }));
    return;
  }
  if (u.origin !== self.location.origin) return;
  // never touch API, auth, realtime or storage traffic
  if (/\/(rest|auth|realtime|storage|functions)\/v1\//.test(u.pathname)) return;

  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(function (r) {
      var cp = r.clone();
      caches.open(CACHE).then(function (c) { c.put('./index.html', cp); });
      return r;
    }).catch(function () { return caches.match('./index.html'); }));
    return;
  }
  if (/\/(app\.js|config\.js|index\.html|style\.css)$/.test(u.pathname)) {
    e.respondWith(fetch(req).then(function (r) {
      var cp = r.clone();
      caches.open(CACHE).then(function (c) { c.put(req, cp); });
      return r;
    }).catch(function () { return caches.match(req); }));
    return;
  }
  e.respondWith(caches.match(req).then(function (hit) {
    if (hit) return hit;
    return fetch(req).then(function (r) {
      if (r && r.status === 200) {
        var cp = r.clone();
        caches.open(CACHE).then(function (c) { c.put(req, cp); });
      }
      return r;
    });
  }));
});

// ---------- push notifications ----------
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data ? e.data.text() : '' }; }
  var title = d.title || 'T_CHAT';
  var opts = {
    body: d.body || 'رسالة جديدة',
    icon: './icons/icon-192.png',
    badge: './icons/icon-192.png',
    tag: d.tag || ('twajr-' + Date.now()),
    renotify: true,
    vibrate: d.kind === 'call' ? [600, 400, 600, 400, 600] : [120, 80, 120],
    data: { url: d.url || './', kind: d.kind || 'message' },
    requireInteraction: d.kind === 'call'
  };
  if (d.kind === 'call') opts.sound = './audio/ring.mp3';
  e.waitUntil(self.registration.showNotification(title, opts));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].url.indexOf(self.location.origin) === 0 && 'focus' in list[i]) {
        list[i].postMessage({ t: 'open', url: url });
        return list[i].focus();
      }
    }
    if (clients.openWindow) return clients.openWindow(url);
  }));
});
