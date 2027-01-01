import { valorParaPosicao } from "../dominio/fader";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.hoisted(() => vi.fn<(mensagem: unknown) => boolean>(() => true));
vi.mock("../estado/controlador", () => ({ renomearAux: async (a: number, n: string) => (await import("../api/rest")).api.renomearAux(a, n), enviar: (mensagem: unknown) => enviarFalso(mensagem), conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" }));

vi.mock("./MonitorPessoal", () => ({ MonitorPessoal: () => null }));

import { ID_LINK_MAIN, idAux, idBalancePar, idEnvioAux, idPanPar } from "../dominio/ids";
import { canaisPorTela } from "../estado/canal";
import { masterLigado } from "../estado/linkMaster";
import { definirSoloAutomatico } from "../estado/soloAutomatico";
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
    await u.click(screen.getByRole("button", { name: "Compressor e saída" }));
    expect(screen.getByText("+3,0 dB")).toBeTruthy();
    await u.click(screen.getByRole("button", { name: "Compressor: desligado" }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idAux(1, "comp_on"), valor: 1 });
  });
});

describe("Retornos: quantos canais ver de cada vez", () => {
  const largura = (px: number) => Object.defineProperty(window, "innerWidth", { configurable: true, value: px });
  const canais = () => screen.getAllByLabelText(/^Envio do CH \d+ para o AUX 1$/).map((e) => Number(/\d+/.exec(e.getAttribute("aria-label") ?? "")?.[0]));
  const abas = (nome: string) => within(screen.getByRole("tablist", { name: nome })).getAllByRole("tab").map((t) => t.textContent);
  const quantidade = (n: number) => screen.getByRole("button", { name: `${n} canais por tela` });
  afterEach(() => largura(1024));

  it("PC: começa com os 24; com 4 aparecem seis grupos de canais, e a escolha fica guardada no aparelho", async () => {
    largura(1400);
    logarComo("operador");
    render(<Retornos />);
    expect(quantidade(24).getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(quantidade(4));
    expect(canais()).toEqual([1, 2, 3, 4]);
    expect(abas("Bancos de canais para envio")).toEqual(["1–4", "5–8", "9–12", "13–16", "17–20", "21–24"]);
    expect(JSON.parse(localStorage.getItem("mixer_por_tela") ?? "{}")).toEqual({ retornos: 4 });
  });

  it("trocar a quantidade ou o retorno não perde o lugar", async () => {
    largura(1000);
    logarComo("operador");
    render(<Retornos />);
    await userEvent.click(screen.getByRole("tab", { name: "17–24" }));
    await userEvent.click(quantidade(4));
    expect(canais()).toEqual([17, 18, 19, 20]);
    await userEvent.click(quantidade(12));
    expect(canais()).toEqual([13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24]);
    await userEvent.click(screen.getByRole("tab", { name: "AUX 2" }));
    expect(screen.getAllByLabelText(/^Envio do CH \d+ para o AUX 2$/)).toHaveLength(12);
    expect(screen.getByLabelText("Envio do CH 13 para o AUX 2")).toBeTruthy();
  });

  it("celular: 4 ou 8; a escolha feita no PC que não cabe aqui não vale", () => {
    largura(390);
    canaisPorTela.value = { retornos: 24 };
    logarComo("operador");
    render(<Retornos />);
    expect(canais()).toHaveLength(8);
    expect(within(screen.getByRole("group", { name: "Canais por tela" })).getAllByRole("button").map((b) => b.textContent)).toEqual(["4", "8"]);
  });

  it("celular: a fileira que rola de lado abre no primeiro canal do grupo, e ao mudar para 8 no canal que estava à vista", async () => {
    largura(390);
    logarComo("operador");
    const offset = vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockImplementation(function (this: HTMLElement) {
      return 100 + 70 * Array.from(this.parentElement?.children ?? []).indexOf(this); // cada faixa com 70 px
    });
    render(<Retornos />);
    const fileira = screen.getByRole("list", { name: "Envios dos canais para o AUX 1" });
    fileira.scrollLeft = 300; // a pessoa rolou até o fim
    await userEvent.click(screen.getByRole("tab", { name: "17–24" }));
    expect(fileira.scrollLeft).toBe(0);
    await userEvent.click(quantidade(4));
    await userEvent.click(screen.getByRole("tab", { name: "21–24" }));
    await userEvent.click(quantidade(8));
    expect(canais()).toEqual([17, 18, 19, 20, 21, 22, 23, 24]);
    expect(fileira.scrollLeft).toBe(280); // canal 21: quatro faixas adiante
    offset.mockRestore();
  });

  it("Meu retorno: o músico escolhe a dele, sem mudar a da tela Retornos", async () => {
    largura(390);
    logarComo("musico");
    render(<MeuRetorno />);
    expect(canais()).toHaveLength(8);
    await userEvent.click(quantidade(4));
    expect(canais()).toEqual([1, 2, 3, 4]);
    await userEvent.click(screen.getByRole("tab", { name: "21–24" }));
    expect(canais()).toEqual([21, 22, 23, 24]);
    expect(canaisPorTela.value).toEqual({ meu_retorno: 4 });
  });
});

describe("Meu retorno", () => {
  it("o músico abre direto no AUX 1 e não tem seletor de outros retornos", () => {
    logarComo("musico");
    render(<MeuRetorno />);
    expect(screen.getByText("AUX 1", { selector: "h1" })).toBeTruthy();
    expect(screen.queryByLabelText("Escolher retorno")).toBeNull();
  });

  it("com o par linkado, o músico vê o título do par, o PAN, o balance de cada instrumento e o Solo", () => {
    logarComo("musico");
    valorDe(ID_LINK_MAIN).value = 1; // AUX1&2 linkado
    valorDe(idPanPar(1)).value = 100;
    valorDe(idBalancePar(1, 1)).value = 130;
    valorDe(idAux(1, "solo")).value = 0;
    valorDe(idAux(1, "solo_b")).value = 0;
    render(<MeuRetorno />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("AUX 1 & 2 ⇄");
    expect((screen.getByLabelText("PAN") as HTMLInputElement).value).toBe("100");
    expect((screen.getByLabelText("Balance do CH 1") as HTMLInputElement).value).toBe("130");
    fireEvent.input(screen.getByLabelText("Balance do CH 1"), { target: { value: "60" } });
    return waitFor(() => expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idBalancePar(1, 1), valor: 60 }));
  });

  it("sem link o músico não vê PAN nem balance (o título fica AUX n)", () => {
    logarComo("musico");
    valorDe(ID_LINK_MAIN).value = 0;
    render(<MeuRetorno />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("AUX 1");
    expect(screen.queryByLabelText("PAN")).toBeNull();
    expect(screen.queryByLabelText("Balance do CH 1")).toBeNull();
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


describe("Retornos: solo, par de AUX linkado e solo automático (firmware 1.0.3)", () => {
  const soloA = idAux(1, "solo");
  const soloB = idAux(1, "solo_b");
  beforeEach(() => {
    reiniciarComandos();
    definirSoloAutomatico(false);
  });

  it("o botão Solo grava os dois IDs do solo do AUX e preserva o PRE do fone (bit 15)", async () => {
    logarComo("operador");
    valorDe(soloA).value = 0x8000; // fone em PRE, solo desligado
    valorDe(soloB).value = 0x8000;
    render(<Retornos />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "Solo" }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: soloA, valor: 0x8000 | 1200 });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: soloB, valor: 0x8000 | 1200 });
    expect(screen.getByRole("button", { name: "Solo ligado" }).getAttribute("aria-pressed")).toBe("true");
    await u.click(screen.getByRole("button", { name: "Solo ligado" }));
    await waitFor(() => expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: soloA, valor: 0x8000 }));
  });

  it("sem link, o par aparece como separado e não há balance nem PAN", () => {
    logarComo("operador");
    valorDe(ID_LINK_MAIN).value = 16; // só o MAIN L&R linkado: nenhum par de AUX
    render(<Retornos />);
    expect(screen.getByText("Sem link")).toBeTruthy();
    expect(screen.queryByLabelText("PAN do par")).toBeNull();
    expect(screen.queryByLabelText("Balance do CH 1 no par")).toBeNull();
  });

  it("com o par 1 linkado: PAN do par, balance de cada envio e marca nas abas; gravam e duplo toque centraliza", async () => {
    logarComo("operador");
    valorDe(ID_LINK_MAIN).value = 1 | 16; // par AUX1&2 e MAIN L&R
    valorDe(idBalancePar(1, 3)).value = 100;
    valorDe(idPanPar(1)).value = 100;
    render(<Retornos />);
    expect(screen.getByRole("group", { name: "Par linkado AUX 1 & 2" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /^AUX 1/ }).textContent).toContain("⇄");
    expect(screen.getByRole("tab", { name: /^AUX 3/ }).textContent).not.toContain("⇄");
    expect(screen.getAllByLabelText(/^Balance do CH \d+ no par$/)).toHaveLength(8); // banco 1–8 (nas telas largas, os 24 canais)
    expect(screen.getByLabelText("Balance do DIGI no par")).toBeTruthy();

    fireEvent.input(screen.getByLabelText("Balance do CH 3 no par"), { target: { value: "130" } });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idBalancePar(1, 3), valor: 130 });
    expect(screen.getByLabelText("Balance do CH 3 no par").closest("label")!.querySelector("output")!.textContent).toBe("R 30");
    fireEvent.input(screen.getByLabelText("PAN do par"), { target: { value: "80" } });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idPanPar(1), valor: 80 });
    fireEvent.dblClick(screen.getByLabelText("Balance do CH 3 no par"));
    await waitFor(() => expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idBalancePar(1, 3), valor: 100 })); // escritas rápidas no mesmo ID chegam logo depois

    // o DIGI é estéreo: o balance vai para a fonte 25 (L) e a 26 (R)
    fireEvent.input(screen.getByLabelText("Balance do DIGI no par"), { target: { value: "90" } });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idBalancePar(1, 25), valor: 90 });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idBalancePar(1, 26), valor: 90 });
  });

  it("solo automático: ao escolher o retorno o solo liga, ao trocar passa para o novo e ao sair desliga", async () => {
    logarComo("operador");
    definirSoloAutomatico(true);
    const r = render(<Retornos />);
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idAux(1, "solo"), valor: 1200 });
    await userEvent.setup().click(screen.getByRole("tab", { name: /^AUX 2/ }));
    // o painel junta escritas rápidas no mesmo ID (50 ms): com a máquina ocupada elas chegam um pouco depois
    await waitFor(() => expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idAux(1, "solo"), valor: 0 }));
    await waitFor(() => expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idAux(2, "solo"), valor: 1200 }));
    r.unmount();
    // o painel junta escritas rápidas no mesmo ID (no máximo 20 por segundo): o desligar chega logo depois
    await waitFor(() => expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idAux(2, "solo_b"), valor: 0 }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idAux(2, "solo"), valor: 0 });
    definirSoloAutomatico(false);
  });

  it("o link de um par de AUX não faz o painel achar que o MAIN L&R está linkado", () => {
    valorDe(ID_LINK_MAIN).value = 8; // só o par AUX7&8
    expect(masterLigado()).toBe(false);
    valorDe(ID_LINK_MAIN).value = 8 | 16;
    expect(masterLigado()).toBe(true);
    valorDe(ID_LINK_MAIN).value = 0;
    expect(masterLigado()).toBe(false);
  });
});


describe("Retornos: fase, modo, atraso e limiter do AUX (firmware 1.0.3)", () => {
  const abrir = async () => {
    logarComo("operador");
    render(<Retornos />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Compressor e saída" }));
  };
  const escritas = () => enviarFalso.mock.calls.map((c) => c[0] as { tipo: string; id: number; valor: number }).filter((m) => m.tipo === "definir");
  beforeEach(() => {
    reiniciarComandos();
    valorDe(ID_LINK_MAIN).value = 0;
    for (let k = 1; k <= 8; k++) {
      valorDe(idAux(k, "fase")).value = 1;
      valorDe(idAux(k, "modo_saida")).value = 0;
      valorDe(idAux(k, "delay")).value = 0;
    }
  });

  it("a fase inverte (1 -> 0) e o modo subgrupo liga só o bit 13", async () => {
    await abrir();
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "Fase invertida: não" }));
    expect(escritas()).toContainEqual({ tipo: "definir", id: idAux(1, "fase"), valor: 0 });
    await u.click(screen.getByRole("button", { name: "Modo: AUX" }));
    expect(escritas()).toContainEqual({ tipo: "definir", id: idAux(1, "modo_saida"), valor: 0x2000 });
  });

  it("o limiter liga o bit 7 e o ceiling mexe só nos bits 8..12, sem tirar o subgrupo", async () => {
    valorDe(idAux(1, "modo_saida")).value = 0x2000; // já é subgrupo
    await abrir();
    const u = userEvent.setup();
    expect((screen.getByLabelText("Ceiling do limiter do AUX 1") as HTMLInputElement).disabled).toBe(true);
    await u.click(screen.getByRole("button", { name: "Limiter: desligado" }));
    expect(escritas()).toContainEqual({ tipo: "definir", id: idAux(1, "modo_saida"), valor: 0x2080 });
    fireEvent.input(screen.getByLabelText("Ceiling do limiter do AUX 1"), { target: { value: "31" } });
    await waitFor(() => expect(escritas()).toContainEqual({ tipo: "definir", id: idAux(1, "modo_saida"), valor: 0x2000 | 0x80 | (31 << 8) }));
  });

  it("o atraso do AUX vai de 0 a 40,0 ms (décimos de ms)", async () => {
    await abrir();
    const campo = screen.getByLabelText("Atraso do AUX 1") as HTMLInputElement;
    expect(campo.max).toBe("400");
    fireEvent.input(campo, { target: { value: "25" } });
    await waitFor(() => expect(escritas()).toContainEqual({ tipo: "definir", id: idAux(1, "delay"), valor: 25 }));
    expect(screen.getByText("Atraso: 2,5 ms")).toBeTruthy();
  });

  it("com o par linkado, a fase e o modo valem para os dois AUX (como o app oficial)", async () => {
    valorDe(ID_LINK_MAIN).value = 1; // AUX1&2
    await abrir();
    expect(screen.getByText(/AUX 1 e 2 estão linkados/)).toBeTruthy();
    await userEvent.setup().click(screen.getByRole("button", { name: "Fase invertida: não" }));
    expect(escritas()).toEqual(expect.arrayContaining([{ tipo: "definir", id: idAux(1, "fase"), valor: 0 }, { tipo: "definir", id: idAux(2, "fase"), valor: 0 }]));
  });
});

describe("Retornos: mute e solo valem para o par de AUX linkado", () => {
  const escritas = () => enviarFalso.mock.calls.map((c) => c[0] as { tipo: string; id: number; valor: number }).filter((m) => m.tipo === "definir");
  beforeEach(() => {
    reiniciarComandos();
    valorDe(ID_LINK_MAIN).value = 1; // AUX1&2
    for (const k of [1, 2]) {
      valorDe(idAux(k, "mute")).value = 1;
      valorDe(idAux(k, "solo")).value = 0;
      valorDe(idAux(k, "solo_b")).value = 0;
    }
  });

  it("mutar um AUX do par muta os dois (0 = mutado)", async () => {
    logarComo("operador");
    render(<Retornos />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Mutar" }));
    expect(escritas()).toEqual(expect.arrayContaining([{ tipo: "definir", id: idAux(1, "mute"), valor: 0 }, { tipo: "definir", id: idAux(2, "mute"), valor: 0 }]));
  });

  it("o Solo de um AUX do par liga o solo dos dois", async () => {
    logarComo("operador");
    render(<Retornos />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Solo" }));
    for (const k of [1, 2]) {
      expect(escritas()).toEqual(expect.arrayContaining([{ tipo: "definir", id: idAux(k, "solo"), valor: 1200 }, { tipo: "definir", id: idAux(k, "solo_b"), valor: 1200 }]));
    }
  });

  it("sem link, o mute vale só para o AUX escolhido", async () => {
    valorDe(ID_LINK_MAIN).value = 0;
    logarComo("operador");
    render(<Retornos />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Mutar" }));
    expect(escritas().filter((m) => m.id === idAux(2, "mute"))).toEqual([]);
  });
});

describe("Retornos: compressor do AUX editável (firmware 1.0.3)", () => {
  const escritas = () => enviarFalso.mock.calls.map((c) => c[0] as { tipo: string; id: number; valor: number }).filter((m) => m.tipo === "definir");
  beforeEach(() => {
    reiniciarComandos();
    valorDe(ID_LINK_MAIN).value = 0;
    valorDe(idAux(1, "comp_on")).value = 1;
    valorDe(idAux(1, "comp_ratio")).value = 100;
    valorDe(idAux(1, "comp_attack")).value = 100;
    valorDe(idAux(1, "comp_release")).value = 5000;
    valorDe(idAux(1, "comp_threshold")).value = 0;
    valorDe(idAux(1, "comp_ganho")).value = 1200;
    valorDe(idAux(1, "modo_saida")).value = 0;
  });
  const abrir = async () => {
    logarComo("operador");
    render(<Retornos />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Compressor e saída" }));
  };

  it("ratio, attack, release, threshold e ganho gravam nos IDs do AUX", async () => {
    await abrir();
    fireEvent.input(screen.getByLabelText("Ratio"), { target: { value: "300" } });
    fireEvent.input(screen.getByLabelText("Attack"), { target: { value: "50" } });
    fireEvent.input(screen.getByLabelText("Release"), { target: { value: "2000" } });
    fireEvent.input(screen.getByLabelText("Threshold"), { target: { value: "-20" } });
    fireEvent.input(screen.getByLabelText("Ganho"), { target: { value: "1250" } });
    await waitFor(() => {
      const e = escritas();
      expect(e).toContainEqual({ tipo: "definir", id: idAux(1, "comp_ratio"), valor: 300 });
      expect(e).toContainEqual({ tipo: "definir", id: idAux(1, "comp_attack"), valor: 50 });
      expect(e).toContainEqual({ tipo: "definir", id: idAux(1, "comp_release"), valor: 2000 });
      expect(e).toContainEqual({ tipo: "definir", id: idAux(1, "comp_threshold"), valor: 0x8000 | 200 });
      expect(e).toContainEqual({ tipo: "definir", id: idAux(1, "comp_ganho"), valor: 1250 });
    });
  });

  it("o detector RMS liga só o bit 6 da palavra de modo e preserva limiter e ceiling", async () => {
    valorDe(idAux(1, "modo_saida")).value = 0x0080 | (5 << 8);
    await abrir();
    await userEvent.setup().click(screen.getByRole("button", { name: /RMS/ }));
    expect(escritas()).toContainEqual({ tipo: "definir", id: idAux(1, "modo_saida"), valor: 0x0080 | (5 << 8) | 0x0040 });
  });
});

describe("Retornos: EQ gráfico do AUX em tela cheia", () => {
  it("tem botão próprio, abre em tela cheia com as 15 bandas e o toque sem arrastar não muda nada", async () => {
    const { idGeqAux } = await import("../dominio/ids");
    logarComo("operador");
    for (let b = 1; b <= 15; b++) valorDe(idGeqAux(1, b)).value = 500;
    render(<Retornos />);
    await userEvent.setup().click(screen.getByRole("button", { name: "EQ gráfico do AUX 1" }));
    const d = screen.getByRole("dialog", { name: /EQ gráfico/ });
    expect(d.className).toContain("modal-cheia");
    const bandas = within(d).getAllByRole("slider", { name: /^GEQ .* Hz$/ });
    expect(bandas).toHaveLength(15);
    enviarFalso.mockClear();
    fireEvent.pointerDown(bandas[8]!, { pointerId: 1, clientX: 10, clientY: 10 });
    fireEvent.pointerUp(bandas[8]!, { pointerId: 1, clientX: 10, clientY: 10 });
    expect(enviarFalso).not.toHaveBeenCalled(); // tocar não pula para onde o dedo encostou
    fireEvent.keyDown(bandas[8]!, { key: "ArrowUp" });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idGeqAux(1, 9), valor: 505 });
  });

  it("o modal Compressor e saída não tem mais o GEQ espremido", async () => {
    logarComo("operador");
    render(<Retornos />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Compressor e saída" }));
    expect(screen.queryAllByRole("slider", { name: /^GEQ .* Hz$/ })).toHaveLength(0);
  });
});

