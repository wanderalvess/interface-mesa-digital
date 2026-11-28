import { describe, expect, it } from "vitest";
import { POSICAO_MAX, posicaoParaValor, valorParaPosicao } from "./fader";

describe("curva do fader", () => {
  it("0 dB fica em 81% do curso e +10 dB no topo (fader de canal)", () => {
    expect(valorParaPosicao(1200, 1300)).toBe(810);
    expect(valorParaPosicao(1300, 1300)).toBe(POSICAO_MAX);
  });

  it("nos envios (máximo 0 dB) o topo é 0 dB", () => {
    expect(valorParaPosicao(1200, 1200)).toBe(POSICAO_MAX);
    expect(posicaoParaValor(POSICAO_MAX, 1200)).toBe(1200);
  });

  it("−∞ na base e −70 dB perto dela", () => {
    expect(valorParaPosicao(0, 1300)).toBe(0);
    expect(posicaoParaValor(0, 1300)).toBe(0);
    expect(valorParaPosicao(500, 1300)).toBe(20);
    expect(posicaoParaValor(1, 1300)).toBe(500);
    expect(posicaoParaValor(20, 1300)).toBe(500);
  });

  it("valores 1..499 (abaixo de −70 dB) ficam na base e nunca passam do −70", () => {
    expect(valorParaPosicao(137, 1300)).toBe(20);
  });

  it("é crescente e volta ao mesmo valor (ida e volta) acima de −70 dB", () => {
    let anterior = -1;
    for (let p = 0; p <= POSICAO_MAX; p += 5) {
      const v = posicaoParaValor(p, 1300);
      expect(v).toBeGreaterThanOrEqual(anterior);
      anterior = v;
    }
    for (const v of [500, 800, 1000, 1100, 1156, 1200, 1250, 1300]) {
      const volta = posicaoParaValor(valorParaPosicao(v, 1300), 1300);
      expect(Math.abs(volta - v)).toBeLessThanOrEqual(2);
    }
  });

  it("nunca passa do máximo", () => {
    expect(posicaoParaValor(5000, 1300)).toBe(1300);
    expect(valorParaPosicao(9999, 1300)).toBe(POSICAO_MAX);
  });
});
