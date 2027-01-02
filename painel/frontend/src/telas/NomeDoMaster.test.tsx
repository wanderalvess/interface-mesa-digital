import { cleanup, render, screen, waitFor, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const renomearFalso = vi.hoisted(() => vi.fn<(nomes: unknown) => Promise<void>>(async () => {}));
vi.mock("../estado/controlador", () => ({ renomearMaster: renomearFalso, enviar: () => true, conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" }));

import { aplicarMensagemMesa } from "../estado/mesa";
import { limparEstado, logarComo, mesaLida } from "../testes/util";
import { EqSaida } from "./EqSaida";
import { Mixer } from "./Mixer";

beforeEach(() => {
  limparEstado();
  renomearFalso.mockClear();
  mesaLida();
});
afterEach(cleanup);

const BOTAO = "Renomear a saída";

describe("nome da saída principal (Master)", () => {
  it("o administrador dá nome à saída e a cada lado, na tela EQ Saída", async () => {
    logarComo("admin");
    aplicarMensagemMesa({ tipo: "master_renomeado", nomes: { master: "Nave", master_l: "", master_r: "" } });
    render(<EqSaida />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: BOTAO }));
    const dialogo = within(await screen.findByRole("dialog", { name: "Nomes da saída (Master)" }));
    expect((dialogo.getByLabelText("Nome da saída") as HTMLInputElement).value).toBe("Nave"); // abre com o nome atual
    await u.type(dialogo.getByLabelText("Nome do lado R"), " Transmissão ");
    await u.click(dialogo.getByRole("button", { name: "Salvar nomes" }));
    expect(renomearFalso).toHaveBeenCalledWith({ master: "Nave", master_l: "", master_r: "Transmissão" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("quem não é administrador vê os nomes, mas não o botão", () => {
    logarComo("operador");
    aplicarMensagemMesa({ tipo: "master_renomeado", nomes: { master: "Nave", master_l: "Caixas", master_r: "" } });
    render(<EqSaida />);
    expect(screen.queryByRole("button", { name: BOTAO })).toBeNull();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("EQ da saída · Nave");
    expect(screen.getByRole("button", { name: "L Caixas" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "R" })).toBeTruthy();
  });

  it("o Mixer mostra o nome na faixa da saída e nos controles de cada lado", () => {
    window.innerWidth = 1440;
    window.dispatchEvent(new Event("resize"));
    logarComo("operador");
    aplicarMensagemMesa({ tipo: "master_renomeado", nomes: { master: "Nave", master_l: "", master_r: "Transmissão" } });
    render(<Mixer />);
    const faixa = within(screen.getByRole("complementary", { name: "Saída Nave L/R" }));
    expect(faixa.getByText("Nave")).toBeTruthy();
    expect(faixa.getByLabelText("Volume Nave L")).toBeTruthy();
    expect(faixa.getByLabelText("Volume Transmissão")).toBeTruthy();
    expect(faixa.getByRole("button", { name: "Mutar Transmissão" })).toBeTruthy();
  });
});
