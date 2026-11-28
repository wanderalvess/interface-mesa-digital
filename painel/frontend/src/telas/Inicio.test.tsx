import { cleanup, render, screen } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { estadoWs } from "../estado/controlador";
import { cenaAtiva, ipMesa, mesaConectada } from "../estado/mesa";
import { pedidosPendentes } from "../estado/monitor";
import { telaAtual } from "../estado/roteador";
import { usuario } from "../estado/sessao";
import { limparEstado, logarComo, mesaLida } from "../testes/util";
import { Inicio } from "./Inicio";

beforeEach(() => {
  limparEstado();
  pedidosPendentes.value = 0;
  estadoWs.value = "aberto";
  mesaLida();
  ipMesa.value = "192.168.1.1";
  cenaAtiva.value = "";
});
afterEach(() => {
  cleanup();
  estadoWs.value = "parado";
});

const rotulosDosAtalhos = () => screen.getAllByRole("button").map((b) => b.querySelector("strong")?.textContent).filter(Boolean);

describe("tela Início", () => {
  it("cumprimenta pelo nome e mostra a mesa e a cena", () => {
    logarComo("operador");
    usuario.value = { ...usuario.value!, nome: "Ana" };
    cenaAtiva.value = "Culto de domingo";
    render(<Inicio />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toMatch(/^(Bom dia|Boa tarde|Boa noite), Ana!$/);
    expect(screen.getByText("Mesa conectada")).toBeTruthy();
    expect(screen.getByText(/192\.168\.1\.1/)).toBeTruthy();
    expect(screen.getByText("Cena: Culto de domingo")).toBeTruthy();
  });

  it("cada perfil vê atalhos só do que pode fazer (sem a tela Início entre eles)", () => {
    logarComo("basico");
    render(<Inicio />);
    expect(rotulosDosAtalhos()).toEqual(["Mixer", "Sistema"]);
    cleanup();
    logarComo("musico");
    render(<Inicio />);
    expect(rotulosDosAtalhos()).toEqual(["Retornos", "Meu retorno", "Sistema"]);
  });

  it("tocar num atalho abre a tela", async () => {
    logarComo("operador");
    render(<Inicio />);
    await userEvent.setup().click(screen.getByRole("button", { name: /Cenas/ }));
    expect(telaAtual.value).toBe("cenas");
  });

  it("pedido de músico: aviso com botão que leva aos Retornos", async () => {
    logarComo("operador");
    pedidosPendentes.value = 2;
    render(<Inicio />);
    expect(screen.getByText("2 músicos pedindo acesso ao retorno.")).toBeTruthy();
    await userEvent.setup().click(screen.getByRole("button", { name: "Ver pedidos" }));
    expect(telaAtual.value).toBe("retornos");
  });

  it("quem não aprova não vê o aviso de pedidos", () => {
    logarComo("musico");
    pedidosPendentes.value = 2;
    render(<Inicio />);
    expect(screen.queryByText(/pedindo acesso/)).toBeNull();
  });

  it("mesa fora e painel fora viram aviso", () => {
    logarComo("operador");
    mesaConectada.value = false;
    const { unmount } = render(<Inicio />);
    expect(screen.getByText(/a mesa não está respondendo/)).toBeTruthy();
    unmount();
    estadoWs.value = "reconectando";
    render(<Inicio />);
    expect(screen.getByRole("alert").textContent).toMatch(/perdeu o painel/);
  });

  it("links da Ajuda offline", () => {
    logarComo("basico");
    render(<Inicio />);
    const links = screen.getAllByRole("link").map((l) => l.getAttribute("href"));
    expect(links).toEqual(["/ajuda/passos.html", "/ajuda/problemas.html", "/ajuda/guia.html"]);
  });
});
