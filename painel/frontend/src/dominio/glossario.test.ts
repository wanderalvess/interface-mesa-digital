import { describe, expect, it } from "vitest";
import { filtrarGlossario, GLOSSARIO } from "./glossario";

describe("glossário", () => {
  it("explica o RTA", () => {
    const termos = GLOSSARIO.flatMap((g) => g.termos);
    expect(termos.some((t) => t.termo === "RTA")).toBe(true);
  });

  it("busca sem acento nem maiúscula e acha por sinônimo", () => {
    const r = filtrarGlossario("FEEDBACK").flatMap((g) => g.termos.map((t) => t.termo));
    expect(r).toContain("Microfonia");
    expect(filtrarGlossario("reverberacao").flatMap((g) => g.termos.map((t) => t.termo))).toContain("RT60");
  });

  it("busca vazia devolve tudo e sem resultado devolve nada", () => {
    expect(filtrarGlossario("  ")).toEqual(GLOSSARIO);
    expect(filtrarGlossario("zzzxxx")).toEqual([]);
  });
});
