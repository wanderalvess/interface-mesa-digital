import { cleanup, render, screen, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../estado/controlador", async () => ({ enviar: () => true, conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" }));

import { reiniciarCanal, visaoMixer } from "../estado/canal";
import { reiniciarVisoes, visoes } from "../estado/visoes";
import { limparEstado, logarComo, mesaLida } from "../testes/util";
import { Mixer, reiniciarMixer } from "./Mixer";

beforeEach(() => {
  limparEstado();
  reiniciarCanal();
  reiniciarMixer();
  reiniciarVisoes();
  visaoMixer.value = "geral";
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 1366 });
  mesaLida();
});
afterEach(cleanup);

describe("Mixer: visões personalizadas", () => {
  it("monta uma visão com canais escolhidos e mostra só eles, na ordem marcada", async () => {
    logarComo("admin");
    const u = userEvent.setup();
    render(<Mixer />);
    await u.click(screen.getByRole("button", { name: "+ Visão" }));
    const dialogo = await screen.findByRole("dialog");
    await u.click(within(dialogo).getByRole("button", { name: /^Canal 5 / }));
    await u.click(within(dialogo).getByRole("button", { name: /^Canal 2 / }));
    await u.click(within(dialogo).getByRole("button", { name: "Salvar visão" }));
    expect(visoes.value).toHaveLength(1);
    expect(visoes.value[0]!.canais).toEqual([5, 2]);
    const faixas = screen.getAllByRole("button", { name: /^Canal \d+: / }).map((b) => b.getAttribute("aria-label"));
    expect(faixas).toEqual(["Canal 5: CH 5", "Canal 2: CH 2"]);
    expect(screen.getByRole("tab", { name: "Visão 1" }).getAttribute("aria-selected")).toBe("true");
  });

  it("visão de perfil com poucos canais só mostra os liberados", async () => {
    logarComo("basico", { canais: [1, 2] });
    visoes.value = [{ id: "x", nome: "Teste", canais: [2, 7, 1] }];
    const u = userEvent.setup();
    render(<Mixer />);
    await u.click(screen.getByRole("tab", { name: "Teste" }));
    const faixas = screen.getAllByRole("button", { name: /^Canal \d+: / }).map((b) => b.getAttribute("aria-label"));
    expect(faixas).toEqual(["Canal 2: CH 2", "Canal 1: CH 1"]);
  });
});
