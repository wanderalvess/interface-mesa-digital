import { cleanup, render, screen, waitFor, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AchadoMesa } from "../api/tipos";
import { procurandoSozinho, sugestaoMesa } from "../estado/conexaoMesa";
import { estadoWs, proximaTentativaEm } from "../estado/controlador";
import { aplicarMensagemMesa, ipMesa, mesaConectada, motivoMesaFora } from "../estado/mesa";
import { MOTIVO_MESA_OCUPADA } from "../mesaDireta/cliente";
import { json, limparEstado, logarComo, mesaLida, simularRest } from "../testes/util";
import { ModalReconectar } from "./ModalReconectar";
import { SeloConexao } from "./SeloConexao";

const ACHADO = (extra: Partial<AchadoMesa> = {}): AchadoMesa => ({ ip: "172.14.45.1", porta: 8088, confirmada: true, conectada: false, configurada: false, tempo_ms: 4, rotulo: "Wi-Fi da própria mesa", ...extra });
const BUSCA = { achados: [ACHADO({ ip: "192.168.1.1", rotulo: "Cabo de rede", configurada: true })], redes: ["192.168.1.0/24"], tempo_s: 1.2, tentados: 10 };

beforeEach(() => {
  limparEstado();
  localStorage.clear();
  estadoWs.value = "aberto"; // o painel responde, só a mesa não
  mesaConectada.value = false;
  ipMesa.value = "192.168.1.1";
  sugestaoMesa.value = null;
  procurandoSozinho.value = false;
  proximaTentativaEm.value = null;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("indicador de conexão (sem faixa na tela)", () => {
  it("mesa fora: vira um botão no topo, não uma faixa", () => {
    render(<SeloConexao />);
    const botao = screen.getByRole("button", { name: /Mesa desconectada/ });
    expect(botao.getAttribute("aria-haspopup")).toBe("dialog");
    expect(document.querySelector(".faixa-conexao")).toBeNull();
  });

  it("conectado: só o selo, sem botão", () => {
    mesaLida();
    render(<SeloConexao />);
    expect(screen.getByText("Mesa conectada")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("mesa recusou por outro controle: o selo e a janela dizem o motivo", async () => {
    aplicarMensagemMesa({ tipo: "status_conexao", conectado: false, motivo: MOTIVO_MESA_OCUPADA });
    render(<SeloConexao />);
    await userEvent.click(screen.getByRole("button", { name: /Mesa ocupada por outro aparelho/ }));
    expect(screen.getByText(/outro aparelho está no controle/)).toBeTruthy();
    aplicarMensagemMesa({ tipo: "status_conexao", conectado: true });
    expect(motivoMesaFora.value).toBeNull();
  });

  it("enquanto procura sozinho, o indicador diz que está procurando", () => {
    procurandoSozinho.value = true;
    render(<SeloConexao />);
    expect(screen.getByRole("button", { name: /procurando/ })).toBeTruthy();
  });

  it("quando achou a mesa em outro endereço, o indicador chama para conectar", () => {
    sugestaoMesa.value = { tipo: "outro_endereco", achado: ACHADO() };
    render(<SeloConexao />);
    expect(screen.getByRole("button", { name: /Mesa encontrada: conectar/ })).toBeTruthy();
  });

  it("sem conexão com o painel: botão vermelho que abre a ajuda com 'Tentar agora'", async () => {
    estadoWs.value = "reconectando";
    render(<SeloConexao />);
    await userEvent.click(screen.getByRole("button", { name: /Sem conexão com o painel/ }));
    const dialogo = await screen.findByRole("dialog", { name: "Sem conexão com o painel" });
    expect(within(dialogo).getByRole("button", { name: "Tentar agora" })).toBeTruthy();
    expect(within(dialogo).getByText(/O computador do painel está ligado/)).toBeTruthy();
  });
});

describe("modal Reconectar à mesa", () => {
  it("lista o que conferir, na ordem, e explica como o painel acha a mesa", async () => {
    logarComo("admin");
    render(<SeloConexao />);
    await userEvent.click(screen.getByRole("button", { name: /Mesa desconectada/ }));
    const dialogo = await screen.findByRole("dialog", { name: "Reconectar à mesa" });
    for (const t of [/A mesa está ligada/, /cabo de rede está no lugar/, /outro aparelho está controlando/, /mesma rede/, /mudou de endereço/]) {
      expect(within(dialogo).getByText(t)).toBeTruthy();
    }
    expect(within(dialogo).getByText(/Como o painel sabe onde está a mesa/)).toBeTruthy();
    expect(within(dialogo).getByRole("button", { name: /Guia de rede/ })).toBeTruthy();
  });

  it("as duas opções manuais ficam no rodapé, como nos outros modais", async () => {
    logarComo("admin");
    render(<ModalReconectar aoFechar={() => {}} />);
    const dialogo = screen.getByRole("dialog", { name: "Reconectar à mesa" });
    const rodape = dialogo.querySelector(".modal-rodape") as HTMLElement;
    for (const nome of ["Fechar", "Mudar o endereço", "Procurar a mesa na rede"]) expect(within(rodape).getByRole("button", { name: nome })).toBeTruthy();
  });

  it("o administrador procura a mesa direto do modal (a busca começa sozinha)", async () => {
    const chamadas = simularRest({ "POST /api/mesa/procurar": () => json(BUSCA) });
    logarComo("admin");
    render(<ModalReconectar aoFechar={() => {}} />);
    await userEvent.click(screen.getByRole("button", { name: "Procurar a mesa na rede" }));
    await waitFor(() => expect(chamadas.some((c) => c.url === "/api/mesa/procurar")).toBe(true));
    expect(await screen.findByLabelText("Usar a mesa 192.168.1.1")).toBeTruthy();
  });

  it("quem não é administrador vê os passos, mas sem os botões de procurar e mudar o endereço", () => {
    logarComo("operador");
    render(<ModalReconectar aoFechar={() => {}} />);
    const dialogo = screen.getByRole("dialog", { name: "Reconectar à mesa" });
    expect(within(dialogo).queryByRole("button", { name: "Procurar a mesa na rede" })).toBeNull();
    expect(within(dialogo).queryByRole("button", { name: "Mudar o endereço" })).toBeNull();
    expect(within(dialogo).getByText(/peça a um administrador/)).toBeTruthy();
  });

  it("mostra a mesa que a procura automática achou e conecta com um toque", async () => {
    const chamadas = simularRest({ "POST /api/mesa/conectar": () => json({ sucesso: true }) });
    sugestaoMesa.value = { tipo: "outro_endereco", achado: ACHADO() };
    logarComo("admin");
    render(<ModalReconectar aoFechar={() => {}} />);
    expect(screen.getByText(/Achei a mesa em 172\.14\.45\.1/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Usar esta mesa" }));
    await waitFor(() => expect(chamadas.some((c) => c.metodo === "POST" && c.url === "/api/mesa/conectar")).toBe(true));
    expect(chamadas.find((c) => c.url === "/api/mesa/conectar")?.corpo).toMatchObject({ ip: "172.14.45.1" });
    await waitFor(() => expect(ipMesa.value).toBe("172.14.45.1"));
    expect(sugestaoMesa.value).toBeNull();
  });

  it("mesa que responde mas não aceita o controle: explica que outro aparelho deve estar controlando", () => {
    sugestaoMesa.value = { tipo: "ocupada", achado: ACHADO({ ip: "192.168.1.1", configurada: true }) };
    logarComo("admin");
    render(<ModalReconectar aoFechar={() => {}} />);
    expect(screen.getByText(/não aceitou o controle/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Usar esta mesa" })).toBeNull();
  });

  it("aberto com a mesa já conectada (pela Ajuda), fica aberto para ler", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mesaConectada.value = true;
    logarComo("admin");
    render(<ModalReconectar aoFechar={() => {}} />);
    await vi.advanceTimersByTimeAsync(5000);
    expect(screen.getByRole("dialog", { name: "Reconectar à mesa" })).toBeTruthy();
  });

  it("quando a mesa volta, o modal avisa e fecha sozinho", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    logarComo("admin");
    render(<SeloConexao />);
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(screen.getByRole("button", { name: /Mesa desconectada/ }));
    await screen.findByRole("dialog", { name: "Reconectar à mesa" });
    mesaConectada.value = true;
    expect(await screen.findByText(/Pode voltar a mexer/)).toBeTruthy();
    await vi.advanceTimersByTimeAsync(2500);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});
