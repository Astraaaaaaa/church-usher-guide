const CACHE = 'usher-v2.2.0';
const PRECACHE = ['/', '/index.html', '/icon-192.png', '/celebration-poster.png', '/celebration-plan.png', '/celebration-map.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// ── Push Notification ──────────────────────────────────────────────────────
self.addEventListener('push', e => {
  const data = e.data ? e.data.json() : {};
  const title = data.title || '🔔 主日招待服事提醒 🔔';
  const body  = data.body  || '記得明天來服事！';
  e.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: 'usher-reminder',
      renotify: true,
      data: { url: data.url || '/' },
    })
  );
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.openWindow((e.notification.data && e.notification.data.url) || '/'));
});

self.addEventListener('fetch', e => {
  // Netlify functions 不快取
  if (e.request.url.includes('/.netlify/') || e.request.url.includes('script.google.com')) return;

  // 網頁本體：網路優先（讓更新第一次開就看得到）；斷線或 3 秒沒回應就用快取
  if (e.request.mode === 'navigate') {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const netP = fetch(e.request).then(res => {
        if (res.ok) cache.put(e.request, res.clone());
        return res;
      });
      netP.catch(() => {});
      const timeout = new Promise(r => setTimeout(() => r(null), 3000));
      try {
        const res = await Promise.race([netP, timeout]);
        if (res) return res;
      } catch (_) {}
      const cached = (await caches.match(e.request)) || (await caches.match('/index.html')) || (await caches.match('/'));
      return cached || netP;
    })());
    return;
  }

  // 其他檔案（圖片、圖示）：快取優先、背景更新
  e.respondWith(
    caches.match(e.request).then(cached => {
      const net = fetch(e.request).then(res => {
        if (res.ok) {
          const clone = res.clone(); // 同步 clone，避免 async 回呼時 body 已被消耗
          caches.open(CACHE).then(c => c.put(e.request, clone));
        }
        return res;
      }).catch(() => cached);
      return cached || net;
    })
  );
});
