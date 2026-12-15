import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.hoisted(() => vi.fn<(mensagem: unknown) => boolean>(() => true));
vi.mock("../estado/controlador", () => ({ enviar: (m: unknown) => enviarFalso(m), conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" }));

import { idHpAux, idHpModoAux, idLpAux, idLpModoAux, idPeqAux } from "../dominio/ids";
import { reiniciarComandos } from "../estado/comandos";
import { valorDe } from "../estado/mesa";
import { limparEstado, logarComo, mesaLida } from "../testes/util";
import { PeqAux } from "./PeqAux";

beforeEach(() => {
  limparEstado();
  mesaLida();
  logarComo("admin");
  reiniciarComandos();
  enviarFalso.mockClear();
  valorDe(idHpAux(8)).value = 0x8000 | 196;
  valorDe(idPeqAux(8, "ganho", 1)).value = 500;
  valorDe(idPeqAux(8, "freq", 1)).value = 1000;
  valorDe(idPeqAux(8, "q", 1)).value = 100;
});
afterEach(cleanup);

describe("PeqAux", () => {
  it("o ganho da banda 1 escreve no ID do PEQ do AUX 8", () => {
    render(<PeqAux k={8} />);
    fireEvent.input(screen.getByLabelText("Ganho da banda"), { target: { value: "560" } });
    expect(JSON.stringify(enviarFalso.mock.calls)).toContain(`${idPeqAux(8, "ganho", 1)}`);
  });

  it("o corta-graves de fábrica (32964 = 19,6 Hz) aparece como desligado e liga em 100 Hz", async () => {
    const u = userEvent.setup();
    render(<PeqAux k={8} />);
    await u.click(screen.getByRole("tab", { name: "HP" }));
    expect(screen.getByRole("button", { name: "Corta-graves: desligado" })).toBeTruthy();
    await u.click(screen.getByRole("button", { name: "Corta-graves: desligado" }));
    expect(JSON.stringify(enviarFalso.mock.calls)).toContain(`${idHpAux(8)}`);
    expect(JSON.stringify(enviarFalso.mock.calls)).toContain("100");
  });

  it("o corta-agudos ligado desliga escrevendo 20600", async () => {
    const u = userEvent.setup();
    valorDe(idLpAux(8)).value = 8000;
    render(<PeqAux k={8} />);
    await u.click(screen.getByRole("tab", { name: "LP" }));
    expect(screen.getByText(/Corta-agudos: 8 kHz/)).toBeTruthy();
    await u.click(screen.getByRole("button", { name: "Corta-agudos: ligado" }));
    expect(JSON.stringify(enviarFalso.mock.calls)).toContain("20600");
  });

  it("tipo e inclinação do HP do AUX 8 escrevem no ID do modo (20 -> Linkwitz-Riley 24 dB = 24)", async () => {
    const u = userEvent.setup();
    valorDe(idHpModoAux(8)).value = 20;
    render(<PeqAux k={8} />);
    await u.click(screen.getByRole("tab", { name: "HP" }));
    await u.selectOptions(screen.getByLabelText(/Tipo do corta-graves/), "2");
    expect(JSON.stringify(enviarFalso.mock.calls.at(-1))).toContain(`${idHpModoAux(8)}`);
    expect(JSON.stringify(enviarFalso.mock.calls.at(-1))).toContain("24");
  });

  it("inclinação do LP do AUX 3 em 12 dB (21 -> 9) escreve no ID do modo do LP", async () => {
    const u = userEvent.setup();
    valorDe(idLpModoAux(3)).value = 21;
    render(<PeqAux k={3} />);
    await u.click(screen.getByRole("tab", { name: "LP" }));
    await u.selectOptions(screen.getByLabelText(/Inclinação do corta-agudos/), "12");
    expect(JSON.stringify(enviarFalso.mock.calls.at(-1))).toContain(`${idLpModoAux(3)}`);
    expect(JSON.stringify(enviarFalso.mock.calls.at(-1))).toContain("9");
  });

  it("frequência abaixo de 100 Hz (33568) aparece como 80 Hz", () => {
    valorDe(idPeqAux(8, "freq", 1)).value = 33568;
    render(<PeqAux k={8} />);
    expect(screen.getByText("80 Hz")).toBeTruthy();
  });
});
