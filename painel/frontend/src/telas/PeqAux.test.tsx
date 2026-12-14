import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.hoisted(() => vi.fn<(mensagem: unknown) => boolean>(() => true));
vi.mock("../estado/controlador", () => ({ enviar: (m: unknown) => enviarFalso(m), conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" }));

import { idHpAux, idPeqAux } from "../dominio/ids";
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

  it("o corta-graves de fábrica (32964 = 19,6 Hz) aparece como desligado, só leitura", async () => {
    const u = userEvent.setup();
    render(<PeqAux k={8} />);
    await u.click(screen.getByRole("tab", { name: "HP" }));
    expect(screen.getByText("desligado")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Corta-graves/ })).toBeNull();
  });

  it("frequência abaixo de 100 Hz (33568) aparece como 80 Hz", () => {
    valorDe(idPeqAux(8, "freq", 1)).value = 33568;
    render(<PeqAux k={8} />);
    expect(screen.getByText("80 Hz")).toBeTruthy();
  });
});
