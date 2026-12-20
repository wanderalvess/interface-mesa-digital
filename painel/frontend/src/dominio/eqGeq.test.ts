import { describe, expect, it } from "vitest";
import { EQ_GANHO_MAX, EQ_GANHO_MIN, EQ_GANHO_ZERO, geqFracao, geqValorArrastado, geqValorTecla } from "./eq";

describe("fader do GEQ", () => {
  it("o valor anda o quanto o dedo andou, a partir de onde estava", () => {
    expect(geqValorArrastado(EQ_GANHO_ZERO, 0, 400)).toBe(EQ_GANHO_ZERO); // tocar sem arrastar não muda
    expect(geqValorArrastado(EQ_GANHO_ZERO, 100, 400)).toBe(560); // 1/4 do curso = +6 dB
    expect(geqValorArrastado(490, 100, 400)).toBe(550); // de −1 dB, +6 dB = +5 dB
    expect(geqValorArrastado(EQ_GANHO_ZERO, -1000, 400)).toBe(EQ_GANHO_MIN); // não passa dos limites
    expect(geqValorArrastado(EQ_GANHO_ZERO, 1000, 400)).toBe(EQ_GANHO_MAX);
    expect(geqValorArrastado(530, 50, 0)).toBe(530); // trilha sem tamanho: não inventa
  });

  it("teclado: 0,5 dB nas setas, 3 dB no Page Up/Down, extremos e volta a 0 dB", () => {
    expect(geqValorTecla(500, "ArrowUp")).toBe(505);
    expect(geqValorTecla(500, "ArrowLeft")).toBe(495);
    expect(geqValorTecla(500, "PageUp")).toBe(530);
    expect(geqValorTecla(500, "PageDown")).toBe(470);
    expect(geqValorTecla(500, "Home")).toBe(EQ_GANHO_MAX);
    expect(geqValorTecla(500, "End")).toBe(EQ_GANHO_MIN);
    expect(geqValorTecla(560, "0")).toBe(EQ_GANHO_ZERO);
    expect(geqValorTecla(618, "PageUp")).toBe(EQ_GANHO_MAX);
    expect(geqValorTecla(500, "a")).toBeNull();
  });

  it("posição na trilha: −12 dB embaixo, 0 dB no meio, +12 dB em cima", () => {
    expect(geqFracao(EQ_GANHO_MIN)).toBe(0);
    expect(geqFracao(EQ_GANHO_ZERO)).toBe(0.5);
    expect(geqFracao(EQ_GANHO_MAX)).toBe(1);
  });
});
