import { describe, expect, it } from "vitest";
import { dbParaEnvio, dbParaFader, descreverPasso, lerDb, macroDeJson, macroParaJson, problemaDaMacro } from "./macros";

const c = (n: number) => `CH ${n}`;
const a = (n: number) => `AUX ${n}`;

describe("macros", () => {
  it("converte dB em valor da mesa", () => {
    expect(dbParaFader(0)).toBe(1200);
    expect(dbParaFader(-10)).toBe(1100);
    expect(dbParaFader(99)).toBe(1300);
    expect(dbParaFader(-500)).toBe(0);
    expect(dbParaEnvio(5)).toBe(1200);
  });
  it("lê dB com vírgula e sinal tipográfico", () => {
    expect(lerDb("−10,5")).toBe(-10.5);
    expect(lerDb("")).toBeNull();
    expect(lerDb("abc")).toBeNull();
  });
  it("descreve os passos", () => {
    expect(descreverPasso({ tipo: "mute", canal: 3, ligado: true }, c, a)).toBe("Mutar CH 3");
    expect(descreverPasso({ tipo: "fader", canal: 1, valor: 1100 }, c, a)).toContain("−10,0 dB");
    expect(descreverPasso({ tipo: "mute_group", grupo: 2, ligado: false }, c, a)).toBe("Desativar grupo de mute 2");
  });
  it("confere nome e passos", () => {
    expect(problemaDaMacro({ nome: " ", descricao: "", passos: [] })).toMatch(/nome/);
    expect(problemaDaMacro({ nome: "x", descricao: "", passos: [] })).toMatch(/passo/);
    expect(problemaDaMacro({ nome: "x", descricao: "", passos: [{ tipo: "silenciar_tudo" }] })).toBe("");
  });
  it("vai e volta em JSON", () => {
    const m = { id: "macro1", nome: "A", descricao: "d", passos: [{ tipo: "silenciar_tudo" as const }] };
    expect(macroDeJson(macroParaJson(m))).toEqual({ nome: "A", descricao: "d", passos: m.passos });
    expect(macroDeJson("{")).toBeNull();
  });
});

describe("passo de cena", () => {
  it("fica sempre em primeiro e só a última escolhida vale", async () => {
    const { comCenaPrimeiro, descreverPasso } = await import("./macros");
    const mute = { tipo: "mute" as const, canal: 1, ligado: true };
    const r = comCenaPrimeiro([mute, { tipo: "cena", cena: "Ensaio" }, { tipo: "cena", cena: "Culto" }]);
    expect(r).toEqual([{ tipo: "cena", cena: "Culto" }, mute]);
    expect(comCenaPrimeiro([mute])).toEqual([mute]);
    expect(descreverPasso(r[0]!, String, String)).toBe('Carregar a cena "Culto"');
  });
});
