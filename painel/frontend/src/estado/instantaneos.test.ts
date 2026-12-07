import { beforeEach, describe, expect, it } from "vitest";
import { idCanal } from "../dominio/ids";
import { contarMudancas, deArquivo, idRepoe, paraArquivo, tirarFoto } from "./instantaneos";
import { valorDe } from "./mesa";

describe("configurações guardadas", () => {
  beforeEach(() => {
    valorDe(idCanal(1, "fader")).value = 900;
    valorDe(idCanal(1, "48v")).value = 1;
  });

  it("nunca guarda 48 V e guarda o fader", () => {
    const f = tirarFoto("Culto");
    expect(f.valores[String(idCanal(1, "48v"))]).toBeUndefined();
    expect(f.valores[String(idCanal(1, "fader"))]).toBe(900);
    expect(idRepoe(idCanal(1, "48v"))).toBe(false);
  });

  it("vai e volta por arquivo e conta só o que muda", () => {
    const f = tirarFoto("Culto");
    const volta = deArquivo(paraArquivo(f));
    expect(volta.valores).toEqual(f.valores);
    expect(contarMudancas(volta)).toBe(0);
    valorDe(idCanal(1, "fader")).value = 500;
    expect(contarMudancas(volta)).toBe(1);
  });

  it("recusa arquivo que não é uma configuração", () => {
    expect(() => deArquivo("{}")).toThrow();
    expect(() => deArquivo("lixo")).toThrow();
  });
});
