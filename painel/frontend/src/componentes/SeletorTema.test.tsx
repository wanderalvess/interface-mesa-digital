import { cleanup, render, screen } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { aplicarTema, tema } from "../estado/tema";
import { SeletorTema } from "./SeletorTema";

beforeEach(() => {
  localStorage.clear();
  aplicarTema("forge");
});
afterEach(cleanup);

describe("SeletorTema", () => {
  it("abre o menu, troca o tema, salva e fecha", async () => {
    const u = userEvent.setup();
    render(<SeletorTema />);
    expect(screen.queryByRole("menu")).toBeNull();
    await u.click(screen.getByRole("button", { name: /Tema: Forge/ }));
    expect(screen.getAllByRole("menuitemradio")).toHaveLength(6);
    expect(screen.getByRole("menuitemradio", { name: /Forge/ }).getAttribute("aria-checked")).toBe("true");

    await u.click(screen.getByRole("menuitemradio", { name: /Claro/ }));
    expect(tema.value).toBe("claro");
    expect(document.documentElement.getAttribute("data-tema")).toBe("claro");
    expect(localStorage.getItem("tema_painel")).toBe("claro");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.getByRole("button", { name: /Tema: Claro/ })).toBeTruthy();
  });

  it("Esc e clique fora fecham o menu sem trocar o tema", async () => {
    const u = userEvent.setup();
    render(
      <>
        <SeletorTema />
        <p>fora</p>
      </>,
    );
    await u.click(screen.getByRole("button", { name: /Tema:/ }));
    await u.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    await u.click(screen.getByRole("button", { name: /Tema:/ }));
    await u.click(screen.getByText("fora"));
    expect(screen.queryByRole("menu")).toBeNull();
    expect(tema.value).toBe("forge");
  });
});

describe("SeletorTema: prévia ao vivo", () => {
  it("passar por uma opção pinta a página sem salvar, e fechar volta ao tema escolhido", async () => {
    const u = userEvent.setup();
    render(<SeletorTema />);
    await u.click(screen.getByRole("button", { name: /Tema:/ }));
    const antes = document.documentElement.getAttribute("data-tema");
    await u.hover(screen.getByRole("menuitemradio", { name: /Oceano/ }));
    expect(document.documentElement.getAttribute("data-tema")).toBe("oceano");
    expect(localStorage.getItem("tema_painel")).not.toBe("oceano");
    await u.keyboard("{Escape}");
    expect(document.documentElement.getAttribute("data-tema")).toBe(antes ?? "forge");
  });
});
