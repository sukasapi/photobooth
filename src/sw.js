const CACHE = 'photobooth-__VERSI__';
const DAFTAR = ['__DAFTAR__'];
const BATAS_TUNGGU = 3000;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(DAFTAR)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((semua) => Promise.all(semua.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function dariJaringan(request, kunci) {
  const jawab = await fetch(request);
  if (jawab.ok) (await caches.open(CACHE)).put(kunci, jawab.clone());
  return jawab;
}

async function jaringanDulu(request, kunci) {
  const simpanan = await caches.match(kunci);
  const jaringan = dariJaringan(request, kunci);
  if (!simpanan) return jaringan;
  // Internet di lokasi acara sering lambat, bukan mati. Setelah 3 detik pakai simpanan.
  const batas = new Promise((selesai) => setTimeout(() => selesai(simpanan), BATAS_TUNGGU));
  return Promise.race([jaringan.catch(() => simpanan), batas]);
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  if (e.request.mode === 'navigate') {
    e.respondWith(jaringanDulu(e.request, '/'));
  } else if (url.pathname.startsWith('/assets/')) {
    e.respondWith(caches.match(e.request).then((ada) => ada ?? dariJaringan(e.request, e.request)));
  } else {
    e.respondWith(jaringanDulu(e.request, e.request));
  }
});
