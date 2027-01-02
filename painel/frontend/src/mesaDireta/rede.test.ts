import { afterEach, describe, expect, it, vi } from "vitest";
import { problemaDeRede, situacaoDaRede, sondarPortas, temPonteRede, tituloDaPagina } from "./rede";

const ponte = (mud: Record<string, unknown> = {}) => {
  const p = { situacao: () => "{}", sondar: vi.fn(), pagina: vi.fn(), ...mud };
  (window as unknown as Record<string, unknown>).AndroidRede = p;
  return p;
};
const evento = (id: number, dado: string) => window.__mesaRedeEvento!(id, dado);

afterEach(() => {
  delete (window as unknown as Record<string, unknown>).AndroidRede;
  vi.useRealTimers();
});

describe("ponte de rede do Android", () => {
  it("fora do app não há ponte", async () => {
    expect(temPonteRede()).toBe(false);
    expect(situacaoDaRede()).toBeNull();
    expect(await sondarPortas(["1.2.3.4"], 8088)).toEqual([]);
    expect(await tituloDaPagina("1.2.3.4")).toBeNull();
  });
  it("lê a situação e não quebra com resposta estragada", () => {
    ponte({ situacao: () => JSON.stringify({ wifi: true, moveis: true, redes: [{ ip: "172.14.51.20", prefixo: 24, gateway: "172.14.51.1" }] }) });
    expect(situacaoDaRede()).toEqual({ wifi: true, moveis: true, redes: [{ ip: "172.14.51.20", prefixo: 24, gateway: "172.14.51.1" }] });
    ponte({ situacao: () => "lixo" });
    expect(situacaoDaRede()).toBeNull();
  });
  it("cada resposta vai para o pedido certo", async () => {
    const p = ponte();
    const a = sondarPortas(["1.1.1.1", "2.2.2.2"], 8088);
    const b = tituloDaPagina("2.2.2.2");
    expect(p.sondar.mock.calls[0]!.slice(1)).toEqual(["1.1.1.1,2.2.2.2", 8088]);
    evento(p.pagina.mock.calls[0]![0] as number, " axios24e ");
    evento(p.sondar.mock.calls[0]![0] as number, "2.2.2.2");
    expect(await a).toEqual(["2.2.2.2"]);
    expect(await b).toBe("AXIOS24E");
  });
  it("página de outro aparelho não vira modelo", async () => {
    const p = ponte();
    const b = tituloDaPagina("192.168.1.1");
    evento(p.pagina.mock.calls[0]![0] as number, "Roteador TP-Link");
    expect(await b).toBeNull();
  });
  it("sem resposta, desiste no prazo", async () => {
    vi.useFakeTimers();
    ponte();
    const b = tituloDaPagina("1.1.1.1", 100);
    await vi.advanceTimersByTimeAsync(120);
    expect(await b).toBeNull();
  });
  it("explica quando o celular não está em nenhum Wi-Fi", () => {
    ponte({ situacao: () => JSON.stringify({ wifi: false, moveis: true, redes: [] }) });
    expect(problemaDeRede()).toMatch(/não está em nenhum Wi-Fi/);
    ponte({ situacao: () => JSON.stringify({ wifi: true, moveis: true, redes: [] }) });
    expect(problemaDeRede()).toBeNull();
  });
});
