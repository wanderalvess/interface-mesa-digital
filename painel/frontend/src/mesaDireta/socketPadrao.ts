import type { SocketMesa } from "./cliente";
import { SocketComHandshake } from "./socketHandshake";
import { SocketNativo, temPonteNativa } from "./socketNativo";
import type { CarregadorBlobs } from "./motorDuonn";

const TOTAL_BLOBS = 14;

/** Baixa os arquivos do motor Duonn que o build copiou para dentro do app (public/duonn/). */
export const carregarBlobsDoApp: CarregadorBlobs = async () => {
  const base = new URL("./duonn/", document.baseURI).href;
  return Promise.all(
    Array.from({ length: TOTAL_BLOBS }, async (_, i) => {
      const r = await fetch(`${base}blob${i}.bin`);
      if (!r.ok) throw new Error(`Falta o arquivo do motor Duonn (blob${i}.bin)`);
      return new Uint8Array(await r.arrayBuffer());
    }),
  );
};

/**
 * No app Android: conexão aberta pelo Android (com o Origin que a mesa exige) + handshake do firmware 1.0.3+.
 * Fora dele (navegador): WebSocket comum, que só funciona com firmware anterior ao 1.0.3.
 */
export function criarSocketPadrao(url: string): SocketMesa {
  if (temPonteNativa()) return new SocketComHandshake({ carregarBlobs: carregarBlobsDoApp, criarBruto: () => new SocketNativo(url) });
  return new WebSocket(url) as unknown as SocketMesa;
}
