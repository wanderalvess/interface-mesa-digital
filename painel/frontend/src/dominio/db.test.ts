import { describe, expect, it } from "vitest";
import {
  MENOS_INFINITO as INF,
  atrasoParaMsTexto,
  canalEstaNaMascara,
  compGanhoParaDb,
  compRatioParaTexto,
  compThresholdParaDb,
  dbParaCompGanho,
  dbParaCompThreshold,
  envioParaDbTexto,
  eqGanhoParaDbTexto,
  faderParaDbTexto,
  msParaAtraso,
} from "./db";

// Os casos abaixo são os mesmos de painel/testes/test_front_db_e_visibilidade.py (TestDbTexto).
const norm = (s: string) => s.replace(/−/g, "-");

describe("faderParaDbTexto", () => {
  const casos: Array<[number, string]> = [
    [0, INF], [-5, INF], [1, "< -70 dB"], [499, "< -70 dB"], [500, "-70,0 dB"],
    [1200, "0,0 dB"], [1300, "+10,0 dB"], [1500, "+10,0 dB"], [1250, "+5,0 dB"],
  ];
  it.each(casos)("valor %i → %s", (v, esperado) => {
    expect(norm(faderParaDbTexto(v))).toBe(norm(esperado));
  });
  it("entradas estranhas viram −∞", () => {
    expect(faderParaDbTexto(null)).toBe(INF);
    expect(faderParaDbTexto("abc")).toBe(INF);
    expect(faderParaDbTexto(undefined)).toBe(INF);
  });
});

describe("envioParaDbTexto", () => {
  const casos: Array<[number, string]> = [
    [0, INF], [1, "< -70 dB"], [499, "< -70 dB"], [500, "-70,0 dB"], [1200, "0,0 dB"], [1156, "-4,4 dB"],
  ];
  it.each(casos)("valor %i → %s", (v, esperado) => {
    expect(norm(envioParaDbTexto(v))).toBe(norm(esperado));
  });
  it("o bit PRE (0x8000) não altera o nível", () => {
    for (const v of [1200, 1156, 0, 300]) {
      expect(envioParaDbTexto(0x8000 | v)).toBe(envioParaDbTexto(v));
    }
    expect(envioParaDbTexto(0x8000)).toBe(INF);
  });
  it("acima do máximo satura em 0 dB", () => {
    expect(envioParaDbTexto(5000)).toBe("0,0 dB");
  });
});

describe("eqGanhoParaDbTexto", () => {
  const casos: Array<[number, string]> = [[500, "0,0 dB"], [600, "+10,0 dB"], [400, "-10,0 dB"], [505, "+0,5 dB"]];
  it.each(casos)("valor %i → %s", (v, esperado) => {
    expect(norm(eqGanhoParaDbTexto(v))).toBe(esperado);
  });
});

describe("atraso", () => {
  it("converte e limita a 10 ms", () => {
    expect(atrasoParaMsTexto(35)).toBe("3,5 ms");
    expect(atrasoParaMsTexto(999)).toBe("10,0 ms");
    expect(msParaAtraso("3,5")).toBe(35);
    expect(msParaAtraso("99")).toBe(100);
    expect(msParaAtraso("x")).toBe(0);
  });
});

describe("compressor", () => {
  it("ganho: 1200 = 0 dB e ida e volta", () => {
    expect(compGanhoParaDb(1200)).toBe(0);
    expect(compGanhoParaDb(1250)).toBe(5);
    expect(dbParaCompGanho(5)).toBe(1250);
    expect(compGanhoParaDb(undefined)).toBe(0);
  });
  it("threshold: bit 15 = negativo, ida e volta", () => {
    expect(compThresholdParaDb(0)).toBe(0);
    expect(compThresholdParaDb(0x8000 | 150)).toBe(-15);
    expect(dbParaCompThreshold(-15)).toBe(0x8000 | 150);
    expect(dbParaCompThreshold(3)).toBe(0);
    expect(dbParaCompThreshold(-999)).toBe(0x8000 | 600);
  });
  it("razão", () => {
    expect(compRatioParaTexto(400)).toBe("1 : 4");
    expect(compRatioParaTexto(150)).toBe("1 : 1.5");
    expect(compRatioParaTexto(3100)).toBe("1 : 31");
    expect(compRatioParaTexto(6000)).toBe("∞");
  });
});

describe("canalEstaNaMascara", () => {
  it("1..16 na máscara baixa e 17..24 na alta", () => {
    expect(canalEstaNaMascara(1, 0b1, 0)).toBe(true);
    expect(canalEstaNaMascara(2, 0b1, 0)).toBe(false);
    expect(canalEstaNaMascara(17, 0, 0b1)).toBe(true);
    expect(canalEstaNaMascara(24, 0, 0b10000000)).toBe(true);
    expect(canalEstaNaMascara(25, 0xffff, 0xffff)).toBe(false);
  });
});
