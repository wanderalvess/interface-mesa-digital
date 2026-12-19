import { cleanup, render, screen, waitFor } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.hoisted(() => vi.fn<(mensagem: unknown) => boolean>(() => true));
vi.mock("../../estado/controlador", () => ({ enviar: (mensagem: unknown) => enviarFalso(mensagem), conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" }));

import { ID_LIMPAR_SOLO, ID_MODO_SOLO, fontesFone } from "../../dominio/ids";
import { reiniciarComandos } from "../../estado/comandos";
import { valorDe } from "../../estado/mesa";
import { limparEstado, logarComo, mesaLida } from "../../testes/util";
import { ModalFone } from "./Fone";

const fonte = (rotulo: string) => fontesFone().find((f) => f.rotulo === rotulo)!;
const escritas = () => enviarFalso.mock.calls.map((c) => c[0] as { tipo: string; id: number; valor: number; pre?: number }).filter((m) => m.tipo === "definir");

beforeEach(() => {
  limparEstado();
  reiniciarComandos();
  enviarFalso.mockClear();
  mesaLida();
  for (const f of fontesFone()) f.ids.forEach((id) => (valorDe(id).value = 0)); // tudo em POST e sem solo
  valorDe(ID_MODO_SOLO).value = 0;
  logarComo("admin");
});
afterEach(() => cleanup());

describe("Fone e solo (firmware 1.0.3)", () => {
  it("lista as fontes do PHONES com os IDs conferidos no app oficial", () => {
    const f = fontesFone();
    expect(f).toHaveLength(24 + 8 + 2 + 1 + 2); // CH1..24, AUX1..8, FX1 e FX2, DIGI, MAIN L e R
    expect(fonte("CH 1").ids).toEqual([0x0057, 0x0058]);
    expect(fonte("AUX 1").ids).toEqual([0x0698, 0x0699]);
    expect(fonte("FX 1").ids).toEqual([0x0b5f, 0x0b60]);
    expect(fonte("FX 2").ids).toEqual([0x0b8c, 0x0b8d]);
    expect(fonte("DIGI").ids).toEqual([0x0627, 0x0666]); // L no primeiro, R no segundo
    expect(fonte("MAIN L").ids).toEqual([0x0a00]);
    expect(fonte("MAIN R").ids).toEqual([0x0a6e]);
  });

  it("mostra PRE ou POST pelo bit 15 e troca só esse bit, nos IDs da fonte", async () => {
    valorDe(fonte("CH 3").ids[0]!).value = 0x8000; // PRE
    valorDe(fonte("CH 3").ids[1]!).value = 0x8000;
    valorDe(fonte("AUX 1").ids[0]!).value = 0x8000 | 1200; // PRE com solo ligado
    render(<ModalFone aoFechar={() => {}} />);
    expect(screen.getByRole("button", { name: "CH 3: PRE" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "CH 1: POST" }).getAttribute("aria-pressed")).toBe("false");

    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "CH 1: POST" }));
    expect(escritas()).toEqual(
      expect.arrayContaining([
        { tipo: "definir", id: 0x0057, valor: 0, pre: 1 },
        { tipo: "definir", id: 0x0058, valor: 0, pre: 1 },
      ]),
    );
    await u.click(screen.getByRole("button", { name: "AUX 1: PRE" }));
    expect(escritas()).toEqual(expect.arrayContaining([{ tipo: "definir", id: 0x0698, valor: 1200, pre: 0 }])); // o solo (1200) é mantido
    await u.click(screen.getByRole("button", { name: "MAIN R: POST" }));
    expect(escritas().filter((m) => m.id === 0x0a6e || m.id === 0x0a6d)).toEqual([{ tipo: "definir", id: 0x0a6e, valor: 0, pre: 1 }]);
  });

  it("Todas: PRE e POST mexem em todas as fontes", async () => {
    render(<ModalFone aoFechar={() => {}} />);
    await userEvent.setup().click(screen.getByRole("group", { name: "Todas as fontes de uma vez" }).querySelectorAll("button")[0]!);
    const ids = new Set(escritas().filter((m) => m.pre === 1).map((m) => m.id));
    for (const f of fontesFone()) f.ids.forEach((id) => expect(ids.has(id)).toBe(true));
  });

  it("modo de solo: Um por vez (0) e Vários juntos (1)", async () => {
    render(<ModalFone aoFechar={() => {}} />);
    expect(screen.getByRole("radio", { name: /^Um por vez/ }).getAttribute("aria-checked")).toBe("true");
    await userEvent.setup().click(screen.getByRole("radio", { name: /^Vários juntos/ }));
    expect(escritas()).toContainEqual({ tipo: "definir", id: ID_MODO_SOLO, valor: 1 });
  });

  it("Limpar todos os solos só aparece ativo com solo ligado, lista quais e grava o comando", async () => {
    render(<ModalFone aoFechar={() => {}} />);
    const limpar = screen.getByRole("button", { name: "Limpar todos os solos" }) as HTMLButtonElement;
    expect(limpar.disabled).toBe(true);
    expect(screen.getByRole("status").textContent).toBe("Nenhum solo ligado.");
    cleanup();
    valorDe(fonte("CH 3").ids[0]!).value = 1200;
    valorDe(fonte("AUX 7").ids[0]!).value = 0x8000 | 1200;
    render(<ModalFone aoFechar={() => {}} />);
    expect(screen.getByRole("status").textContent).toBe("Solo ligado: CH 3, AUX 7.");
    await userEvent.setup().click(screen.getByRole("button", { name: "Limpar todos os solos" }));
    await waitFor(() => expect(escritas()).toContainEqual({ tipo: "definir", id: ID_LIMPAR_SOLO, valor: 1 }));
    expect(valorDe(ID_LIMPAR_SOLO).value).toBe(0); // é um comando, não fica "ligado" na tela
  });

  it("sem leitura da mesa, nada pode ser mexido", () => {
    limparEstado();
    logarComo("admin");
    render(<ModalFone aoFechar={() => {}} />);
    expect((screen.getByRole("button", { name: "Limpar todos os solos" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getAllByRole("radio")[0] as HTMLButtonElement).disabled).toBe(true);
  });
});
