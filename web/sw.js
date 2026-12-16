'use strict';

// Hanya meng-cache berkas aplikasi (same-origin). Permintaan ke api.github.com tidak disentuh,
// jadi token dan data job tidak pernah masuk cache.
// Naikkan CACHE setiap daftar berkas atau isi aplikasi berubah.
const CACHE = 'vds-v10';
const CORE = ['./', 'index.html', 'app.js', 'paste.js', 'outputs.js', 'narasi.js', 'ui.js', 'theme.js', 'style.css', 'manifest.webmanifest'];
// Ikon di-cache satu per satu: bila ada yang belum diunggah, instalasi service worker tidak ikut gagal.
const ICONS = ['icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png', 'icons/favicon.ico', 'icons/favicon-32.png', 'icons/favicon-16.png', 'icons/logo-mark.png'];

// Tidak memanggil skipWaiting otomatis: versi baru menunggu sampai pengguna memilih "Perbarui"
// (halaman memuat ulang dan token di memori hilang, jadi jangan dipaksa).
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    await c.addAll(CORE);
    await Promise.all(ICONS.map((u) => c.add(u).catch(() => { /* abaikan */ })));
  }));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  try {
    const r = await fetch(req, { cache: 'no-cache' });
    if (r.ok) cache.put(req, r.clone());
    return r;
  } catch (_) {
    const hit = (await cache.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? await cache.match('index.html') : null);
    return hit || Response.error();
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok) cache.put(req, r.clone());
  return r;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const u = new URL(req.url);
  if (req.method !== 'GET' || u.origin !== self.location.origin) return;
  e.respondWith(u.pathname.includes('/icons/') ? cacheFirst(req) : networkFirst(req));
});

// Klik notifikasi membuka atau memfokuskan aplikasi.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) if ('focus' in c) return c.focus();
    return self.clients.openWindow('./');
  }));
});

// Siap untuk Web Push bila suatu saat ada server pengirim (belum ada; aplikasi ini tanpa backend).
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { /* abaikan */ }
  e.waitUntil(self.registration.showNotification(String(d.title || 'Voice Studio'), {
    body: String(d.body || ''),
    icon: 'icons/icon-192.png',
    tag: 'vds-push'
  }));
});
