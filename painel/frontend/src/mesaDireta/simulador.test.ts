import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ids from "../api/gerado/ids-protocolo.json";
import type { MensagemServidor } from "../api/tipos";
import { ClienteMesaDireta } from "./cliente";
import { ID_CANAL_SELECIONADO, reducaoGanho } from "./quadros";
import { estadoInicialSimulado, niveisSimulados, reducaoSimulada, SocketSimulado } from "./simulador";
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

  it("redução do gate e do compressor: mesma conta do simulador do servidor", () => {
    const e = estadoInicialSimulado();
    const m = new Map([[3, 181 | (232 << 8)]]); // CH 4 a −20 dB, CH 3 sem som
    const ler = () => reducaoGanho(reducaoSimulada(e, m));
    expect(ler()).toEqual({ gate: 0, comp: 0 }); // nenhum canal selecionado
    e.set(ID_CANAL_SELECIONADO, 4);
    expect(ler()).toEqual({ gate: 0, comp: 0 }); // fábrica: tudo desligado
    e.set(canal.compressor![3]!, 1);
    e.set(canal.comp_threshold![3]!, 0x8000 | 445);
    e.set(canal.comp_ratio![3]!, 3100);
    expect(ler()).toEqual({ gate: 0, comp: 24 });
    e.set(canal.gate![3]!, 1);
    e.set(canal.gate_threshold![3]!, 0);
    expect(ler()).toEqual({ gate: 84, comp: 0 });
    e.set(canal.gate_threshold![3]!, 40);
    expect(ler().gate).toBe(0);
    e.set(canal.gate_sidechain![3]!, 3); // escuta o CH 3, sem som
    expect(ler().gate).toBe(84);
  });

  it("na demonstração o medidor responde pelo caminho inteiro (pedido, leitura, parar)", async () => {
    const msgs: MensagemServidor[] = [];
    const t = new TransporteDireto({ ip: "1.1.1.1", demo: true, aoMensagem: (m) => msgs.push(m), aoEstado: () => {} });
    t.iniciar();
    await vi.advanceTimersByTimeAsync(8000);
    t.enviar({ tipo: "definir", id: canal.gate![23]!, valor: 1 });
    t.enviar({ tipo: "definir", id: canal.gate_threshold![23]!, valor: 40 }); // o CH 24 não tem som: o gate fecha
    t.enviar({ tipo: "gr_mesa", canal: 24 });
    await vi.advanceTimersByTimeAsync(400);
    expect(msgs).toContainEqual({ tipo: "gr_mesa", canal: 24, gate: 84, comp: 0 });
    t.enviar({ tipo: "rta_mesa", canal: 2 }); // outro canal: recusado, com o motivo
    expect(msgs.at(-1)).toEqual({ tipo: "rta_mesa", canal: null, bandas: null, ocupado: 24 });
    t.enviar({ tipo: "gr_mesa_parar" });
    await vi.advanceTimersByTimeAsync(200);
    expect(t.mesa.obter(ID_CANAL_SELECIONADO)).toBe(0);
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
