
import { describe, expect, it } from "vitest";
import { posDoDb, zonaDoNivel } from "./medidores";

describe("zonas do medidor", () => {
  it("normal, atenção e perigo nos limites de −12 e 0 dB", () => {
    expect(zonaDoNivel(posDoDb(-20))).toBe("normal");
    expect(zonaDoNivel(posDoDb(-6))).toBe("atencao");
    expect(zonaDoNivel(posDoDb(3))).toBe("perigo");
    expect(zonaDoNivel(0)).toBe("normal");
  });
});
