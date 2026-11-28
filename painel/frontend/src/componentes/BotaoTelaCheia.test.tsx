import { cleanup, render, screen, waitFor } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { alternarTelaCheia, entrarTelaCheia, ligarTelaCheia, sairTelaCheia, telaCheia } from "../estado/telaCheia";
import { BotaoTelaCheia } from "./BotaoTelaCheia";

let elemento: Element | null = null;
const pedir = vi.fn(async () => {
  elemento = document.documentElement;
});
const sair = vi.fn(async () => {
  elemento = null;
});

beforeEach(() => {
  telaCheia.value = false;
  elemento = null;
  pedir.mockClear();
  sair.mockClear();
  Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => elemento });
  document.documentElement.requestFullscreen = pedir as unknown as typeof document.documentElement.requestFullscreen;
  document.exitFullscreen = sair as unknown as typeof document.exitFullscreen;
});
afterEach(cleanup);

describe("tela cheia", () => {
  it("entrar liga o modo e pede a tela cheia ao navegador; sair desliga e sai", async () => {
    await entrarTelaCheia();
    expect(telaCheia.value).toBe(true);
    expect(pedir).toHaveBeenCalledTimes(1);
    await sairTelaCheia();
    expect(telaCheia.value).toBe(false);
    expect(sair).toHaveBeenCalledTimes(1);
  });

  it("se o navegador recusar a tela cheia, o painel continua no modo sem cabeçalho", async () => {
    pedir.mockRejectedValueOnce(new Error("negado"));
    await entrarTelaCheia();
    expect(telaCheia.value).toBe(true);
  });

  it("sem a API de tela cheia (ex.: iPhone) ainda esconde o cabeçalho", async () => {
    // @ts-expect-error simula um navegador sem a API
    document.documentElement.requestFullscreen = undefined;
    await entrarTelaCheia();
    expect(telaCheia.value).toBe(true);
    await alternarTelaCheia();
    expect(telaCheia.value).toBe(false);
  });

  it("Esc (o navegador sai da tela cheia) desliga o modo no painel", async () => {
    const desligar = ligarTelaCheia();
    await entrarTelaCheia();
    elemento = null; // o navegador saiu sozinho
    document.dispatchEvent(new Event("fullscreenchange"));
    expect(telaCheia.value).toBe(false);
    desligar();
  });

  it("entrar não é desligado pelo próprio evento de entrada do navegador", async () => {
    const desligar = ligarTelaCheia();
    await entrarTelaCheia();
    document.dispatchEvent(new Event("fullscreenchange")); // elemento já está definido
    expect(telaCheia.value).toBe(true);
    desligar();
  });
});

describe("BotaoTelaCheia", () => {
  it("troca o texto e o estado ao clicar", async () => {
    const u = userEvent.setup();
    render(<BotaoTelaCheia />);
    const botao = screen.getByRole("button", { name: "Tela cheia" });
    expect(botao.getAttribute("aria-pressed")).toBe("false");
    await u.click(botao);
    await waitFor(() => expect(screen.getByRole("button", { name: "Sair da tela cheia" }).getAttribute("aria-pressed")).toBe("true"));
    await u.click(screen.getByRole("button", { name: "Sair da tela cheia" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Tela cheia" })).toBeTruthy());
  });

  it("na barra da tela cheia vem só o ícone (sem o texto visível), mas com nome para leitor de tela", () => {
    telaCheia.value = true;
    render(<BotaoTelaCheia comTexto={false} />);
    const botao = screen.getByRole("button", { name: "Sair da tela cheia" });
    expect(botao.querySelector(".botao-tela-cheia-texto")).toBeNull();
  });
});
