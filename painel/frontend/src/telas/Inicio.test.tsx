import { cleanup, render, screen } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { estadoWs } from "../estado/controlador";
import { cenaAtiva, ipMesa, mesaConectada } from "../estado/mesa";
import { pedidosPendentes } from "../estado/monitor";
import { secaoAjuda } from "../estado/ajuda";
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
    expect(screen.getByText("Culto de domingo")).toBeTruthy();
  });

  it("cada perfil vê atalhos só do que pode fazer (sem a tela Início entre eles)", () => {
    logarComo("basico");
    render(<Inicio />);
    expect(rotulosDosAtalhos()).toEqual(["Volume e mute", "Mixer", "Sistema", "Ajuda"]);
    cleanup();
    logarComo("musico");
    render(<Inicio />);
    expect(rotulosDosAtalhos()).toEqual(["Meu retorno", "Sistema", "Ajuda"]);
  });

  it("tocar num atalho abre a tela", async () => {
    logarComo("operador");
    render(<Inicio />);
    await userEvent.setup().click(screen.getByRole("button", { name: /Cenas/ }));
    expect(telaAtual.value).toBe("cenas");
  });

  it("pedido de músico não ocupa o Início (vai para um chip no topo)", () => {
    logarComo("operador");
    pedidosPendentes.value = 2;
    render(<Inicio />);
    expect(screen.queryByText(/pedindo/)).toBeNull();
    expect(document.querySelector(".inicio-avisos")).toBeNull();
  });

  it("mesa fora: o cartão de estado mostra o botão do indicador, sem barra de aviso", async () => {
    logarComo("operador");
    mesaConectada.value = false;
    render(<Inicio />);
    expect(screen.getByRole("button", { name: /Mesa desconectada/ })).toBeTruthy();
    expect(document.querySelector(".inicio-avisos")).toBeNull();
    expect(screen.queryByText(/a mesa não está respondendo/)).toBeNull();
  });

  it("painel fora: o indicador vira botão vermelho", () => {
    logarComo("operador");
    estadoWs.value = "reconectando";
    render(<Inicio />);
    expect(screen.getByRole("button", { name: /Sem conexão com o painel/ })).toBeTruthy();
  });

  it("atalhos de ajuda abrem a tela Ajuda no assunto certo, sem sair do painel", async () => {
    logarComo("basico");
    render(<Inicio />);
    expect(screen.queryAllByRole("link")).toHaveLength(0);
    await userEvent.click(screen.getByRole("button", { name: "Problemas comuns" }));
    expect(telaAtual.value).toBe("ajuda");
    expect(secaoAjuda.value).toBe("problemas");
  });
});
