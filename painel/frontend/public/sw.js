// Service worker do front novo (/novo/). Escopo próprio: não mexe no front antigo.
// Estratégia: arquivos com hash (/novo/assets/) em cache primeiro; a página, rede primeiro
// com cópia offline; /api e /ws nunca passam pelo cache.
const VERSAO = "novo-v2";
const BASE = "/novo/";

self.addEventListener("install", (evento) => {
  evento.waitUntil(
    caches.open(VERSAO).then((cache) => cache.add(BASE).catch(() => undefined)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((chaves) => Promise.all(chaves.filter((c) => c !== VERSAO).map((c) => caches.delete(c))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (evento) => {
  const req = evento.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(BASE)) return;

  if (url.pathname.startsWith(`${BASE}assets/`)) {
    evento.respondWith(
      caches.match(req).then(
        (guardado) =>
          guardado ||
          fetch(req).then((resp) => {
            const copia = resp.clone();
            caches.open(VERSAO).then((cache) => cache.put(req, copia));
            return resp;
          }),
      ),
    );
    return;
  }

  // A página (index.html) sempre revalida no servidor: o servidor não manda Cache-Control e o
  // navegador, sozinho, poderia mostrar uma versão velha por minutos depois de uma atualização.
  evento.respondWith(
    fetch(req, { cache: "no-cache" })
      .then((resp) => {
        const copia = resp.clone();
        caches.open(VERSAO).then((cache) => cache.put(req, copia));
        return resp;
      })
      .catch(() => caches.match(req).then((guardado) => guardado || caches.match(BASE))),
  );
});
