import { describe, expect, it } from "vitest";
import type { AjustesCanal, Preset } from "../api/tipos";
import { agruparPorCategoria, combinaComBusca, lerArquivo, mesclarAjustes, nomeDoArquivo, paraArquivo, resumoPreset, textoFrequencia } from "./presets";

const NEUTRO: AjustesCanal = {
  eq: [100, 400, 1000, 3000, 10000].map((f) => ({ freq_hz: f, ganho_db: 0, q: 1 })),
  gate: { ligado: false, threshold_db: -80 },
  compressor: { ligado: false, threshold_db: 0, ratio: 1, ratio_infinito: false, attack_ms: 10, release_ms: 500, ganho_db: 0 },
  corta_graves_sugerido_hz: null,
};

const preset = (id: string, categoria: string, ajustes: AjustesCanal = NEUTRO): Preset => ({ id, nome: id, categoria, descricao: "", fabrica: false, ajustes });

describe("textoFrequencia", () => {
  it("Hz abaixo de 1 kHz e kHz acima", () => {
    expect([63, 350, 1000, 3500, 10000].map(textoFrequencia)).toEqual(["63 Hz", "350 Hz", "1 kHz", "3,5 kHz", "10 kHz"]);
  });
});

describe("resumoPreset", () => {
  it("neutro: EQ reto e tudo desligado", () => {
    expect(resumoPreset(NEUTRO)).toEqual(["EQ: reto (nenhuma banda mexida)", "Compressor: desligado", "Gate: desligado"]);
  });

  it("mostra só as bandas mexidas, compressor, gate e o corta-graves sugerido", () => {
    const a: AjustesCanal = {
      ...NEUTRO,
      eq: [
        { freq_hz: 60, ganho_db: 3, q: 1.2 },
        { freq_hz: 350, ganho_db: -5, q: 1.5 },
        { freq_hz: 1000, ganho_db: 0, q: 1 },
        { freq_hz: 4000, ganho_db: 3, q: 1.2 },
        { freq_hz: 10000, ganho_db: -2, q: 0.7 },
      ],
      gate: { ligado: true, threshold_db: -40 },
      compressor: { ...NEUTRO.compressor, ligado: true, ratio: 4, threshold_db: -15, ganho_db: 2 },
      corta_graves_sugerido_hz: 35,
    };
    const r = resumoPreset(a);
    expect(r[0]).toBe("EQ: 60 Hz +3,0 dB · 350 Hz −5,0 dB · 4 kHz +3,0 dB · 10 kHz −2,0 dB");
    expect(r[1]).toBe("Compressor: 4:1 a partir de −15,0 dB, ganho +2,0 dB");
    expect(r[2]).toBe("Gate: corta o que ficar abaixo de −40,0 dB");
    expect(r[3]).toMatch(/^Corta-graves: ajuste em 35 Hz na aba HP/);
    expect(r.join(" ")).not.toMatch(/%/); // regra do projeto: nível sempre em dB
  });

  it("ratio quebrado e infinito", () => {
    const c = { ...NEUTRO.compressor, ligado: true, ratio: 2.5 };
    expect(resumoPreset({ ...NEUTRO, compressor: c })[1]).toMatch(/^Compressor: 2,5:1/);
    expect(resumoPreset({ ...NEUTRO, compressor: { ...c, ratio_infinito: true } })[1]).toMatch(/^Compressor: ∞:1/);
  });
});

describe("agruparPorCategoria", () => {
  it("mantém a ordem em que as categorias aparecem", () => {
    const g = agruparPorCategoria([preset("a", "Voz"), preset("b", "Bateria"), preset("c", "Voz")]);
    expect(g.map(([cat, ps]) => [cat, ps.map((p) => p.id)])).toEqual([
      ["Voz", ["a", "c"]],
      ["Bateria", ["b"]],
    ]);
  });
});

describe("arquivo de exportação", () => {
  it("nome do arquivo sem acento nem espaço", () => {
    expect(nomeDoArquivo({ nome: "Voz do Pastor João" })).toBe("preset-voz-do-pastor-joao.json");
    expect(nomeDoArquivo({ nome: "!!!" })).toBe("preset-canal.json");
  });

  it("exportar e importar dá o mesmo preset", () => {
    const p = { ...preset("x", "Voz"), nome: "Pregação do domingo", descricao: "teste" };
    expect(lerArquivo(paraArquivo(p))).toEqual({ nome: p.nome, categoria: "Voz", descricao: "teste", ajustes: NEUTRO });
  });

  it("recusa o que não é preset, com mensagem em português", () => {
    expect(() => lerArquivo("isso não é json")).toThrow(/não é um JSON válido/);
    expect(() => lerArquivo(JSON.stringify({ nome: "x" }))).toThrow(/não é um preset de canal/);
    expect(() => lerArquivo(JSON.stringify({ tipo: "preset-canal-axios24s", nome: "", ajustes: NEUTRO }))).toThrow(/incompleto/);
  });

  it("categoria vazia vira Meus", () => {
    const texto = JSON.stringify({ tipo: "preset-canal-axios24s", nome: "A", categoria: " ", ajustes: NEUTRO });
    expect(lerArquivo(texto).categoria).toBe("Meus");
  });
});

describe("mesclarAjustes", () => {
  const ATUAL: AjustesCanal = { ...NEUTRO, gate: { ligado: true, threshold_db: -30 } };
  const NOVO: AjustesCanal = { ...NEUTRO, eq: NEUTRO.eq.map((b) => ({ ...b, ganho_db: 2 })), compressor: { ...NEUTRO.compressor, ligado: true } };

  it("tudo devolve o preset", () => {
    expect(mesclarAjustes(ATUAL, NOVO, "tudo")).toEqual(NOVO);
  });
  it("só EQ mantém gate e compressor do canal", () => {
    const r = mesclarAjustes(ATUAL, NOVO, "eq");
    expect(r.eq).toEqual(NOVO.eq);
    expect(r.gate).toEqual(ATUAL.gate);
    expect(r.compressor).toEqual(ATUAL.compressor);
  });
  it("só dinâmica mantém o EQ do canal", () => {
    const r = mesclarAjustes(ATUAL, NOVO, "dinamica");
    expect(r.eq).toEqual(ATUAL.eq);
    expect(r.compressor).toEqual(NOVO.compressor);
    expect(r.gate).toEqual(NOVO.gate);
  });
});

describe("combinaComBusca", () => {
  const p = { nome: "Violão aço", categoria: "Cordas", descricao: "Brilho suave" };
  it("ignora acento, maiúsculas e olha nome, categoria e descrição", () => {
    expect(combinaComBusca(p, "violao")).toBe(true);
    expect(combinaComBusca(p, "CORDAS")).toBe(true);
    expect(combinaComBusca(p, "brilho")).toBe(true);
    expect(combinaComBusca(p, "bumbo")).toBe(false);
    expect(combinaComBusca(p, "  ")).toBe(true);
  });
});
