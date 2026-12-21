import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.hoisted(() => vi.fn<(mensagem: unknown) => boolean>(() => true));
vi.mock("../estado/controlador", () => ({ enviar: (mensagem: unknown) => enviarFalso(mensagem), conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" }));

import { byteParaDb10, db10ParaByte, gravarGanhoNoPar, lerGanhoDoPar } from "../dominio/geqInsert";
import { IDS_GEQ_INSERT_CANAL, idGeqInsertBanda, idsGeqInsertBanco } from "../dominio/ids";
import { reiniciarComandos } from "../estado/comandos";
import { valorDe } from "../estado/mesa";
import { limparEstado, logarComo, mesaLida } from "../testes/util";
import { GeqInsertCanal } from "./GeqInsertCanal";

const escritas = () => enviarFalso.mock.calls.map((c) => c[0] as { tipo: string; id: number; valor: number }).filter((m) => m.tipo === "definir");

beforeEach(() => {
  limparEstado();
  reiniciarComandos();
  enviarFalso.mockClear();
  mesaLida();
  logarComo("admin");
  IDS_GEQ_INSERT_CANAL.forEach((id) => (valorDe(id).value = 0));
  for (const g of [0, 1]) idsGeqInsertBanco(g).forEach((id) => (valorDe(id).value = 0));
});
afterEach(() => cleanup());

describe("GEQ do insert: bytes (medidos no app oficial em 2026-12-19)", () => {
  it("cada byte é um inteiro com sinal em décimos de dB: 120 = +12, 136 = −12, 255 = −0,1", () => {
    expect([byteParaDb10(120), byteParaDb10(136), byteParaDb10(255), byteParaDb10(0), byteParaDb10(239)]).toEqual([120, -120, -1, 0, -17]);
    expect([db10ParaByte(120), db10ParaByte(-120), db10ParaByte(-1), db10ParaByte(500), db10ParaByte(-500)]).toEqual([120, 136, 255, 120, 136]);
  });
  it("a banda ímpar é o byte baixo e a par o alto, e trocar uma preserva a outra (4591 = banda 2 em +1,7 e banda 1 em −1,7)", () => {
    expect(lerGanhoDoPar(4591, false)).toBe(-17);
    expect(lerGanhoDoPar(4591, true)).toBe(17);
    expect(gravarGanhoNoPar(4591, false, 5)).toBe((17 << 8) | 5);
    expect(gravarGanhoNoPar(4591, true, -1)).toBe((255 << 8) | 0xef);
  });
  it("posições conferidas: A = 0x0BB0..0x0BB7, B = 0x0BB8..0x0BBE e 0x0BC0; a banda 15 fica no byte baixo do 8º ID", () => {
    expect(idGeqInsertBanda(0, 1)).toEqual({ id: 0x0bb0, alto: false });
    expect(idGeqInsertBanda(0, 2)).toEqual({ id: 0x0bb0, alto: true });
    expect(idGeqInsertBanda(1, 1)).toEqual({ id: 0x0bb8, alto: false });
    expect(idGeqInsertBanda(1, 15)).toEqual({ id: 0x0bc0, alto: false });
    expect(IDS_GEQ_INSERT_CANAL).toEqual([0x0bae, 0x0baf]);
  });
});

describe("GEQ do canal (tela)", () => {
  it("ligar usa o GEQ livre, zera os 8 IDs dele e depois grava o canal", async () => {
    valorDe(IDS_GEQ_INSERT_CANAL[0]!).value = 7; // o A já está no CH7
    render(<GeqInsertCanal c={3} travado={false} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "GEQ: desligado" }));
    await waitFor(() => expect(escritas().at(-1)).toEqual({ tipo: "definir", id: 0x0baf, valor: 3 }));
    const antes = escritas().slice(0, -1).map((m) => m.id);
    expect(antes.sort()).toEqual([...idsGeqInsertBanco(1)].sort());
    expect(escritas().every((m) => m.id !== 0x0bae)).toBe(true);
  });

  it("com os dois em uso (outros canais), avisa e não deixa ligar", () => {
    valorDe(IDS_GEQ_INSERT_CANAL[0]!).value = 7;
    valorDe(IDS_GEQ_INSERT_CANAL[1]!).value = 9;
    render(<GeqInsertCanal c={3} travado={false} />);
    expect((screen.getByRole("button", { name: "GEQ: desligado" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("status").textContent).toContain("GEQ A: CH 7 · GEQ B: CH 9");
  });

  it("encaixado neste canal: mostra os 15 ganhos, mexer numa banda preserva a vizinha do mesmo ID e desligar grava 0 só no canal", async () => {
    valorDe(IDS_GEQ_INSERT_CANAL[1]!).value = 3; // GEQ B no CH3
    valorDe(0x0bb8).value = (17 << 8) | 0xef; // banda 1 = −1,7, banda 2 = +1,7
    render(<GeqInsertCanal c={3} travado={false} />);
    const sliders = screen.getAllByRole("slider");
    expect(sliders).toHaveLength(15);
    expect(sliders[0]!.getAttribute("aria-valuenow")).toBe("-1.7");
    expect(sliders[1]!.getAttribute("aria-valuenow")).toBe("1.7");
    fireEvent.keyDown(sliders[0]!, { key: "Home" }); // +12 dB na banda 1; a banda 2 (byte alto) fica como estava
    await waitFor(() => expect(escritas()).toContainEqual({ tipo: "definir", id: 0x0bb8, valor: (17 << 8) | 120 }));
    cleanup();
    escritas().length = 0;
    enviarFalso.mockClear();
    render(<GeqInsertCanal c={3} travado={false} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "GEQ: ligado" }));
    expect(escritas()).toEqual([{ tipo: "definir", id: 0x0baf, valor: 0 }]);
  });

  it("travado (sem permissão): nada se mexe", () => {
    valorDe(IDS_GEQ_INSERT_CANAL[0]!).value = 3;
    render(<GeqInsertCanal c={3} travado />);
    expect((screen.getByRole("button", { name: "GEQ: ligado" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getAllByRole("slider")[0]!.getAttribute("aria-disabled")).toBe("true");
  });
});
