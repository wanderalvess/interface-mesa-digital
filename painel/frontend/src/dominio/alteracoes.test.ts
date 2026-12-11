import { describe, expect, it } from "vitest";
import { alteracoesParaCsv, diaDe, filtrarAlteracoes, nomeDoArquivoCsv, pessoasDe } from "./alteracoes";

const t = (dia: number, hora: number) => new Date(2026, 11, dia, hora, 30).getTime();
const lista = [
  { t: t(10, 19), quem: "Maria", acao: "CH 3 mutado" },
  { t: t(11, 9), quem: "Ana", acao: "CH 1 volume −10,0 dB" },
  { t: t(11, 10), quem: "Maria", acao: 'Cena "Culto" carregada' },
];

describe("registro de alterações", () => {
  it("dia no fuso do aparelho", () => {
    expect(diaDe(t(11, 23))).toBe("2026-12-11");
    expect(diaDe(new Date(2026, 0, 5, 0, 1).getTime())).toBe("2026-01-05");
  });
  it("lista as pessoas sem repetir, em ordem", () => {
    expect(pessoasDe(lista)).toEqual(["Ana", "Maria"]);
  });
  it("filtra por pessoa, por dia e pelos dois", () => {
    expect(filtrarAlteracoes(lista, "", "")).toHaveLength(3);
    expect(filtrarAlteracoes(lista, "Maria", "").map((r) => r.acao)).toEqual(["CH 3 mutado", 'Cena "Culto" carregada']);
    expect(filtrarAlteracoes(lista, "", "2026-12-11")).toHaveLength(2);
    expect(filtrarAlteracoes(lista, "Maria", "2026-12-11")).toHaveLength(1);
    expect(filtrarAlteracoes(lista, "Zé", "")).toEqual([]);
  });
  it("gera CSV com aspas dobradas e sem deixar fórmula passar", () => {
    const csv = alteracoesParaCsv([lista[2]!, { t: t(11, 11), quem: "=SOMA(A1)", acao: "x;y" }]);
    const linhas = csv.replace("﻿", "").trim().split("\r\n");
    expect(linhas[0]).toBe("Quando;Quem;O que");
    expect(linhas[1]).toContain('"Maria";"Cena ""Culto"" carregada"');
    expect(linhas[2]).toContain(`"'=SOMA(A1)";"x;y"`);
    expect(csv.startsWith("﻿")).toBe(true);
  });
  it("nome do arquivo leva o dia", () => {
    expect(nomeDoArquivoCsv(t(11, 9))).toBe("registro-de-alteracoes-2026-12-11.csv");
  });
});
