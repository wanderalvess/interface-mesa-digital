
import { describe, expect, it } from "vitest";
import { nivelDaFonte, posDoDb, zonaDoNivel } from "./medidores";

describe("zonas do medidor", () => {
  it("normal, atenção e perigo nos limites de −12 e 0 dB", () => {
    expect(zonaDoNivel(posDoDb(-20))).toBe("normal");
    expect(zonaDoNivel(posDoDb(-6))).toBe("atencao");
    expect(zonaDoNivel(posDoDb(3))).toBe("perigo");
    expect(zonaDoNivel(0)).toBe("normal");
  });
});

describe("nível das fontes dos AUX", () => {
  it("aux1..aux8 leem o grupo aux; sem a chave, zero", () => {
    const msg = { tipo: "medidores", canais: { "1": 0.5 }, aux: { "3": 0.4, "8": 2 } };
    expect(nivelDaFonte(msg, "aux3")).toBe(0.4);
    expect(nivelDaFonte(msg, "aux8")).toBe(1);
    expect(nivelDaFonte(msg, "aux1")).toBe(0);
    expect(nivelDaFonte({ tipo: "medidores", canais: {} }, "aux2")).toBe(0);
    expect(nivelDaFonte(msg, "1")).toBe(0.5);
    const m2 = { tipo: "medidores", master: [0.3, 0.7] };
    expect(nivelDaFonte(m2, "master_l")).toBe(0.3);
    expect(nivelDaFonte(m2, "master_r")).toBe(0.7);
    expect(nivelDaFonte({ tipo: "medidores" }, "master_r")).toBe(0);
  });
});
