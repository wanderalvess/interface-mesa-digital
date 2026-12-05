import { describe, expect, it } from "vitest";
import { normalizarDensidade, normalizarModo } from "./interface";

describe("interface: valores guardados", () => {
  it("valor desconhecido volta ao padrão", () => {
    expect(normalizarDensidade("toque")).toBe("toque");
    expect(normalizarDensidade("enorme")).toBe("auto");
    expect(normalizarDensidade(null)).toBe("auto");
    expect(normalizarModo("palco")).toBe("palco");
    expect(normalizarModo("x")).toBe("normal");
    expect(normalizarModo(undefined)).toBe("normal");
  });
});
