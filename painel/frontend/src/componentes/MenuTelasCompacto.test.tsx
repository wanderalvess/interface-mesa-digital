import { cleanup, render, screen } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { telaAtual } from "../estado/roteador";
import { limparEstado, logarComo } from "../testes/util";
import { MenuTelasCompacto } from "./MenuTelasCompacto";

beforeEach(() => {
  limparEstado();
  logarComo("admin");
  telaAtual.value = "mixer";
});
afterEach(cleanup);

describe("MenuTelasCompacto", () => {
  it("mostra a tela atual e só abre a lista ao tocar", async () => {
    render(<MenuTelasCompacto />);
    expect(screen.getByRole("button", { name: /Tela: Mixer/ })).toBeTruthy();
    expect(screen.queryByRole("menu")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /Tela: Mixer/ }));
    const itens = screen.getAllByRole("menuitem").map((i) => i.textContent);
    expect(itens).toEqual(expect.arrayContaining(["Mixer", "Retornos", "Grupos", "Sistema"]));
    expect(screen.getByRole("menuitem", { name: "Mixer" }).getAttribute("aria-current")).toBe("page");
  });

  it("escolher uma tela troca de tela e fecha a lista", async () => {
    render(<MenuTelasCompacto />);
    await userEvent.click(screen.getByRole("button", { name: /Tela: Mixer/ }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Grupos" }));
    expect(telaAtual.value).toBe("grupos");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.getByRole("button", { name: /Tela: Grupos/ })).toBeTruthy();
  });

  it("Esc e toque fora fecham a lista sem trocar de tela", async () => {
    render(
      <>
        <MenuTelasCompacto />
        <p>fora</p>
      </>,
    );
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: /Tela: Mixer/ }));
    await u.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    await u.click(screen.getByRole("button", { name: /Tela: Mixer/ }));
    await u.click(screen.getByText("fora"));
    expect(screen.queryByRole("menu")).toBeNull();
    expect(telaAtual.value).toBe("mixer");
  });

  it("só lista as telas que o perfil pode abrir", async () => {
    logarComo("basico");
    render(<MenuTelasCompacto />);
    await userEvent.click(screen.getByRole("button", { name: /Tela:/ }));
    const itens = screen.getAllByRole("menuitem").map((i) => i.textContent);
    expect(itens).not.toContain("Medição");
    expect(itens).toContain("Sistema");
  });
});
