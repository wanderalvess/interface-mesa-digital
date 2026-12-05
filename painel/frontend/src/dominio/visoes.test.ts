import { describe, expect, it } from "vitest";
import { alternarCanal, canaisDaVisao, lerVisoes, nomePadrao } from "./visoes";

describe("visões do mixer", () => {
  it("nunca mostra canal que o perfil não vê e mantém a ordem escolhida", () => {
    expect(canaisDaVisao({ id: "a", nome: "x", canais: [5, 2, 9, 1] }, [1, 2, 5])).toEqual([5, 2, 1]);
  });
  it("alternarCanal entra no fim e sai sem bagunçar", () => {
    expect(alternarCanal([3, 1], 7)).toEqual([3, 1, 7]);
    expect(alternarCanal([3, 1, 7], 1)).toEqual([3, 7]);
  });
  it("lerVisoes ignora lixo e repetidos", () => {
    expect(lerVisoes(null)).toEqual([]);
    expect(lerVisoes("não é json")).toEqual([]);
    expect(lerVisoes('{"a":1}')).toEqual([]);
    const v = lerVisoes(JSON.stringify([{ id: "a", nome: " Bateria ", canais: [1, 1, 25, 0, 2.5, 3] }, { id: "a", nome: "dup", canais: [] }, { id: 9 }]));
    expect(v).toEqual([{ id: "a", nome: "Bateria", canais: [1, 3] }]);
  });
  it("nomePadrao pula os usados", () => {
    expect(nomePadrao([])).toBe("Visão 1");
    expect(nomePadrao([{ id: "a", nome: "visão 1", canais: [] }])).toBe("Visão 2");
  });
});
