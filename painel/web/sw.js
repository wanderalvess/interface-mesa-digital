// O painel antigo (que este service worker guardava para uso sem rede) foi removido na versão 1.13.0.
// Este arquivo existe só para os aparelhos onde ele já estava instalado: apaga o que foi guardado,
// se desinstala e recarrega a página, que passa a abrir o painel atual (/novo/).
// Não apague o arquivo: com 404, o service worker antigo continuaria rodando nesses aparelhos.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const nomes = await caches.keys();
      await Promise.all(nomes.filter((n) => n.startsWith("mesa-axios24s-")).map((n) => caches.delete(n)));
      await self.registration.unregister();
      const janelas = await self.clients.matchAll({ type: "window" });
      janelas.forEach((j) => j.navigate(j.url).catch(() => undefined));
    })(),
  );
});
