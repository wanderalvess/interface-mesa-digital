// Socket "bruto" do app Android: o WebView não deixa o JavaScript escolher o header Origin do WebSocket, e a mesa
// com firmware 1.0.3+ recusa (1008) qualquer Origin que não seja o dela. Por isso o Android abre a conexão
// (OkHttp, ver MainActivity.PonteSocket) e repassa os quadros por esta ponte, em base64.
import type { SocketMesa } from "./cliente";

interface PonteAndroid {
  abrir(id: number, url: string, origem: string): void;
  enviar(id: number, base64: string): boolean;
  fechar(id: number): void;
}
type EventoNativo = (id: number, tipo: "open" | "msg" | "close" | "error", dado: string) => void;

declare global {
  interface Window {
    AndroidMesaSocket?: PonteAndroid;
    __mesaSocketEvento?: EventoNativo;
  }
}

const ABERTO = 1;
const FECHADO = 3;
const sockets = new Map<number, SocketNativo>();
let proximoId = 1;

export function temPonteNativa(): boolean {
  return typeof window !== "undefined" && !!window.AndroidMesaSocket;
}

export function paraBase64(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

export function deBase64(t: string): Uint8Array {
  const s = atob(t);
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return b;
}

function instalarRoteador(): void {
  if (typeof window === "undefined" || window.__mesaSocketEvento) return;
  window.__mesaSocketEvento = (id, tipo, dado) => sockets.get(id)?.evento(tipo, dado);
}

/** Origin que a mesa aceita: o endereço dela mesma, sem porta (é o que a página oficial da mesa envia). */
export function origemDaMesa(url: string): string {
  return `http://${new URL(url).hostname}`;
}

export class SocketNativo implements SocketMesa {
  binaryType = "arraybuffer";
  readyState = 0;
  onopen: ((e: unknown) => void) | null = null;
  onmessage: ((e: { data: ArrayBuffer | string }) => void) | null = null;
  onclose: ((e: unknown) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  private readonly id = proximoId++;

  constructor(url: string) {
    instalarRoteador();
    sockets.set(this.id, this);
    window.AndroidMesaSocket!.abrir(this.id, url, origemDaMesa(url));
  }

  /** Chamado pelo Android (via __mesaSocketEvento). */
  evento(tipo: "open" | "msg" | "close" | "error", dado: string): void {
    if (tipo === "open") {
      this.readyState = ABERTO;
      this.onopen?.({});
    } else if (tipo === "msg") {
      const b = deBase64(dado);
      this.onmessage?.({ data: b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer });
    } else if (tipo === "error") {
      this.onerror?.({ message: dado });
    } else {
      this.readyState = FECHADO;
      sockets.delete(this.id);
      this.onclose?.({ code: Number(dado) || 1006 });
    }
  }

  send(dados: Uint8Array): void {
    if (this.readyState === ABERTO) window.AndroidMesaSocket!.enviar(this.id, paraBase64(dados));
  }

  close(): void {
    if (this.readyState === FECHADO) return;
    this.readyState = FECHADO;
    sockets.delete(this.id);
    window.AndroidMesaSocket!.fechar(this.id);
  }
}
