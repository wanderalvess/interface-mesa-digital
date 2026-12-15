import { cleanup, render, screen } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.hoisted(() => vi.fn<(mensagem: unknown) => boolean>(() => true));
vi.mock("../estado/controlador", () => ({ enviar: (m: unknown) => enviarFalso(m), conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" }));

import { idCanal, idFxPeqHp, idFxPeqLp } from "../dominio/ids";
import { reiniciarComandos } from "../estado/comandos";
import { valorDe } from "../estado/mesa";
import { limparEstado, logarComo, mesaLida } from "../testes/util";
import { FiltroPassa } from "./FiltroPassa";

beforeEach(() => {
  limparEstado();
  mesaLida();
  logarComo("admin");
  reiniciarComandos();
  enviarFalso.mockClear();
});
afterEach(cleanup);

describe("FiltroPassa", () => {
  it("HP do FX desligado de fábrica: liga em 100 Hz", async () => {
    valorDe(idFxPeqHp(1)).value = 32964;
    render(<FiltroPassa id={idFxPeqHp(1)} hp travado={false} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Corta-graves: desligado" }));
    expect(JSON.stringify(enviarFalso.mock.calls)).toContain(`${idFxPeqHp(1)}`);
    expect(JSON.stringify(enviarFalso.mock.calls)).toContain("100");
  });

  it("LP do canal ligado em 8 kHz: desliga escrevendo 20600", async () => {
    valorDe(idCanal(24, "lp_freq")).value = 8000;
    render(<FiltroPassa id={idCanal(24, "lp_freq")} hp={false} travado={false} />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Corta-agudos: ligado" }));
    expect(JSON.stringify(enviarFalso.mock.calls)).toContain("20600");
  });

  it("LP do FX desligado de fábrica aparece como desligado e o controle de frequência fica travado", () => {
    valorDe(idFxPeqLp(2)).value = 20600;
    render(<FiltroPassa id={idFxPeqLp(2)} hp={false} travado={false} />);
    expect(screen.getByRole("button", { name: "Corta-agudos: desligado" })).toBeTruthy();
    expect((screen.getByLabelText("Frequência do corta-agudos") as HTMLInputElement).disabled).toBe(true);
  });
});
