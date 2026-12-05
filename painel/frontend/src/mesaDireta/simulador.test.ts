import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ids from "../api/gerado/ids-protocolo.json";
import type { MensagemServidor } from "../api/tipos";
import { ClienteMesaDireta } from "./cliente";
import { estadoInicialSimulado, niveisSimulados, SocketSimulado } from "./simulador";
import { TransporteDireto } from "./transporte";

const canal = ids.canal as Record<string, number[]>;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("mesa simulada", () => {
  it("estado inicial: canais 1 a 6 abertos, resto fechado, tudo dentro da faixa permitida", () => {
    const e = estadoInicialSimulado();
    expect(e.get(canal.fader![0]!)).toBe(800);
    expect(e.get(canal.mute![0]!)).toBe(1);
    expect(e.get(canal.mute![10]!)).toBe(0); // mute 0 = mutado
    expect(e.get(ids.master.mute_l)).toBe(1);
  });

  it("medidores: canais ativos oscilam acima de 'sem sinal', os outros ficam sem sinal", () => {
    const m = niveisSimulados(1.234);
    const byteDe = (c: number) => (c % 2 === 1 ? m.get(2 + (c - 1) / 2)! & 0xff : (m.get(2 + (c - 2) / 2)! >> 8) & 0xff);
    expect(byteDe(1)).toBeGreaterThan(181);
    expect(byteDe(24)).toBe(181);
  });

  it("o cliente lê tudo da mesa simulada e a escrita volta como mudança", async () => {
    const msgs: MensagemServidor[] = [];
    const t = new TransporteDireto({ ip: "1.1.1.1", demo: true, aoMensagem: (m) => msgs.push(m), aoEstado: () => {} });
    t.iniciar();
    await vi.advanceTimersByTimeAsync(8000);
    expect(t.mesa.estadoLido()).toBe(true);
    expect(msgs.find((m) => m.tipo === "estado_inicial")).toMatchObject({ modo_demo: true });
    expect(msgs).toContainEqual({ tipo: "estado_lido", estado_lido: true });
    expect(msgs.some((m) => m.tipo === "medidores")).toBe(true);
    // todos os IDs lidos, nenhum valor inventado fora da faixa
    expect(t.mesa.idsNaoLidos()).toEqual([]);
    t.enviar({ tipo: "definir", id: canal.fader![0]!, valor: 1000 });
    await vi.advanceTimersByTimeAsync(50);
    expect(t.mesa.obter(canal.fader![0]!)).toBe(1000);
    t.parar();
  });

  it("socket simulado ignora escrita inválida", async () => {
    const s = new SocketSimulado(1);
    await vi.advanceTimersByTimeAsync(5);
    const c = new ClienteMesaDireta({ ip: "x", criarSocket: () => s });
    c.iniciar();
    await vi.advanceTimersByTimeAsync(10);
    const antes = s.estado.get(canal.fader![1]!);
    expect(() => c.definir(canal.fader![1]!, 9999)).toThrow();
    expect(s.estado.get(canal.fader![1]!)).toBe(antes);
    c.parar();
  });
});
