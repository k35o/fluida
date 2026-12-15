declare const self: ServiceWorkerGlobalScope;
// ビルドのときに、プラグインがこの 2 つを値に置き換える
declare const __VERSION__: string;
declare const __PRECACHE__: string[];

const VERSION = __VERSION__;
const PRECACHE = __PRECACHE__;
const CACHE = `matiere-${VERSION}`;
const FONT_CACHE = 'matiere-fonts';
const FONT_ORIGINS = new Set([
  'https://fonts.googleapis.com',
  'https://fonts.gstatic.com',
]);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE && key !== FONT_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // ページは新しいものを優先し、つながらないときだけ手元のものを返す
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(
        async () => (await caches.match('/')) ?? Response.error(),
      ),
    );
    return;
  }
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request).then((cached) => cached ?? fetch(request)),
    );
    return;
  }
  if (FONT_ORIGINS.has(url.origin)) {
    event.respondWith(fromFontCache(request));
  }
});

async function fromFontCache(request: Request): Promise<Response> {
  const cache = await caches.open(FONT_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok || response.type === 'opaque') {
    await cache.put(request, response.clone());
  }
  return response;
}
