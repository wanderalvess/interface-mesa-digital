import { cleanup, render, screen, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.hoisted(() => vi.fn<(mensagem: unknown) => boolean>(() => true));
vi.mock("../estado/controlador", async () => ({ enviar: (m: unknown) => enviarFalso(m), conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" }));

import { idEqCanal } from "../dominio/ids";
import { reiniciarComandos } from "../estado/comandos";
import { valorDe } from "../estado/mesa";
import { limparEstado, logarComo, mesaLida } from "../testes/util";
import { CopiarParaCanais, desfazerUltimaCopia, ultimaCopia } from "./CopiarParaCanais";

beforeEach(() => {
  limparEstado();
  mesaLida();
  ultimaCopia.value = null;
  enviarFalso.mockClear();
});
afterEach(() => {
  cleanup();
  reiniciarComandos();
});

describe("Copiar para vários canais", () => {
  it("copia o EQ de 1 para 2 e 3 e o Desfazer devolve o que era", async () => {
    logarComo("admin");
    valorDe(idEqCanal(1, "ganho", 1)).value = 560;
    valorDe(idEqCanal(2, "ganho", 1)).value = 500;
    valorDe(idEqCanal(3, "ganho", 1)).value = 480;
    const u = userEvent.setup();
    render(<CopiarParaCanais origem={1} aoFechar={() => undefined} />);
    const dialogo = await screen.findByRole("dialog");
    await u.click(within(dialogo).getByRole("button", { name: /^Canal 2 / }));
    await u.click(within(dialogo).getByRole("button", { name: /^Canal 3 / }));
    await u.click(within(dialogo).getByRole("button", { name: "Copiar" }));
    expect(valorDe(idEqCanal(2, "ganho", 1)).value).toBe(560);
    expect(valorDe(idEqCanal(3, "ganho", 1)).value).toBe(560);
    desfazerUltimaCopia();
    expect(valorDe(idEqCanal(2, "ganho", 1)).value).toBe(500);
    expect(valorDe(idEqCanal(3, "ganho", 1)).value).toBe(480);
  });

  it("ganho e pan começam desmarcados e Copiar fica desabilitado sem destino", async () => {
    logarComo("admin");
    render(<CopiarParaCanais origem={1} aoFechar={() => undefined} />);
    const dialogo = await screen.findByRole("dialog");
    expect((within(dialogo).getByLabelText(/Ganho e fase/) as HTMLInputElement).checked).toBe(false);
    expect((within(dialogo).getByLabelText(/Pan e atraso/) as HTMLInputElement).checked).toBe(false);
    expect((within(dialogo).getByRole("button", { name: "Copiar" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
