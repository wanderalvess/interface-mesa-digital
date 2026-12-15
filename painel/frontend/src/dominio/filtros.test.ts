import { describe, expect, it } from "vitest";
import { inclinacaoDoModo, modoParaMesa, modoValido, textoInclinacaoFiltro, textoTipoFiltro, tipoDoModo, hpLigado, hpParaMesa, lpLigado, lpParaMesa, textoFiltro } from "./filtros";

// Valores conferidos na mesa real em 2026-12-14 (CH24, lendo o app original).
describe("HP e LP", () => {
  it("HP: 100, 25 Hz e 19,9 Hz ficam ligados; 32964 (19,6 Hz) é desligado", () => {
    expect(hpLigado(100)).toBe(true);
    expect(hpLigado(0x8000 | 250)).toBe(true);
    expect(hpLigado(0x8000 | 199)).toBe(true);
    expect(hpLigado(32964)).toBe(false);
    expect(hpLigado(undefined)).toBe(false);
  });

  it("LP: 8000 e 20000 ficam ligados; 20001 e 20600 são desligado", () => {
    expect(lpLigado(8000)).toBe(true);
    expect(lpLigado(20000)).toBe(true);
    expect(lpLigado(20001)).toBe(false);
    expect(lpLigado(20600)).toBe(false);
  });

  it("textos", () => {
    expect(textoFiltro(32964, true)).toBe("desligado");
    expect(textoFiltro(20600, false)).toBe("desligado");
    expect(textoFiltro(100, true)).toBe("100 Hz");
    expect(textoFiltro(0x8000 | 250, true)).toBe("25 Hz");
    expect(textoFiltro(8000, false)).toBe("8 kHz");
    expect(textoFiltro(undefined, true)).toBe("—");
  });

  it("escrita", () => {
    expect(hpParaMesa(100)).toBe(100);
    expect(lpParaMesa(8000)).toBe(8000);
    expect(lpParaMesa(50000)).toBe(20000);
  });
});

describe("tipo e inclinação", () => {
  it("HP e LP: valor = 2*tipo + base", () => {
    expect([0, 1, 2].map((t) => modoParaMesa(t, 12, true))).toEqual([8, 10, 12]);
    expect([0, 1, 2].map((t) => modoParaMesa(t, 24, true))).toEqual([20, 22, 24]);
    expect([0, 1, 2].map((t) => modoParaMesa(t, 12, false))).toEqual([9, 11, 13]);
    expect([0, 1, 2].map((t) => modoParaMesa(t, 24, false))).toEqual([21, 23, 25]);
  });

  it("decodifica tipo e inclinação e reconhece só os valores válidos", () => {
    for (const hp of [true, false]) {
      for (const inc of [12, 24] as const) {
        for (const t of [0, 1, 2]) {
          const v = modoParaMesa(t, inc, hp);
          expect(modoValido(v, hp)).toBe(true);
          expect(tipoDoModo(v, hp)).toBe(t);
          expect(inclinacaoDoModo(v, hp)).toBe(inc);
        }
      }
    }
    expect(modoValido(9, true)).toBe(false);
    expect(modoValido(14, true)).toBe(false);
    expect(modoValido(8, false)).toBe(false);
    expect(modoValido(undefined, true)).toBe(false);
  });

  it("textos", () => {
    expect(textoTipoFiltro(0)).toBe("Butterworth");
    expect(textoTipoFiltro(1)).toBe("Bessel");
    expect(textoTipoFiltro(2)).toBe("Linkwitz-Riley");
    expect(textoInclinacaoFiltro(12)).toBe("12 dB");
    expect(textoInclinacaoFiltro(24)).toBe("24 dB");
  });
});
