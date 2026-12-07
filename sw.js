// DriveDesk — service worker: pozwala zainstalować aplikację i otworzyć jej „szkielet” bez internetu.
// Dane (API) nigdy nie są zapisywane w pamięci podręcznej. Pliki interfejsu: najpierw sieć, w razie braku — kopia.
// Po zmianie plików interfejsu nic nie trzeba robić; jeśli zmienisz listę CORE, podbij VERSION.
const VERSION = 'drivedesk-v1';
const CORE = ['./', 'index.html', 'assets/drivedesk.css', 'assets/cylindersi.css', 'assets/drivedesk.js', 'assets/logo.svg', 'assets/icon-192.png', 'manifest.webmanifest'];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(VERSION)
      .then(c => Promise.all(CORE.map(u => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // API, baza, wgrane zdjęcia i diagnostyka — zawsze prosto z serwera
  if (/\/(api|data|uploads)\//.test(url.pathname) || url.pathname.endsWith('check.php')) return;

  e.respondWith(
    fetch(req)
      .then(res => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(VERSION).then(c => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then(hit => hit || (req.mode === 'navigate' ? caches.match('index.html') : Response.error())))
  );
});
