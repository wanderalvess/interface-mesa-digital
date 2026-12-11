import { describe, expect, it } from "vitest";
import { procurarMesa, responde } from "./procurar";

type Falso = { onopen: (() => void) | null; onerror: (() => void) | null; onclose: (() => void) | null; close: () => void; fechado: boolean };
function rede(vivos: string[]) {
  const abertos: Falso[] = [];
  const abrir = (url: string) => {
    const ws: Falso = { onopen: null, onerror: null, onclose: null, fechado: false, close() { this.fechado = true; } };
    abertos.push(ws);
    setTimeout(() => (vivos.some((ip) => url === `ws://${ip}:8088/`) ? ws.onopen?.() : ws.onerror?.()), 5);
    return ws as never;
  };
  return { abrir, abertos };
}

describe("procurar a mesa no app", () => {
  it("acha a mesa no Wi-Fi dela e fecha a conexão de teste", async () => {
    const r = rede(["172.14.45.1"]);
    expect(await procurarMesa(null, 200, r.abrir)).toEqual([{ ip: "172.14.45.1", onde: "Wi-Fi da própria mesa" }]);
    expect(r.abertos.every((w) => w.fechado)).toBe(true);
  });
  it("inclui o endereço digitado e não o repete", async () => {
    const r = rede(["10.0.0.7", "192.168.1.1"]);
    expect((await procurarMesa("10.0.0.7", 200, r.abrir)).map((x) => x.ip)).toEqual(["10.0.0.7", "192.168.1.1"]);
    expect(r.abertos).toHaveLength(3);
    const r2 = rede([]);
    await procurarMesa("192.168.1.1", 50, r2.abrir);
    expect(r2.abertos).toHaveLength(2);
  });
  it("sem resposta no prazo, desiste", async () => {
    const mudo = () => ({ onopen: null, onerror: null, onclose: null, close() {} }) as never;
    expect(await responde("1.2.3.4", 30, mudo)).toBe(false);
  });
});
