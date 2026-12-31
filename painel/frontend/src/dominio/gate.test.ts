import { describe, expect, it } from "vitest";
import { andarGate, depoisDoGate, pontosDoGate, portaAberta, escalaDeTempo } from "./gate";

const T = { ataque: 10, espera: 100, decaimento: 200 };

describe("curva do gate", () => {
  it("fecha abaixo do limiar e deixa passar igual a partir dele", () => {
    expect(pontosDoGate(-40)).toEqual([{ x: -80, y: -80 }, { x: -40, y: -80 }, { x: -40, y: -40 }, { x: 0, y: 0 }]);
  });
});

describe("gate no tempo", () => {
  it("som acima do limiar abre no tempo do ataque", () => {
    const meio = andarGate({ ganhoDb: -80, esperaMs: 0 }, -20, -40, T, 5);
    expect(meio.ganhoDb).toBe(-40);
    expect(andarGate(meio, -20, -40, T, 5).ganhoDb).toBe(0);
  });

  it("som abaixo do limiar: segura a espera inteira e só depois fecha no decaimento", () => {
    let p = andarGate(portaAberta(), -20, -40, T, 10);
    p = andarGate(p, -60, -40, T, 100);
    expect(p.ganhoDb).toBe(0);
    p = andarGate(p, -60, -40, T, 100);
    expect(p.ganhoDb).toBe(-40);
    p = andarGate(p, -60, -40, T, 100);
    expect(p.ganhoDb).toBe(-80);
  });

  it("um passo maior que a espera usa a sobra para fechar", () => {
    expect(andarGate({ ganhoDb: 0, esperaMs: 50 }, -60, -40, T, 150).ganhoDb).toBe(-40);
  });

  it("no limite mínimo o gate nunca fecha, e fechado é silêncio", () => {
    expect(andarGate(portaAberta(), -80, -80, T, 5000).ganhoDb).toBe(0);
    expect(depoisDoGate(-20, -80)).toBe(-80);
  });
});

describe("controle de tempo do gate", () => {
  it.each([[5, 5000], [0, 2000]])("%i a %i ms: chega nos dois fins e todo passo muda o valor", (min, max) => {
    const e = escalaDeTempo(min, max);
    expect(e.paraMesa(0)).toBe(min);
    expect(e.paraMesa(e.max)).toBe(max);
    let v = min;
    // seta do teclado: o navegador encaixa a posição no passo de 10 antes de somar
    for (let i = 0; i < 200 && v < max; i++) {
      const p = Math.min(e.max, Math.round(e.daMesa(v) / 10) * 10 + 10);
      const novo = e.paraMesa(p);
      expect(novo).toBeGreaterThan(v);
      v = novo;
    }
    expect(v).toBe(max);
  });

  it("no meio do curso está em um quarto da faixa: sobra espaço para os tempos curtos", () => {
    expect(escalaDeTempo(0, 2000).paraMesa(500)).toBe(500);
  });
});
