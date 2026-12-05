import { valorParaPosicao } from "../dominio/fader";
import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.hoisted(() => vi.fn<(mensagem: unknown) => boolean>(() => true));
vi.mock("../estado/controlador", () => ({ renomearAux: async (a: number, n: string) => (await import("../api/rest")).api.renomearAux(a, n), enviar: (mensagem: unknown) => enviarFalso(mensagem), conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" }));

vi.mock("./MonitorPessoal", () => ({ MonitorPessoal: () => null }));

import { idAux, idEnvioAux } from "../dominio/ids";
import { reiniciarComandos } from "../estado/comandos";
import { estadoLido, nomes, valorDe } from "../estado/mesa";
import { json, limparEstado, logarComo, mesaLida, simularRest } from "../testes/util";
import { waitFor } from "@testing-library/preact";
import { MeuRetorno } from "./MeuRetorno";
import { Retornos, reiniciarTelaRetornos } from "./Retornos";

beforeEach(() => {
  limparEstado();
  reiniciarTelaRetornos();
  enviarFalso.mockClear();
  mesaLida();
  localStorage.clear();
  for (let c = 1; c <= 24; c++) for (let k = 1; k <= 8; k++) valorDe(idEnvioAux(c, k)).value = 0;
  for (let k = 1; k <= 8; k++) valorDe(idAux(k, "master_fader")).value = 1200;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Retornos", () => {
  it("o operador vê os 8 AUX; o músico só o dele", () => {
    logarComo("operador");
    const r = render(<Retornos />);
    expect(screen.getAllByRole("tab", { name: /^AUX \d$/ })).toHaveLength(8);
    r.unmount();

    logarComo("musico");
    render(<Retornos />);
    expect(screen.getAllByRole("tab", { name: /^AUX \d$/ }).map((t) => t.textContent)).toEqual(["AUX 1"]);
  });

  it("só o administrador renomeia o AUX; o nome novo aparece na aba", async () => {
    logarComo("operador");
    const r = render(<Retornos />);
    expect(screen.queryByRole("button", { name: /Renomear AUX/ })).toBeNull();
    r.unmount();

    logarComo("admin");
    const chamadas = simularRest({ "POST /api/aux/nome": (c) => json({ sucesso: true, ...(c as object) }) });
    const u = userEvent.setup();
    render(<Retornos />);
    await u.click(screen.getByRole("button", { name: "Renomear AUX 1" }));
    await u.type(screen.getByLabelText(/Nome do retorno/), "Retorno do baterista");
    await u.click(screen.getByRole("button", { name: "Salvar nome" }));
    await waitFor(() => expect(chamadas.some((c) => c.url === "/api/aux/nome")).toBe(true));
    expect(chamadas.find((c) => c.url === "/api/aux/nome")?.corpo).toEqual({ aux: 1, nome: "Retorno do baterista" });
  });

  it("perfil sem retornos não tem fader para mexer", () => {
    logarComo("basico");
    render(<Retornos />);
    expect(screen.getByText("Seu perfil não tem retornos liberados.")).toBeTruthy();
  });

  it("mostra o nome do canal e o envio em dB, nunca em %", () => {
    logarComo("operador");
    nomes.value = { "1": "Voz pastor" };
    valorDe(idEnvioAux(1, 1)).value = 1200;
    valorDe(idEnvioAux(2, 1)).value = 700;
    render(<Retornos />);
    expect(screen.getByText("Voz pastor")).toBeTruthy();
    expect(screen.getByLabelText("Envio do CH 1 para o AUX 1").getAttribute("aria-valuetext")).toBe("0,0 dB");
    expect(screen.getByLabelText("Envio do CH 2 para o AUX 1").getAttribute("aria-valuetext")).toBe("−50,0 dB");
    expect(document.body.textContent).not.toMatch(/\d\s*%/);
  });

  it("mexer no fader escreve o envio certo (AUX escolhido, canal certo)", async () => {
    logarComo("operador");
    render(<Retornos />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("tab", { name: "AUX 3" }));
    fireEvent.input(screen.getByLabelText("Envio do CH 4 para o AUX 3"), { target: { value: String(valorParaPosicao(1200, 1200)) } });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idEnvioAux(4, 3), valor: 1200 });
  });

  it("mute do AUX é invertido: mutar escreve 0, desmutar escreve 1", async () => {
    logarComo("operador");
    valorDe(idAux(1, "mute")).value = 1;
    render(<Retornos />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "Mutar" }));
    expect(enviarFalso).toHaveBeenLastCalledWith({ tipo: "definir", id: idAux(1, "mute"), valor: 0 });
    expect(screen.getByRole("button", { name: "Mutado" })).toBeTruthy();
    reiniciarComandos(); // o teste clica mais rápido que um dedo
    await u.click(screen.getByRole("button", { name: "Mutado" }));
    expect(enviarFalso).toHaveBeenLastCalledWith({ tipo: "definir", id: idAux(1, "mute"), valor: 1 });
  });

  it("sem a mesa lida os faders ficam travados", () => {
    logarComo("operador");
    estadoLido.value = false;
    render(<Retornos />);
    expect((screen.getByLabelText("Envio do CH 1 para o AUX 1") as HTMLInputElement).disabled).toBe(true);
  });

  it("tela larga mostra os faders de envio de todos os canais lado a lado; tela estreita, só um banco de 8", () => {
    logarComo("operador");
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1400 });
    const larga = render(<Retornos />);
    expect(screen.getAllByLabelText(/^Envio do CH \d+ para o AUX 1$/)).toHaveLength(24);
    expect(screen.queryByRole("tablist", { name: "Bancos de canais para envio" })).toBeNull();
    larga.unmount();

    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1000 });
    render(<Retornos />);
    expect(screen.getAllByLabelText(/^Envio do CH \d+ para o AUX 1$/)).toHaveLength(8);
    expect(screen.getByRole("tablist", { name: "Bancos de canais para envio" })).toBeTruthy();
  });

  it("o compressor do retorno liga e desliga, e mostra valores só de leitura", async () => {
    logarComo("operador");
    valorDe(idAux(1, "comp_on")).value = 0;
    valorDe(idAux(1, "comp_ganho")).value = 1230;
    render(<Retornos />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "Compressor" }));
    expect(screen.getByText("+3,0 dB")).toBeTruthy();
    await u.click(screen.getByRole("button", { name: "Compressor: desligado" }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idAux(1, "comp_on"), valor: 1 });
  });
});

describe("Meu retorno", () => {
  it("o músico abre direto no AUX 1 e não tem seletor de outros retornos", () => {
    logarComo("musico");
    render(<MeuRetorno />);
    expect(screen.getByText("AUX 1", { selector: "h1" })).toBeTruthy();
    expect(screen.queryByLabelText("Escolher retorno")).toBeNull();
  });

  it("quem tem vários AUX pode escolher; o volume geral usa a escala de fader (+10 dB no topo)", async () => {
    logarComo("operador");
    valorDe(idAux(2, "master_fader")).value = 1300;
    render(<MeuRetorno />);
    await userEvent.setup().selectOptions(screen.getByLabelText("Escolher retorno"), "2");
    expect(screen.getByText("AUX 2", { selector: "h1" })).toBeTruthy();
    expect(screen.getByLabelText("Volume geral do retorno").getAttribute("aria-valuetext")).toBe("+10,0 dB");
  });

  it("o fader escreve só no AUX do músico", () => {
    logarComo("musico");
    render(<MeuRetorno />);
    valorDe(idEnvioAux(5, 1)).value = 600;
    fireEvent.input(screen.getByLabelText("Envio do CH 5 para o AUX 1"), { target: { value: "0" } });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idEnvioAux(5, 1), valor: 0 });
    expect(screen.queryByLabelText(/para o AUX 2/)).toBeNull();
  });
});
