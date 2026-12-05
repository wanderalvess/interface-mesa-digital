import { describe, expect, it } from "vitest";
import { comVisual, corDoCanal, ICONES, infoDoIcone } from "./visualCanal";

describe("visual do canal", () => {
  it("a cor escolhida vale mais que a da família", () => {
    expect(corDoCanal({ icone: "voz", cor: "#112233" })).toBe("#112233");
    expect(corDoCanal({ icone: "bateria" })).toBe("#ef6a6a");
    expect(corDoCanal({})).toBeUndefined();
    expect(corDoCanal(undefined)).toBeUndefined();
  });
  it("comVisual troca, mantém os outros e apaga o vazio", () => {
    const a = comVisual({}, 3, { icone: "voz" });
    expect(a).toEqual({ "3": { icone: "voz" } });
    expect(comVisual(a, 4, { cor: "#aabbcc" })).toEqual({ "3": { icone: "voz" }, "4": { cor: "#aabbcc" } });
    expect(comVisual(a, 3, {})).toEqual({});
    expect(a).toEqual({ "3": { icone: "voz" } });
  });
  it("tem 16 ícones únicos", () => {
    expect(new Set(ICONES.map((i) => i.id)).size).toBe(16);
    expect(infoDoIcone("bumbo")?.rotulo).toBe("Bumbo");
  });
});
