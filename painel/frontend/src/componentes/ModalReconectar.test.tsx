import { cleanup, render, screen, waitFor, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { estadoWs } from "../estado/controlador";
import { ipMesa, mesaConectada } from "../estado/mesa";
import { json, limparEstado, logarComo, simularRest } from "../testes/util";
import { FaixaConexao } from "./FaixaConexao";
import { ModalReconectar } from "./ModalReconectar";

const BUSCA = {
  achados: [{ ip: "192.168.1.1", porta: 8088, confirmada: true, conectada: false, configurada: true, tempo_ms: 4, rotulo: "Cabo de rede" }],
  redes: ["192.168.1.0/24"],
  tempo_s: 1.2,
  tentados: 10,
};

beforeEach(() => {
  limparEstado();
  localStorage.clear();
  estadoWs.value = "aberto"; // o painel responde, só a mesa não
  mesaConectada.value = false;
  ipMesa.value = "192.168.1.1";
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("aviso de mesa desconectada", () => {
  it("mostra o botão Como reconectar em vez de só um texto", () => {
    render(<FaixaConexao />);
    expect(screen.getByText(/Mesa desconectada/)).toBeTruthy();
    expect(screen.getByText(/192\.168\.1\.1/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Como reconectar" })).toBeTruthy();
  });

  it("não aparece com a mesa conectada", () => {
    mesaConectada.value = true;
    render(<FaixaConexao />);
    expect(screen.queryByRole("button", { name: "Como reconectar" })).toBeNull();
  });

  it("o modal lista o que conferir, na ordem, e explica como o painel acha a mesa", async () => {
    logarComo("admin");
    render(<FaixaConexao />);
    await userEvent.click(screen.getByRole("button", { name: "Como reconectar" }));
    const dialogo = await screen.findByRole("dialog", { name: "Reconectar à mesa" });
    for (const t of [/A mesa está ligada/, /cabo de rede está no lugar/, /outro aparelho está controlando/, /mesma rede/, /mudou de endereço/]) {
      expect(within(dialogo).getByText(t)).toBeTruthy();
    }
    expect(within(dialogo).getByText(/Como o painel sabe onde está a mesa/)).toBeTruthy();
    expect(within(dialogo).getByRole("link", { name: /Guia de rede/ }).getAttribute("href")).toBe("/ajuda/rede.html");
  });

  it("o administrador procura a mesa direto do modal (a busca começa sozinha)", async () => {
    const chamadas = simularRest({ "POST /api/mesa/procurar": () => json(BUSCA) });
    logarComo("admin");
    render(<FaixaConexao />);
    await userEvent.click(screen.getByRole("button", { name: "Como reconectar" }));
    await userEvent.click(await screen.findByRole("button", { name: "Procurar a mesa na rede" }));
    await waitFor(() => expect(chamadas.some((c) => c.url === "/api/mesa/procurar")).toBe(true));
    expect(await screen.findByLabelText("Usar a mesa 192.168.1.1")).toBeTruthy();
  });

  it("quem não é administrador vê os passos, mas é mandado ao administrador para mexer no endereço", async () => {
    logarComo("operador");
    render(<FaixaConexao />);
    await userEvent.click(screen.getByRole("button", { name: "Como reconectar" }));
    const dialogo = await screen.findByRole("dialog", { name: "Reconectar à mesa" });
    expect(within(dialogo).queryByRole("button", { name: "Procurar a mesa na rede" })).toBeNull();
    expect(within(dialogo).getByText(/peça a um administrador/)).toBeTruthy();
  });

  it("aberto com a mesa já conectada (pela Ajuda), fica aberto para ler", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mesaConectada.value = true;
    logarComo("admin");
    render(<ModalReconectar aoFechar={() => {}} />);
    await vi.advanceTimersByTimeAsync(5000);
    expect(screen.getByRole("dialog", { name: "Reconectar à mesa" })).toBeTruthy();
    vi.useRealTimers();
  });

  it("quando a mesa volta, o modal avisa e fecha sozinho", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    logarComo("admin");
    render(<FaixaConexao />);
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(screen.getByRole("button", { name: "Como reconectar" }));
    await screen.findByRole("dialog", { name: "Reconectar à mesa" });
    mesaConectada.value = true;
    expect(await screen.findByText(/Mesa conectada/)).toBeTruthy();
    await vi.advanceTimersByTimeAsync(2500);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    vi.useRealTimers();
  });
});
