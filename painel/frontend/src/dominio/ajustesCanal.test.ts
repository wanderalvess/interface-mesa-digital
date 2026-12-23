import { describe, expect, it } from "vitest";
import fabrica from "../api/gerado/presets-fabrica.json";
import type { AjustesCanal, Preset } from "../api/tipos";
import { AJUSTES_NEUTROS, deLeitura, escritasNeutras, idsDoCanal, paraEscritas } from "./ajustesCanal";
import { idCanal } from "./ids";

const dados = fabrica as unknown as { presets: Preset[]; canal24: Record<string, Array<[number, number]>> };

describe("paraEscritas: mesmos números do servidor", () => {
  it.each(dados.presets.map((p) => [p.id, p] as const))("%s no canal 24 = painel/servidor/presets.py", (id, p) => {
    expect(paraEscritas(24, p.ajustes).map((e) => [e.id, e.valor])).toEqual(dados.canal24[id]);
  });

  it("os 13 presets de fábrica (12 mais o Neutro) estão presentes", () => {
    expect(dados.presets).toHaveLength(13);
    expect(dados.presets[0]!.id).toBe("fabrica-neutro");
  });
});

describe("neutro do gate e do compressor", () => {
  it("são os mesmos valores do servidor (preset Neutro de fábrica)", () => {
    expect(paraEscritas(24, AJUSTES_NEUTROS).map((e) => [e.id, e.valor])).toEqual(dados.canal24["fabrica-neutro"]);
  });

  it("cada parte só toca nela mesma, e desliga primeiro", () => {
    expect(escritasNeutras(5, "gate")).toEqual([
      { id: idCanal(5, "gate"), valor: 0 },
      { id: idCanal(5, "gate_threshold"), valor: 80 },
    ]);
    expect(escritasNeutras(5, "compressor")).toEqual([
      { id: idCanal(5, "compressor"), valor: 0 },
      { id: idCanal(5, "comp_threshold"), valor: 0 },
      { id: idCanal(5, "comp_ratio"), valor: 100 },
      { id: idCanal(5, "comp_attack"), valor: 100 },
      { id: idCanal(5, "comp_release"), valor: 5000 },
      { id: idCanal(5, "comp_ganho"), valor: 1200 },
    ]);
  });
});

describe("o que um preset escreve", () => {
  it("23 valores, só EQ, gate e compressor do canal; nunca ganho, fader, pan, mute, 48 V nem envios", () => {
    const ids = idsDoCanal(24);
    expect(ids).toHaveLength(23);
    expect(new Set(ids).size).toBe(23);
    for (const proibido of ["ganho", "fader", "pan", "mute", "48v", "fase", "atraso", "solo", "hp_freq", "aux1", "aux8", "fx1"]) {
      expect(ids).not.toContain(idCanal(24, proibido));
    }
  });

  it("liga/desliga do gate e do compressor vão por último", () => {
    const e = paraEscritas(3, dados.presets[1]!.ajustes);
    expect(e.at(-2)!.id).toBe(idCanal(3, "gate"));
    expect(e.at(-1)!.id).toBe(idCanal(3, "compressor"));
  });

  it("vale para qualquer canal de 1 a 24", () => {
    for (let c = 1; c <= 24; c++) expect(idsDoCanal(c)).toHaveLength(23);
  });
});

describe("limites: valor fora da faixa da mesa nunca é enviado como veio", () => {
  const base: AjustesCanal = dados.presets[0]!.ajustes;
  const valorDe = (e: ReturnType<typeof paraEscritas>, id: number) => e.find((x) => x.id === id)!.valor;

  it("limita EQ, gate e compressor", () => {
    const absurdo: AjustesCanal = {
      eq: base.eq.map(() => ({ freq_hz: 999999, ganho_db: 99, q: 500 })),
      gate: { ligado: true, threshold_db: -500 },
      compressor: { ligado: true, threshold_db: -500, ratio: 999, ratio_infinito: false, attack_ms: 0, release_ms: 99999, ganho_db: 99 },
      corta_graves_sugerido_hz: null,
    };
    const e = paraEscritas(1, absurdo);
    expect(e.filter((x) => x.valor < 0 || x.valor > 0xffff)).toEqual([]);
    expect(valorDe(e, idCanal(1, "gate_threshold"))).toBe(80);
    expect(valorDe(e, idCanal(1, "comp_ratio"))).toBe(5999);
    expect(valorDe(e, idCanal(1, "comp_ganho"))).toBe(1320);
    expect(valorDe(e, idCanal(1, "comp_threshold"))).toBe(0x8000 | 600);
    expect(valorDe(e, idCanal(1, "comp_attack"))).toBe(10);
    expect(valorDe(e, idCanal(1, "comp_release"))).toBe(20000);
  });

  it("número quebrado (NaN) vira 0 e depois é limitado, sem escrever NaN", () => {
    const e = paraEscritas(1, { ...base, gate: { ligado: false, threshold_db: Number.NaN } });
    expect(e.every((x) => Number.isInteger(x.valor))).toBe(true);
  });

  it("ratio infinito escreve o código do 'Infinity' do firmware 1.0.3 (4000)", () => {
    const e = paraEscritas(1, { ...base, compressor: { ...base.compressor, ratio_infinito: true } });
    expect(valorDe(e, idCanal(1, "comp_ratio"))).toBe(4000);
  });
});

describe("deLeitura: o caminho de volta (Desfazer)", () => {
  const mesa = (c: number, a: AjustesCanal): Map<number, number> => new Map(paraEscritas(c, a).map((e) => [e.id, e.valor]));

  it.each(dados.presets.map((p) => [p.id, p] as const))("%s: escrever e ler devolve o mesmo preset", (_id, p) => {
    const lido = deLeitura(5, (id) => mesa(5, p.ajustes).get(id));
    expect(lido).not.toBeNull();
    expect(paraEscritas(5, lido!)).toEqual(paraEscritas(5, p.ajustes));
  });

  it("frequência abaixo de 100 Hz: bit 15 + décimos de Hz (33568 = 80 Hz), de 100 Hz para cima em Hz", () => {
    const m = mesa(2, dados.presets[0]!.ajustes);
    const idFreq = paraEscritas(2, dados.presets[0]!.ajustes)[0]!.id;
    m.set(idFreq, 33568);
    expect(deLeitura(2, (id) => m.get(id))!.eq[0]!.freq_hz).toBe(80);
    m.set(idFreq, 400);
    expect(deLeitura(2, (id) => m.get(id))!.eq[0]!.freq_hz).toBe(400);
  });

  it("devolve null se a mesa ainda não informou algum valor (sem Desfazer inventado)", () => {
    const m = mesa(2, dados.presets[0]!.ajustes);
    m.delete(idCanal(2, "comp_ratio"));
    expect(deLeitura(2, (id) => m.get(id))).toBeNull();
  });
});
