import { cleanup, render, screen, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ID_LIMPAR_SOLO, ID_MODO_SOLO, fontesFone } from "../dominio/ids";
import { modoDireto } from "../estado/modoDireto";
import { podeAbrir } from "../estado/roteador";
import { idPermitido, infoDe, validarParametro } from "../mesaDireta/quadros";
import { limparEstado, logarComo, mesaLida } from "../testes/util";
import { Configuracoes } from "./Configuracoes";

beforeEach(() => {
  limparEstado();
  mesaLida();
  localStorage.clear();
  modoDireto.value = true;
  logarComo("admin");
});
afterEach(() => {
  cleanup();
  modoDireto.value = false;
});

describe("Fone e solo no app (modo direto)", () => {
  it("a tela Sistema não existe no app, mas Configurações (administrador) abre o Fone e solo", async () => {
    expect(podeAbrir("sistema")).toBe(false);
    expect(podeAbrir("config")).toBe(true);
    render(<Configuracoes />);
    expect(screen.getByRole("heading", { name: "Fone e solo", level: 2 })).toBeTruthy();
    await userEvent.setup().click(screen.getByRole("button", { name: "Abrir Fone e solo" }));
    expect(screen.getByRole("dialog", { name: "Fone e solo" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Limpar todos os solos" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: /Vários juntos/ })).toBeTruthy();
    await userEvent.setup().click(within(screen.getByRole("dialog", { name: "Fone e solo" })).getAllByRole("button", { name: "Fechar" }).at(-1)!);
    expect(screen.queryByRole("dialog", { name: "Fone e solo" })).toBeNull();
  });

  it("operador comum não alcança Configurações, logo nem o Fone e solo", () => {
    logarComo("operador");
    expect(podeAbrir("config")).toBe(false);
  });

  it("o cliente direto aceita escrever o modo, o limpar e o PRE/POST de todas as fontes", () => {
    expect(idPermitido(ID_MODO_SOLO)).toBe(true);
    expect(idPermitido(ID_LIMPAR_SOLO)).toBe(true);
    expect(() => validarParametro(ID_MODO_SOLO, 1)).not.toThrow();
    expect(() => validarParametro(ID_LIMPAR_SOLO, 1)).not.toThrow();
    for (const f of fontesFone()) {
      for (const id of f.ids) {
        expect(infoDe(id)?.somenteLeitura, f.rotulo).toBe(false);
        expect(() => validarParametro(id, 0), f.rotulo).not.toThrow();
      }
    }
  });
});
