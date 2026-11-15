// Service Worker — Painel Mesa AXIOS 24S (PWA offline-ready para rede local da igreja)
const CACHE_NAME = "mesa-axios24s-v1.2.0";

const ASSETS_STATIC = [
  "/",
  "/index.html",
  "/estilo.css",
  "/app.js",
  "/manifest.json",
  "/icone.png",
  "/icon-192.png",
  "/icon-512.png",
  "/icone.ico"
];

// Instalação: pré-carrega os arquivos estáticos de forma resiliente
// (se algum arquivo individual falhar ou der 404, não invalida o cache dos demais)
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.allSettled(
        ASSETS_STATIC.map((url) =>
          cache.add(url).catch((err) => {
            console.warn(`[PWA SW] Aviso: não foi possível pré-carregar '${url}':`, err);
          })
        )
      );
    }).then(() => self.skipWaiting())
  );
});

// Ativação: limpa caches antigos
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

// Interceptação de requisições:
// Para API e WebSockets: rede direta sempre (Network First / Only).
// Para arquivos estáticos: Network first com fallback para Cache se a rede falhar.
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // Não intercepta chamadas de API nem WebSockets
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/ws")) {
    return;
  }

  // Apenas métodos GET
  if (event.request.method !== "GET") {
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        // Se a resposta for válida, atualiza o cache em segundo plano
        if (networkResponse && networkResponse.status === 200) {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });
        }
        return networkResponse;
      })
      .catch(() => {
        // Se a rede falhar, busca no cache
        return caches.match(event.request).then((cachedResponse) => {
          if (cachedResponse) {
            return cachedResponse;
          }
          // Se for navegação de página, retorna index.html
          if (event.request.mode === "navigate") {
            return caches.match("/index.html");
          }
          return new Response("Offline", { status: 503, statusText: "Offline" });
        });
      })
  );
});
