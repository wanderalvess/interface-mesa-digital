import { describe, expect, it } from "vitest";
import { idRoteEntrada, idRoteSaida } from "./ids";
import { linhas, palavraLiberada, planejarFabrica, planejarTroca, repetidos, resumoDaTroca, valorValido } from "./roteamento";

const identidade = () => {
  const m = new Map<number, number>();
  for (let c = 1; c <= 24; c++) m.set(idRoteEntrada(c), c);
  for (let a = 1; a <= 8; a++) m.set(idRoteSaida(a), a);
  return m;
};
const leitor = (m: Map<number, number>) => (id: number) => m.get(id);

describe("Roteamento: IDs confirmados na mesa (PROTOCOLO.md, 2026-12-15)", () => {
  it("INPUT começa em 0x0B2F e OUTPUT em 0x0B49", () => {
    expect(idRoteEntrada(1)).toBe(0x0b2f);
    expect(idRoteEntrada(24)).toBe(0x0b2f + 23);
    expect(idRoteSaida(1)).toBe(0x0b49);
    expect(idRoteSaida(8)).toBe(0x0b49 + 7);
  });
});

describe("Roteamento: leitura", () => {
  it("de fábrica ninguém aparece como mudado", () => {
    expect(linhas("entrada", leitor(identidade())).some((l) => l.mudou)).toBe(false);
    expect(linhas("saida", leitor(identidade())).some((l) => l.mudou)).toBe(false);
  });
  it("sem leitura não inventa valor nem diz que mudou", () => {
    const l = linhas("entrada", () => undefined);
    expect(l).toHaveLength(24);
    expect(l.every((x) => x.valor === undefined && !x.mudou)).toBe(true);
  });
  it("detecta o que saiu da fábrica", () => {
    const m = identidade();
    m.set(idRoteEntrada(1), 2);
    m.set(idRoteEntrada(2), 0);
    const mudados = linhas("entrada", leitor(m)).filter((l) => l.mudou).map((l) => l.posicao);
    expect(mudados).toEqual([1, 2]);
  });
});

describe("Roteamento: trocas iguais ao app original", () => {
  it("INPUT: físico 2 no lógico CH1 grava CH1=2 e zera quem tinha o 2 (CH2)", () => {
    expect(planejarTroca("entrada", 1, 2, leitor(identidade()))).toEqual([
      [0x0b2f, 2],
      [0x0b30, 0],
    ]);
  });
  it("OUTPUT: lógico AUX1 na saída física 2 grava física2=1 e zera a física 1", () => {
    expect(planejarTroca("saida", 2, 1, leitor(identidade()))).toEqual([
      [0x0b4a, 1],
      [0x0b49, 0],
    ]);
  });
  it("voltar à fábrica: CH1→1 e depois CH2→2 devolvem a identidade", () => {
    const m = identidade();
    for (const [id, v] of planejarTroca("entrada", 1, 2, leitor(m))) m.set(id, v);
    for (const [id, v] of planejarTroca("entrada", 1, 1, leitor(m))) m.set(id, v);
    for (const [id, v] of planejarTroca("entrada", 2, 2, leitor(m))) m.set(id, v);
    expect(m).toEqual(identidade());
  });
  it("escolher 'nenhum' só zera aquela posição", () => {
    expect(planejarTroca("entrada", 5, 0, leitor(identidade()))).toEqual([[idRoteEntrada(5), 0]]);
  });
  it("trocar para o valor que já está não escreve nada", () => {
    expect(planejarTroca("entrada", 3, 3, leitor(identidade()))).toEqual([]);
  });
  it("valor ou posição fora da faixa: nada é escrito", () => {
    expect(planejarTroca("entrada", 1, 25, leitor(identidade()))).toEqual([]);
    expect(planejarTroca("saida", 1, 9, leitor(identidade()))).toEqual([]);
    expect(planejarTroca("entrada", 0, 1, leitor(identidade()))).toEqual([]);
    expect(planejarTroca("saida", 9, 1, leitor(identidade()))).toEqual([]);
    expect(planejarTroca("entrada", 1, -1, leitor(identidade()))).toEqual([]);
    expect(planejarTroca("entrada", 1, 1.5, leitor(identidade()))).toEqual([]);
  });
  it("valorValido respeita o tamanho de cada tabela", () => {
    expect(valorValido("entrada", 24)).toBe(true);
    expect(valorValido("saida", 24)).toBe(false);
    expect(valorValido("saida", 8)).toBe(true);
  });
});

describe("Roteamento: voltar à fábrica", () => {
  it("só escreve o que está diferente", () => {
    const m = identidade();
    m.set(idRoteEntrada(1), 2);
    m.set(idRoteEntrada(2), 1);
    expect(planejarFabrica("entrada", leitor(m))).toEqual([
      [idRoteEntrada(1), 1],
      [idRoteEntrada(2), 2],
    ]);
    expect(planejarFabrica("saida", leitor(m))).toEqual([]);
  });
  it("sem leitura não escreve nada", () => {
    expect(planejarFabrica("entrada", () => undefined)).toEqual([]);
  });
});

describe("Roteamento: avisos e trava", () => {
  it("acha valores repetidos", () => {
    const m = identidade();
    m.set(idRoteEntrada(2), 1);
    expect(repetidos("entrada", leitor(m))).toEqual([1]);
    expect(repetidos("entrada", leitor(identidade()))).toEqual([]);
  });
  it("zeros repetidos não são problema", () => {
    const m = identidade();
    m.set(idRoteEntrada(1), 0);
    m.set(idRoteEntrada(2), 0);
    expect(repetidos("entrada", leitor(m))).toEqual([]);
  });
  it("só a palavra SIM libera (sem diferenciar maiúscula nem espaço)", () => {
    expect(palavraLiberada("SIM")).toBe(true);
    expect(palavraLiberada(" sim ")).toBe(true);
    expect(palavraLiberada("S")).toBe(false);
    expect(palavraLiberada("sim, pode")).toBe(false);
    expect(palavraLiberada("")).toBe(false);
  });
  it("resumo em português claro", () => {
    expect(resumoDaTroca("entrada", 1, 2)).toBe("CH 1 passa a vir do conector 2");
    expect(resumoDaTroca("entrada", 1, 0)).toBe("CH 1 sem entrada");
    expect(resumoDaTroca("saida", 2, 1)).toBe("Saída física 2 passa a levar o AUX 1");
    expect(resumoDaTroca("saida", 2, 0)).toBe("Saída física 2 sem sinal");
  });
});
