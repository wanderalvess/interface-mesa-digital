import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.hoisted(() => vi.fn<(mensagem: unknown) => boolean>(() => true));
vi.mock("../estado/controlador", () => ({ enviar: (m: unknown) => enviarFalso(m), conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" }));

import { idFxP1, idFxPeq, idFxPeqBypass, idFxPeqHpModo, idFxPeqLpModo, idFxTipo } from "../dominio/ids";
import { reiniciarComandos } from "../estado/comandos";
import { valorDe } from "../estado/mesa";
import { limparEstado, logarComo, mesaLida } from "../testes/util";
import { EfeitoFx } from "./EfeitoFx";

beforeEach(() => {
  limparEstado();
  mesaLida();
  logarComo("admin");
  reiniciarComandos();
  enviarFalso.mockClear();
  valorDe(idFxTipo(1)).value = 9;
  valorDe(idFxP1(1)).value = 30;
  valorDe(idFxPeqBypass(1)).value = 1;
  valorDe(idFxPeq(1, "ganho", 1)).value = 500;
  valorDe(idFxPeq(1, "freq", 1)).value = 80;
  valorDe(idFxPeq(1, "q", 1)).value = 100;
});
afterEach(cleanup);

describe("EfeitoFx", () => {
  it("mostra o efeito lido e escreve o tempo do eco no parâmetro 1 do FX1", () => {
    render(<EfeitoFx n={1} />);
    expect(screen.getByText(/Efeito: DELAY 2/)).toBeTruthy();
    fireEvent.input(screen.getByLabelText("Tempo do eco"), { target: { value: "100" } });
    expect(JSON.stringify(enviarFalso.mock.calls)).toContain(`${idFxP1(1)}`);
  });

  it("o ganho da banda LOW escreve no PEQ do retorno FX1", () => {
    render(<EfeitoFx n={1} />);
    fireEvent.input(screen.getByLabelText("Ganho da banda"), { target: { value: "560" } });
    expect(JSON.stringify(enviarFalso.mock.calls)).toContain(`${idFxPeq(1, "ganho", 1)}`);
  });

  it("o botão EQ liga e desliga o bypass (1 = ativo)", async () => {
    const u = userEvent.setup();
    render(<EfeitoFx n={1} />);
    await u.click(screen.getByRole("button", { name: /EQ: ativo/ }));
    expect(valorDe(idFxPeqBypass(1)).value).toBe(0);
  });

  it("tipo do HP do FX2 e inclinação do LP do FX1 escrevem nos IDs do modo", async () => {
    const u = userEvent.setup();
    valorDe(idFxPeqHpModo(2)).value = 20;
    render(<EfeitoFx n={2} />);
    await u.click(screen.getByRole("tab", { name: "HP" }));
    await u.selectOptions(screen.getByLabelText(/Tipo do corta-graves/), "1");
    expect(JSON.stringify(enviarFalso.mock.calls.at(-1))).toContain(`${idFxPeqHpModo(2)}`);
    expect(JSON.stringify(enviarFalso.mock.calls.at(-1))).toContain("22");
    cleanup();
    valorDe(idFxPeqLpModo(1)).value = 21;
    render(<EfeitoFx n={1} />);
    await u.click(screen.getByRole("tab", { name: "LP" }));
    await u.selectOptions(screen.getByLabelText(/Inclinação do corta-agudos/), "12");
    expect(JSON.stringify(enviarFalso.mock.calls.at(-1))).toContain(`${idFxPeqLpModo(1)}`);
    expect(JSON.stringify(enviarFalso.mock.calls.at(-1))).toContain("9");
  });

  it("o TAP não aparece em efeito sem eco", () => {
    valorDe(idFxTipo(1)).value = 1;
    render(<EfeitoFx n={1} />);
    expect(screen.queryByRole("button", { name: "TAP TEMPO" })).toBeNull();
  });
});
