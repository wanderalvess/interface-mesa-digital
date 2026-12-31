import { afterEach, describe, expect, it, vi } from "vitest";
import { ENDERECOS_CONHECIDOS, enderecosParaOlhar, procurarMesa, responde } from "./procurar";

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
    expect(await procurarMesa(null, 200, r.abrir)).toEqual([{ ip: "172.14.45.1", onde: "Wi-Fi da AXIOS 24 S", modelo: null }]);
    expect(r.abertos.every((w) => w.fechado)).toBe(true);
  });
  it("inclui o endereço digitado e não o repete", async () => {
    const r = rede(["10.0.0.7", "192.168.1.1"]);
    expect((await procurarMesa("10.0.0.7", 200, r.abrir)).map((x) => x.ip)).toEqual(["10.0.0.7", "192.168.1.1"]);
    expect(r.abertos).toHaveLength(ENDERECOS_CONHECIDOS.length + 1);
    const r2 = rede([]);
    await procurarMesa("192.168.1.1", 50, r2.abrir);
    expect(r2.abertos).toHaveLength(ENDERECOS_CONHECIDOS.length);
  });
  it("sem resposta no prazo, desiste", async () => {
    const mudo = () => ({ onopen: null, onerror: null, onclose: null, close() {} }) as never;
    expect(await responde("1.2.3.4", 30, mudo)).toBe(false);
  });
});

describe("procurar a mesa pelo Android", () => {
  afterEach(() => {
    delete (window as unknown as Record<string, unknown>).AndroidRede;
  });
  /** Rede de mentira: quem tem a porta da mesa aberta e o que a página de cada um diz. */
  function android(rede: unknown, mesas: Record<string, string>) {
    const olhados: string[][] = [];
    const responder = (id: number, d: string) => setTimeout(() => window.__mesaRedeEvento!(id, d), 1);
    (window as unknown as Record<string, unknown>).AndroidRede = {
      situacao: () => JSON.stringify(rede),
      sondar: (id: number, ips: string) => {
        olhados.push(ips.split(","));
        responder(id, ips.split(",").filter((ip) => ip in mesas).join(","));
      },
      pagina: (id: number, ip: string) => responder(id, mesas[ip] ?? ""),
    };
    return olhados;
  }
  const noWifi = (ip: string, gateway: string | null) => ({ wifi: true, moveis: true, redes: [{ ip, prefixo: 24, gateway }] });

  it("acha a 24 E no Wi-Fi dela, diz o modelo e não abre conexão de controle", async () => {
    android(noWifi("172.14.51.20", "172.14.51.1"), { "172.14.51.1": "AXIOS24E" });
    const abrir = vi.fn();
    expect(await procurarMesa(null, 200, abrir as never)).toEqual([{ ip: "172.14.51.1", onde: "Wi-Fi da AXIOS 24 E", modelo: "AXIOS24E" }]);
    expect(abrir).not.toHaveBeenCalled();
  });
  it("acha a mesa num endereço que o app não conhece: pergunta ao Android quem é o dono do Wi-Fi", async () => {
    android(noWifi("172.99.7.33", "172.99.7.1"), { "172.99.7.1": "AXIOS24S" });
    expect((await procurarMesa(null))[0]).toMatchObject({ ip: "172.99.7.1", modelo: "AXIOS24S" });
  });
  it("acha a mesa ligada no roteador, em qualquer endereço da rede", async () => {
    android(noWifi("192.168.0.15", "192.168.0.1"), { "192.168.0.137": "AXIOS24S" });
    expect((await procurarMesa(null))[0]).toMatchObject({ ip: "192.168.0.137", onde: "rede local", modelo: "AXIOS24S" });
  });
  it("quem se identifica como mesa vem antes de outro aparelho com a mesma porta", async () => {
    android(noWifi("192.168.0.15", "192.168.0.1"), { "192.168.0.9": "", "192.168.0.137": "AXIOS24S" });
    expect((await procurarMesa(null)).map((x) => x.ip)).toEqual(["192.168.0.137", "192.168.0.9"]);
  });
  it("só varre rede de casa; em rede pública olha só o dono do Wi-Fi e os endereços conhecidos", () => {
    const casa = enderecosParaOlhar(null, [{ ip: "10.0.0.5", prefixo: 16, gateway: "10.0.0.1" }]).map((e) => e.ip);
    expect(casa).toContain("10.0.0.254");
    expect(casa).not.toContain("10.0.0.5");
    expect(casa).not.toContain("10.0.1.1");
    expect(new Set(casa).size).toBe(casa.length);
    const publica = enderecosParaOlhar(null, [{ ip: "26.1.2.3", prefixo: 8, gateway: "26.0.0.1" }]).map((e) => e.ip);
    expect(publica.filter((ip) => ip.startsWith("26."))).toEqual(["26.0.0.1"]);
  });
});
