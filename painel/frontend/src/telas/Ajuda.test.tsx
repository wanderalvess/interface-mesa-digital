import { cleanup, render, screen, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SECOES_DA_AJUDA, abrirAjuda, alvoAjuda, secaoAjuda } from "../estado/ajuda";
import { telaAtual } from "../estado/roteador";
import { limparEstado, logarComo } from "../testes/util";
import { Ajuda } from "./Ajuda";

beforeEach(() => {
  limparEstado();
  logarComo("basico");
  secaoAjuda.value = "culto";
  alvoAjuda.value = null;
});
afterEach(cleanup);

describe("tela Ajuda (guias dentro do painel)", () => {
  it("lista todos os assuntos e abre o passo a passo do culto embaixo, sem links para fora", async () => {
    render(<Ajuda />);
    const abas = screen.getAllByRole("tab").map((t) => t.textContent ?? "");
    for (const s of SECOES_DA_AJUDA) expect(abas.some((a) => a.startsWith(s.rotulo))).toBe(true);
    expect(await screen.findByText("Subir o microfone do pastor")).toBeTruthy();
    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });

  it("trocar de assunto mostra o conteúdo dele (problemas comuns)", async () => {
    render(<Ajuda />);
    await userEvent.click(screen.getByRole("tab", { name: /Problemas comuns/ }));
    expect(await screen.findAllByText(/microfonia|apito|conecta/i)).not.toHaveLength(0);
  });

  it("a busca filtra o guia de referência e avisa quando não acha nada", async () => {
    secaoAjuda.value = "guia";
    render(<Ajuda />);
    await screen.findByText(/itens, por assunto/);
    await userEvent.type(screen.getByRole("searchbox"), "fader");
    expect(await screen.findByText(/resultado/)).toBeTruthy();
    expect(screen.getByText("Fader (volume do canal)")).toBeTruthy();
    await userEvent.clear(screen.getByRole("searchbox"));
    await userEvent.type(screen.getByRole("searchbox"), "xyzabc");
    expect(await screen.findByText(/Nada encontrado/)).toBeTruthy();
  });

  it("abrirAjuda leva à tela Ajuda no assunto e abre o item pedido", async () => {
    abrirAjuda("guia", "modo-emergencia");
    expect(telaAtual.value).toBe("ajuda");
    render(<Ajuda />);
    const item = (await screen.findByText(/emergência/i, { selector: ".ajuda-item-titulo" })).closest("details");
    expect(item?.open).toBe(true);
    expect(alvoAjuda.value).toBeNull();
  });

  it("o glossário e o guia do celular abrem dentro da tela", async () => {
    secaoAjuda.value = "glossario";
    render(<Ajuda />);
    expect(screen.getByText("RTA")).toBeTruthy();
    await userEvent.click(screen.getByRole("tab", { name: /No celular/ }));
    const painel = screen.getByRole("tabpanel", { name: "No celular" });
    expect(within(painel).getByText("Android (Chrome)")).toBeTruthy();
  });
});
