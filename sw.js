/* Service worker gerado no build (ver vite.config.ts). Não editar dist/sw.js à mão. */
const CACHE = "dvr-0.1.0-202612152222";
const PRECACHE = ["./","./assets/index-CT6VA0S3.js","./assets/DebugPanel-fekizxYz.js","./assets/index-CnN-8kFe.css","./manifest.webmanifest","./icons/icon-192.png","./icons/icon-512.png","./icons/maskable-512.png","./icons/apple-touch-icon.png","./favicon.svg"];
const BASE = "/de-volta-a-rua/";

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      // Baixa um por um: um arquivo ausente não impede a instalação inteira.
      Promise.all(PRECACHE.map((url) => cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined))),
    ),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      // Remove apenas caches de versões antigas deste jogo. O progresso fica no localStorage e não é tocado.
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('dvr-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Páginas: rede primeiro (pega atualização), cache se estiver offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          if (res.ok) caches.open(CACHE).then((c) => c.put(BASE, copy));
          return res;
        })
        .catch(() => caches.match(BASE).then((r) => r || caches.match('./') || caches.match(req))),
    );
    return;
  }

  // Arquivos com hash no nome e ícones: cache primeiro.
  event.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
