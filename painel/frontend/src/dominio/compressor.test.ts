import { describe, expect, it } from "vitest";
import { pontosDaCurva, ratioDaMesa, reducaoDb, saidaDoCompressor } from "./compressor";

describe("compressor", () => {
  it("abaixo do limiar nada muda", () => {
    expect(saidaDoCompressor(-30, -20, 4)).toBe(-30);
  });
  it("acima do limiar sobe 1 dB a cada ratio dB", () => {
    expect(saidaDoCompressor(-8, -20, 4)).toBe(-17);
    expect(reducaoDb(-8, -20, 4)).toBe(9);
  });
  it("ratio infinito trava no limiar (limitador)", () => {
    expect(saidaDoCompressor(0, -10, Infinity)).toBe(-10);
  });
  it("ganho de saída soma", () => {
    expect(saidaDoCompressor(-30, -20, 2, 3)).toBe(-27);
  });
  it("lê a razão da mesa", () => {
    expect(ratioDaMesa(100)).toBe(1);
    expect(ratioDaMesa(400)).toBe(4);
    expect(ratioDaMesa(6000)).toBe(Infinity);
  });
  it("gera 81 pontos (−80 a 0 dB, faixa do 1.0.3)", () => expect(pontosDaCurva(-20, 4)).toHaveLength(81));
});
