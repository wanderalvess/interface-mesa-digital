import { describe, expect, it } from "vitest";
import { PIN_MAX, acrescentarDigito, apagarUltimo, pinCompleto, somenteDigitos } from "./pin";

describe("pin", () => {
  it("acrescenta dígitos até o limite e ignora o resto", () => {
    let pin = "";
    for (const d of "123456789") pin = acrescentarDigito(pin, d);
    expect(pin).toBe("123456");
    expect(pin).toHaveLength(PIN_MAX);
    expect(acrescentarDigito("12", "a")).toBe("12");
    expect(acrescentarDigito("12", "")).toBe("12");
    expect(acrescentarDigito("12", "34")).toBe("12");
  });

  it("apaga o último dígito (e não quebra no vazio)", () => {
    expect(apagarUltimo("1234")).toBe("123");
    expect(apagarUltimo("")).toBe("");
  });

  it("pin completo tem de 4 a 6 dígitos", () => {
    expect(["", "123", "1234", "12345", "123456"].map(pinCompleto)).toEqual([false, false, true, true, true]);
    expect(pinCompleto("12a4")).toBe(false);
  });

  it("colar texto: só dígitos, no máximo 6", () => {
    expect(somenteDigitos(" 12-34 56 78 ")).toBe("123456");
    expect(somenteDigitos("abc")).toBe("");
  });
});
