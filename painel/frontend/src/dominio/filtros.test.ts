import { describe, expect, it } from "vitest";
import { hpLigado, hpParaMesa, lpLigado, lpParaMesa, textoFiltro } from "./filtros";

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
