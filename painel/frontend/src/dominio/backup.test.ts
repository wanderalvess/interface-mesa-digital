import { describe, expect, it } from "vitest";
import { escolhasIniciais, paraConsulta, resumoDeApagados, resumoRestaurado, type PreviaBackup } from "./backup";

const previa: PreviaBackup = {
  criado_em: "2026-12-05T10:30:00",
  versao_painel: "1.7.0",
  fora: "PIN e senhas",
  itens: [
    { id: "cenas", rotulo: "Cenas", descricao: "", no_arquivo: 3, no_painel: 5, erros: [] },
    { id: "presets", rotulo: "Presets", descricao: "", no_arquivo: 0, no_painel: 2, erros: [] },
    { id: "nomes", rotulo: "Nomes", descricao: "", no_arquivo: 4, no_painel: 4, erros: ["nomes: '99' inválido"] },
  ],
};

describe("escolhas iniciais", () => {
  it("marca só o que tem conteúdo e não tem erro, sempre em somar", () => {
    const e = escolhasIniciais(previa);
    expect(e.cenas).toEqual({ marcado: true, modo: "somar" });
    expect(e.presets?.marcado).toBe(false);
    expect(e.nomes?.marcado).toBe(false);
  });
});

describe("consulta para a API", () => {
  it("lista só marcados e sem erro, com o modo de cada um", () => {
    const e = escolhasIniciais(previa);
    expect(paraConsulta(previa, e)).toBe("cenas:somar");
    e.cenas = { marcado: true, modo: "substituir" };
    e.nomes = { marcado: true, modo: "somar" }; // tem erro: nunca vai
    expect(paraConsulta(previa, e)).toBe("cenas:substituir");
  });
  it("nada marcado dá texto vazio", () => {
    expect(paraConsulta(previa, { cenas: { marcado: false, modo: "somar" } })).toBe("");
  });
});

describe("aviso de substituição", () => {
  it("conta quantos itens e quantas coisas existentes seriam apagadas", () => {
    const e = escolhasIniciais(previa);
    expect(resumoDeApagados(previa, e)).toEqual({ itens: 0, existentes: 0 });
    e.cenas = { marcado: true, modo: "substituir" };
    expect(resumoDeApagados(previa, e)).toEqual({ itens: 1, existentes: 5 });
  });
});

describe("resumo", () => {
  it("usa o rótulo e cai para o id", () => {
    expect(resumoRestaurado({ cenas: 2, x: 1 }, { cenas: "Cenas" })).toBe("Cenas: 2 · x: 1");
    expect(resumoRestaurado({}, {})).toBe("Nada novo para gravar.");
  });
});
