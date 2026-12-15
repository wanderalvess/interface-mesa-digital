import { afterEach, describe, expect, it } from "vitest";
import { idCanal } from "../dominio/ids";
import { limparEstado } from "../testes/util";
import { HP_DESLIGADO, hpDoCanal, hpLigadoDoCanal, hpParaLigar, hpParaMesa, hpSemLeitura, lembrarHp } from "./eqCanal";
import { valorDe } from "./mesa";

afterEach(() => limparEstado());

describe("corta-graves (HP) do canal", () => {
  it("ligado: vale a frequência que a mesa informou", () => {
    valorDe(idCanal(1, "hp_freq")).value = 108;
    expect(hpDoCanal(1)).toBe(108);
    expect(hpLigadoDoCanal(1)).toBe(true);
  });

  it("abaixo de 100 Hz a mesa guarda bit 15 + décimos de hertz (25 Hz = 0x80fa) e o filtro está ligado", () => {
    valorDe(idCanal(1, "hp_freq")).value = 0x8000 | 250;
    expect(hpDoCanal(1)).toBe(25);
    expect(hpLigadoDoCanal(1)).toBe(true);
  });

  it("32964 (19,6 Hz, o valor de fábrica) é filtro desligado: não corta nada", () => {
    valorDe(idCanal(1, "hp_freq")).value = HP_DESLIGADO;
    expect(HP_DESLIGADO).toBe(32964);
    expect(hpDoCanal(1)).toBe(20);
    expect(hpLigadoDoCanal(1)).toBe(false);
  });

  it("sem leitura da mesa: sem corta-graves e sem leitura", () => {
    expect(hpDoCanal(2)).toBe(20);
    expect(hpSemLeitura(2)).toBe(true);
  });

  it("escrita: a frequência vai no formato da mesa e a faixa é 20 a 400 Hz", () => {
    expect(hpParaMesa(100)).toBe(100);
    expect(hpParaMesa(80)).toBe(0x8000 | 800);
    expect(hpParaMesa(5)).toBe(0x8000 | 200);
    expect(hpParaMesa(5000)).toBe(400);
  });

  it("religar volta à última frequência usada (100 Hz se nenhuma)", () => {
    expect(hpParaLigar(3)).toBe(100);
    lembrarHp(3, 120);
    expect(hpParaLigar(3)).toBe(120);
  });
});
