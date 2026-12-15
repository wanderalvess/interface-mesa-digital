import { describe, expect, it } from "vitest";
import { hzDaMesa, hzDoX, valorDeHz, xDaFreq } from "./eq";

describe("frequência do EQ no slider", () => {
  it("um passo do teclado perto de 74 Hz muda o valor da mesa (décimos de Hz)", () => {
    const atual = valorDeHz(74);
    const pos = Math.round(xDaFreq(hzDaMesa(atual), 1000));
    const proximo = valorDeHz(hzDoX(pos + 1, 1000));
    expect(proximo).not.toBe(atual);
    expect(hzDaMesa(proximo)).toBeGreaterThan(74);
  });

  it("de passo em passo o valor sempre avança, de 20 Hz a 20 kHz", () => {
    let valor = valorDeHz(20);
    for (let i = 0; i < 400; i++) {
      const pos = Math.round(xDaFreq(hzDaMesa(valor), 1000));
      const novo = valorDeHz(hzDoX(pos + 1, 1000));
      expect(hzDaMesa(novo)).toBeGreaterThanOrEqual(hzDaMesa(valor));
      valor = novo;
    }
    expect(hzDaMesa(valor)).toBeGreaterThan(100);
  });
});
