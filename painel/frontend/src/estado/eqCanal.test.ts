import { afterEach, describe, expect, it } from "vitest";
import { idCanal } from "../dominio/ids";
import { limparEstado } from "../testes/util";
import { hpDoCanal, hpGuardadoDoCanal, hpParaMesa } from "./eqCanal";
import { valorDe } from "./mesa";

afterEach(() => limparEstado());

describe("corta-graves (HP) do canal", () => {
  it("ligado: vale a frequência que a mesa informou", () => {
    valorDe(idCanal(1, "hp_freq")).value = 0x006c;
    expect(hpDoCanal(1)).toBe(108);
    expect(hpGuardadoDoCanal(1)).toBe(108);
  });

  it("bit 15 ligado = filtro desligado: não corta nada, mas a frequência guardada continua conhecida", () => {
    valorDe(idCanal(1, "hp_freq")).value = 0x80c4; // valor lido na mesa com o HP desligado (196 Hz guardado)
    expect(hpDoCanal(1)).toBe(20);
    expect(hpGuardadoDoCanal(1)).toBe(196);
  });

  it("sem leitura da mesa: sem corta-graves", () => {
    expect(hpDoCanal(2)).toBe(20);
    expect(hpGuardadoDoCanal(2)).toBeUndefined();
  });

  it("escrita: ligado manda só a frequência; desligado liga o bit 15; a faixa é 20 a 400 Hz", () => {
    expect(hpParaMesa(100, true)).toBe(100);
    expect(hpParaMesa(196, false)).toBe(0x80c4);
    expect(hpParaMesa(5, true)).toBe(20);
    expect(hpParaMesa(5000, true)).toBe(400);
    expect(hpParaMesa(5000, false)).toBe(0x8000 | 400);
  });
});
