import { describe, expect, it } from "vitest";
import { matrizQr } from "./qr";

describe("matrizQr", () => {
  it("gera uma matriz quadrada com os 3 marcadores de canto", () => {
    const m = matrizQr("http://192.168.1.20:8000")!;
    expect(m.length).toBeGreaterThanOrEqual(21);
    expect(m.every((l) => l.length === m.length)).toBe(true);
    const n = m.length;
    // canto de cada marcador de posição é escuro; o canto livre (inferior direito) não é obrigatório
    expect([m[0]![0], m[0]![n - 1], m[n - 1]![0]]).toEqual([true, true, true]);
  });
  it("mesmo texto, mesma matriz; texto diferente, matriz diferente", () => {
    expect(matrizQr("a")).toEqual(matrizQr("a"));
    expect(matrizQr("http://a.b:1")).not.toEqual(matrizQr("http://a.b:2"));
  });
  it("texto vazio ou enorme não quebra", () => {
    expect(matrizQr("")).toBeNull();
    expect(matrizQr("x".repeat(5000))).toBeNull();
  });
});
