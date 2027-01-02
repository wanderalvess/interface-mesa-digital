import { valorParaPosicao } from "../dominio/fader";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.hoisted(() => vi.fn<(mensagem: unknown) => boolean>(() => true));
vi.mock("../estado/controlador", async () => ({ canal48v: async (c: number, l: boolean, k: boolean) => (await import("../api/rest")).api.canal48v(c, l, k), enviar: (mensagem: unknown) => enviarFalso(mensagem), conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" }));

import { ConfirmacaoRaiz } from "../componentes/Confirmacao";
import { ID_LINK_MAIN, ID_MASTER, idAux, idCanal, idEnvioAux, idEqCanal } from "../dominio/ids";
import { ajustesCopiados, canalSelecionado, reiniciarCanal, secaoCanal, visaoMixer } from "../estado/canal";
import { reiniciarComandos } from "../estado/comandos";
import { valorDe } from "../estado/mesa";
import { telaAtual } from "../estado/roteador";
import { json, limparEstado, logarComo, mesaLida, simularRest } from "../testes/util";
import { Canal } from "./Canal";
import { Mixer, reiniciarMixer } from "./Mixer";

function largura(w: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: w });
}

function montar(tela: "mixer" | "canal") {
  return render(
    <>
      {tela === "mixer" ? <Mixer /> : <Canal />}
      <ConfirmacaoRaiz />
    </>,
  );
}

const desabilitado = (el: HTMLElement) => (el as HTMLInputElement).disabled;

beforeEach(() => {
  limparEstado();
  reiniciarCanal();
  reiniciarMixer();
  visaoMixer.value = "geral"; // os testes abaixo olham a visão compacta (24 canais); a detalhada tem testes próprios
  enviarFalso.mockClear();
  mesaLida();
  largura(1400);
  for (let c = 1; c <= 24; c++) {
    for (const t of ["fader", "mute", "solo", "pan", "48v", "ganho", "fase", "atraso", "gate", "gate_threshold", "compressor", "comp_ratio", "comp_ganho"])
      valorDe(idCanal(c, t)).value = t === "mute" || t === "fase" ? 1 : t === "pan" ? 100 : t === "comp_ratio" ? 200 : 0;
    for (let k = 1; k <= 8; k++) valorDe(idEnvioAux(c, k)).value = 0;
  }
  valorDe(ID_MASTER.fader_l).value = 1200;
  valorDe(ID_MASTER.fader_r).value = 1200;
  valorDe(ID_MASTER.mute_l).value = 1;
  valorDe(ID_MASTER.mute_r).value = 1;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Mixer: o que cada perfil vê", () => {
  it("voluntário: 24 faders, sem Master, sem DCA, sem silenciar tudo", () => {
    logarComo("basico");
    montar("mixer");
    expect(screen.getAllByLabelText(/^Volume do canal \d+$/)).toHaveLength(24);
    expect(screen.queryByLabelText("Volume Master L/R")).toBeNull();
    expect(screen.queryByLabelText(/Volume do DCA/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Silenciar tudo" })).toBeNull();
    expect(screen.queryByLabelText("Abrir o equalizador da saída")).toBeNull();
  });

  it("leitura: vê tudo travado (só olha)", async () => {
    logarComo("leitura");
    montar("mixer");
    expect(screen.getByText(/Só leitura/)).toBeTruthy();
    expect(screen.getAllByLabelText(/^Volume do canal \d+$/).every(desabilitado)).toBe(true);
    expect(desabilitado(screen.getByRole("button", { name: "Mutar canal 1" }))).toBe(true);
    expect(desabilitado(screen.getByLabelText("Volume Master L"))).toBe(true);
  });

  it("perfil com só alguns canais vê só esses", () => {
    logarComo("basico", { canais: [2, 7] });
    montar("mixer");
    expect(screen.getAllByLabelText(/^Volume do canal \d+$/).map((e) => e.getAttribute("aria-label"))).toEqual(["Volume do canal 2", "Volume do canal 7"]);
  });

  it("celular: bancos de 6 canais e aba DCA para quem tem Master", async () => {
    largura(400);
    logarComo("operador");
    montar("mixer");
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Canais 1–6", "7–12", "13–18", "19–24", "AUX 1–8", "MASTER", "DIGI", "DCA"]);
    expect(screen.getAllByLabelText(/^Volume do canal \d+$/)).toHaveLength(6);
    await userEvent.setup().click(screen.getByRole("tab", { name: "DCA" }));
    expect(screen.getAllByLabelText(/Volume do DCA/)).toHaveLength(4);
  });

  it("tela estreita: Master vira a aba MASTER; tela larga: fica ao lado", async () => {
    logarComo("operador");
    largura(400);
    montar("mixer");
    expect(screen.queryByLabelText("Volume Master L")).toBeNull();
    await userEvent.setup().click(screen.getByRole("tab", { name: "MASTER" }));
    expect(screen.getByLabelText("Volume Master L")).toBeTruthy();
    expect(screen.getByLabelText("Volume Master R")).toBeTruthy();
  });

  it("nível sempre em dB, nunca em %", async () => {
    logarComo("operador");
    montar("mixer");
    expect(screen.getByLabelText("Volume Master L").getAttribute("aria-valuetext")).toBe("0,0 dB");
    expect(document.body.textContent).not.toMatch(/\d\s*%/);
  });
});

describe("Mixer: quantos canais ver de cada vez", () => {
  const faders = () => screen.getAllByLabelText(/^Volume do canal \d+$/).map((e) => Number(/\d+/.exec(e.getAttribute("aria-label") ?? "")?.[0]));
  const quantidade = (n: number) => screen.getByRole("button", { name: `${n} canais por tela` });

  it("Geral: 4, 8, 12 ou 24; a escolha muda as abas e fica guardada no aparelho", async () => {
    logarComo("operador");
    montar("mixer");
    expect(quantidade(24).getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(quantidade(4));
    expect(faders()).toEqual([1, 2, 3, 4]);
    expect(screen.getAllByRole("tab").slice(0, 6).map((t) => t.textContent)).toEqual(["Canais 1–4", "5–8", "9–12", "13–16", "17–20", "21–24"]);
    expect(JSON.parse(localStorage.getItem("mixer_por_tela") ?? "{}")).toEqual({ geral: 4 });
    await userEvent.click(quantidade(12));
    expect(faders()).toHaveLength(12);
    expect(screen.getByRole("tab", { name: "DCA" })).toBeTruthy(); // fora da grade dos 24, o DCA volta a ter aba
  });

  it("trocar a quantidade não perde o lugar: o canal escolhido, ou o primeiro da tela, continua à vista", async () => {
    logarComo("operador");
    canalSelecionado.value = 18;
    montar("mixer");
    await userEvent.click(quantidade(4));
    expect(faders()).toEqual([17, 18, 19, 20]);
    await userEvent.click(screen.getByRole("tab", { name: "9–12" }));
    await userEvent.click(quantidade(8));
    expect(faders()).toEqual([9, 10, 11, 12, 13, 14, 15, 16]);
    await userEvent.click(quantidade(24));
    expect(faders()).toHaveLength(24);
  });

  it("Detalhada: 4 ou 8, sem mudar a quantidade da Geral", async () => {
    visaoMixer.value = "detalhada";
    logarComo("operador");
    montar("mixer");
    expect(screen.queryByRole("button", { name: "24 canais por tela" })).toBeNull();
    await userEvent.click(quantidade(4));
    expect(faders()).toEqual([1, 2, 3, 4]);
    await userEvent.click(screen.getByRole("button", { name: "Geral" }));
    expect(faders()).toHaveLength(24);
  });

  it("celular: 4 ou 6; quem só tem 3 canais não vê a escolha", async () => {
    largura(390);
    logarComo("operador");
    const { unmount } = montar("mixer");
    expect(faders()).toHaveLength(6);
    await userEvent.click(quantidade(4));
    expect(faders()).toHaveLength(4);
    unmount();
    logarComo("basico", { canais: [1, 2, 3] });
    montar("mixer");
    expect(faders()).toEqual([1, 2, 3]);
    expect(screen.queryByRole("group", { name: "Canais por tela" })).toBeNull();
  });
});

describe("Mixer: Limpar solo", () => {
  it("só aparece com solo ligado e desliga o solo de todos os canais em solo", async () => {
    logarComo("operador");
    montar("mixer");
    expect(screen.queryByRole("button", { name: /^Limpar solo/ })).toBeNull();
    valorDe(idCanal(3, "solo")).value = 1200;
    valorDe(idCanal(7, "solo")).value = 1200;
    const botao = await screen.findByRole("button", { name: /^Limpar solo \(2 canais/ });
    await userEvent.setup().click(botao);
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idCanal(3, "solo"), valor: 0 });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idCanal(7, "solo"), valor: 0 });
    expect(enviarFalso.mock.calls.filter(([m]) => (m as { tipo: string }).tipo === "definir")).toHaveLength(2); // só os que estavam em solo
  });

  it("perfil só leitura não vê o botão; perfil com alguns canais só limpa os dele", async () => {
    valorDe(idCanal(1, "solo")).value = 1200;
    logarComo("leitura");
    montar("mixer");
    expect(screen.queryByRole("button", { name: /^Limpar solo/ })).toBeNull();
    cleanup();
    logarComo("basico", { canais: [2, 3] });
    valorDe(idCanal(2, "solo")).value = 1200;
    montar("mixer");
    await userEvent.setup().click(screen.getByRole("button", { name: /^Limpar solo \(1 canal/ }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idCanal(2, "solo"), valor: 0 });
    expect(enviarFalso).not.toHaveBeenCalledWith({ tipo: "definir", id: idCanal(1, "solo"), valor: 0 });
  });

  it("fone em PRE (bit 15 do solo, 1.0.3): não conta como solo ligado e limpar ou ligar o solo mantém o PRE", async () => {
    logarComo("operador");
    valorDe(idCanal(1, "solo")).value = 0x8000; // fone em PRE, solo desligado
    valorDe(idCanal(2, "solo")).value = 0x8000 | 1200; // fone em PRE, solo ligado
    montar("mixer");
    const botao = await screen.findByRole("button", { name: /^Limpar solo \(1 canal/ });
    await userEvent.setup().click(botao);
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idCanal(2, "solo"), valor: 0x8000 });
    expect(enviarFalso).not.toHaveBeenCalledWith(expect.objectContaining({ id: idCanal(1, "solo") }));
    await userEvent.setup().click(screen.getByRole("button", { name: "Solo do canal 1" }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idCanal(1, "solo"), valor: 0x8000 | 1200 });
  });
});

describe("Mixer: visão detalhada (como a mesa)", () => {
  beforeEach(() => {
    visaoMixer.value = "detalhada";
    for (const k of [1, 2, 3, 4, 5, 6, 7, 8]) valorDe(idEnvioAux(1, k)).value = 0;
    valorDe(idCanal(1, "ganho")).value = 10;
    valorDe(idCanal(1, "pan")).value = 100;
    valorDe(idCanal(1, "fx1")).value = 0;
    valorDe(idCanal(1, "main_l")).value = 1200;
  });

  it("8 canais por tela, cada um com ganho, 48 V, M, S, pan e os envios (AUX 1–8, FX, MAIN) na mesma tela", () => {
    logarComo("operador");
    montar("mixer");
    expect(screen.getAllByLabelText(/^Volume do canal \d+$/)).toHaveLength(8);
    expect(screen.getAllByLabelText("GAIN", { selector: "input" })).toHaveLength(8);
    expect(screen.getAllByLabelText("PAN", { selector: "input" })).toHaveLength(8);
    for (const k of [1, 2, 3, 4, 5, 6, 7, 8]) expect(screen.getByLabelText(`Envio do CH 1 para o AUX ${k}`)).toBeTruthy();
    for (const d of ["FX 1", "FX 2", "MAIN L", "MAIN R"]) expect(screen.getByLabelText(`Envio do CH 1 para ${d}`)).toBeTruthy();
    expect(screen.getByRole("button", { name: /^48 V do canal 1/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Mutar canal 1" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Solo do canal 1" })).toBeTruthy();
    // a faixa de medidores dos AUX e do Master fica sempre visível
    expect(screen.getByRole("group", { name: "Medidores dos AUX e do Master" })).toBeTruthy();
  });

  it("cada canal mostra o EQ em miniatura e as luzes de gate e compressor, como a mesa", () => {
    valorDe(idCanal(1, "gate")).value = 1;
    logarComo("operador");
    montar("mixer");
    expect(screen.getAllByRole("img", { name: /^Curva do EQ do canal \d+$/ })).toHaveLength(8);
    expect(screen.getByRole("img", { name: /Gate do canal 1: ligado/ }).classList.contains("ligado")).toBe(true);
    expect(screen.getAllByRole("img", { name: /^Compressor do canal \d+/ })).toHaveLength(8);
  });

  it("a visão geral (24 canais) também mostra o EQ em miniatura e as luzes", () => {
    visaoMixer.value = "geral";
    logarComo("operador");
    montar("mixer");
    expect(screen.getAllByRole("img", { name: /^Curva do EQ do canal \d+$/ })).toHaveLength(24);
  });

  it("quem não mexe em EQ nem em dinâmica (voluntário) não vê a miniatura nem as luzes", () => {
    logarComo("basico");
    montar("mixer");
    expect(screen.queryByRole("img", { name: /^Curva do EQ do canal/ })).toBeNull();
    expect(screen.queryByRole("img", { name: /^Gate do canal/ })).toBeNull();
  });

  it("o envio de um AUX escreve o ID certo, sem abrir a tela do canal", () => {
    logarComo("operador");
    montar("mixer");
    fireEvent.input(screen.getByLabelText("Envio do CH 1 para o AUX 3"), { target: { value: String(valorParaPosicao(1000, 1200)) } });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idEnvioAux(1, 3), valor: 1000 });
    expect(telaAtual.value).not.toBe("canal");
  });

  it("voluntário vê só fader, M e S (sem ganho, pan, 48 V nem envios); troca para a geral e volta", async () => {
    logarComo("basico");
    montar("mixer");
    expect(screen.getAllByLabelText(/^Volume do canal \d+$/).length).toBeGreaterThan(0);
    expect(screen.queryByLabelText("GAIN", { selector: "input" })).toBeNull();
    expect(screen.queryByLabelText("PAN", { selector: "input" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^48 V do canal/ })).toBeNull();
    expect(screen.queryByLabelText(/^Envio do CH 1/)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Geral" }));
    expect(visaoMixer.value).toBe("geral");
  });

  it("ligar o 48 V pede confirmação de condensador (nunca liga direto)", async () => {
    logarComo("operador");
    montar("mixer");
    await userEvent.click(screen.getByRole("button", { name: /^48 V do canal 1/ }));
    expect(screen.getByText(/Só ligue se o microfone deste canal for condensador/)).toBeTruthy();
    expect(enviarFalso).not.toHaveBeenCalled();
  });

  it("em tela estreita volta para a visão compacta (a detalhada não cabe)", () => {
    largura(600);
    logarComo("operador");
    montar("mixer");
    expect(screen.queryByRole("group", { name: "Medidores dos AUX e do Master" })).toBeNull();
    expect(screen.queryByRole("group", { name: "Visão do mixer" })).toBeNull();
  });
});

describe("Mixer: comandos", () => {
  it("mute é invertido: mutar escreve 0", async () => {
    logarComo("operador");
    montar("mixer");
    await userEvent.setup().click(screen.getByRole("button", { name: "Mutar canal 3" }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idCanal(3, "mute"), valor: 0 });
  });

  it("Master tem L e R separados; com o LINK ligado (ou sem leitura) um move o outro", async () => {
    logarComo("operador");
    montar("mixer");
    expect(screen.getByLabelText("Volume Master R")).toBeTruthy();
    fireEvent.input(screen.getByLabelText("Volume Master L"), { target: { value: String(valorParaPosicao(1000, 1300)) } });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: ID_MASTER.fader_l, valor: 1000 });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: ID_MASTER.fader_r, valor: 1000 });
    await userEvent.setup().click(screen.getByRole("button", { name: "Mutar Master L" }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: ID_MASTER.mute_l, valor: 0 });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: ID_MASTER.mute_r, valor: 0 });
  });

  it("com o LINK desligado, L e R andam sozinhos", async () => {
    valorDe(ID_LINK_MAIN).value = 0;
    logarComo("operador");
    montar("mixer");
    fireEvent.input(screen.getByLabelText("Volume Master R"), { target: { value: String(valorParaPosicao(900, 1300)) } });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: ID_MASTER.fader_r, valor: 900 });
    expect(enviarFalso).not.toHaveBeenCalledWith({ tipo: "definir", id: ID_MASTER.fader_l, valor: 900 });
    await userEvent.setup().click(screen.getByRole("button", { name: "Mutar Master R" }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: ID_MASTER.mute_r, valor: 0 });
    expect(enviarFalso).not.toHaveBeenCalledWith({ tipo: "definir", id: ID_MASTER.mute_l, valor: 0 });
  });

  it("aba AUX 1–8 mostra um fader e um mute por retorno e escreve no master do auxiliar", async () => {
    logarComo("operador");
    montar("mixer");
    await userEvent.setup().click(screen.getByRole("tab", { name: "AUX 1–8" }));
    expect(screen.getAllByLabelText(/^Volume do AUX \d$/)).toHaveLength(8);
    fireEvent.input(screen.getByLabelText("Volume do AUX 3"), { target: { value: String(valorParaPosicao(1000, 1300)) } });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idAux(3, "master_fader"), valor: 1000 });
  });

  it("silenciar tudo pede confirmação própria e só então manda; depois oferece desmutar", async () => {
    const confirmNativo = vi.fn(() => true);
    vi.stubGlobal("confirm", confirmNativo);
    logarComo("operador");
    montar("mixer");
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "Silenciar tudo" }));
    const dialogo = await screen.findByRole("dialog", { name: "Silenciar tudo?" });
    expect(enviarFalso).not.toHaveBeenCalledWith({ tipo: "silenciar_tudo" });
    await u.click(within(dialogo).getByRole("button", { name: "Silenciar tudo" }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "silenciar_tudo" });
    await u.click(screen.getByRole("button", { name: "Desmutar tudo" }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "desmutar_tudo" });
    expect(confirmNativo).not.toHaveBeenCalled();
  });

  it("tocar no nome do canal abre a tela do canal; leitura só seleciona", async () => {
    logarComo("operador");
    const r = montar("mixer");
    await userEvent.setup().click(screen.getByRole("button", { name: /^Canal 5:/ }));
    expect(canalSelecionado.value).toBe(5);
    expect(telaAtual.value).toBe("canal");
    r.unmount();
    telaAtual.value = "mixer";
    logarComo("leitura");
    montar("mixer");
    await userEvent.setup().click(screen.getByRole("button", { name: /^Canal 6:/ }));
    expect(canalSelecionado.value).toBe(6);
    expect(telaAtual.value).toBe("mixer");
  });
});

describe("Canal: o que cada perfil vê", () => {
  it("voluntário: mexe só em volume, mute e solo (sem pan, atraso, ganho, 48 V nem envios); EQ, gate e compressor só para ver", () => {
    logarComo("basico");
    montar("canal");
    expect(screen.getByLabelText("Volume do canal 1")).toBeTruthy();
    for (const t of [/Panorâmico/, /Ganho de entrada/, /Atraso/, /48 V/, /Envios/, /Renomear/, /Voltar ao neutro/, /Copiar/]) expect(screen.queryByText(t)).toBeNull();
    expect(screen.getAllByText(/Só para ver/).length).toBeGreaterThan(0);
  });

  it("operador vê entrada, EQ, dinâmica e envios; renomear é só do administrador", () => {
    logarComo("operador");
    montar("canal");
    for (const t of [/Panorâmico/, /Ganho de entrada/, /Gate/, /Envios deste canal/]) expect(screen.getAllByText(t).length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Renomear" })).toBeNull();
  });

  it("setas de canal: anda só entre os canais liberados e trava nas pontas", async () => {
    logarComo("basico", { canais: [2, 7, 9] });
    montar("canal");
    expect(canalSelecionado.value).toBe(1); // ainda não escolheu: a tela mostra o primeiro liberado
    const anterior = () => screen.getByRole("button", { name: "Canal anterior" }) as HTMLButtonElement;
    const proximo = () => screen.getByRole("button", { name: "Próximo canal" }) as HTMLButtonElement;
    expect(anterior().disabled).toBe(true);
    await userEvent.click(proximo());
    expect(canalSelecionado.value).toBe(7);
    await userEvent.click(proximo());
    expect(canalSelecionado.value).toBe(9);
    expect(proximo().disabled).toBe(true);
    await userEvent.click(anterior());
    expect(canalSelecionado.value).toBe(7);
  });

  it("seções em abas ao lado da faixa fixa: o operador vê Entrada, EQ, Dinâmica, Presets, Envios e Grupos; troca sem sair da tela", async () => {
    logarComo("operador");
    montar("canal");
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(expect.arrayContaining(["Resumo", "Entrada", "EQ", "Dinâmica", "Presets", "Envios", "Grupos e cópia"]));
    expect(screen.getByRole("tab", { name: "Resumo" }).getAttribute("aria-selected")).toBe("true");
    await userEvent.click(screen.getByRole("tab", { name: "EQ" }));
    expect(secaoCanal.value).toBe("eq");
    expect(screen.getAllByLabelText("Curva do EQ do canal 1").length).toBeGreaterThan(0);
    expect(screen.getByRole("tab", { name: "EQ" }).getAttribute("aria-selected")).toBe("true");
  });

  it("presets ficam na aba própria, fora da Dinâmica", async () => {
    logarComo("operador");
    const { container } = montar("canal");
    await userEvent.click(screen.getByRole("tab", { name: "Presets" }));
    expect(secaoCanal.value).toBe("presets");
    expect(container.querySelector(".secao-presets")!.classList.contains("ativa")).toBe(true);
    expect(container.querySelector(".secao-presets")!.textContent).toContain("Aplicar um preset");
    expect(container.querySelector(".secao-dinamica")!.textContent).not.toMatch(/preset/i);
  });

  it("resumo do canal: prévia de gate, atraso, EQ e compressor, e cada bloco abre o editor", async () => {
    logarComo("operador");
    montar("canal");
    for (const nome of ["Resumo do gate", "Resumo do atraso", "Resumo do EQ", "Resumo do compressor"]) expect(screen.getByLabelText(nome)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Abrir o compressor" }));
    expect(secaoCanal.value).toBe("dinamica");
    await userEvent.click(screen.getByRole("tab", { name: "Resumo" }));
    await userEvent.click(screen.getByRole("button", { name: "Abrir o EQ" }));
    expect(secaoCanal.value).toBe("eq");
  });

  it("dinâmica do 1.0.3: decaimento em ms, detector PEAK/RMS no bit 6 e sidechain do gate e do compressor", async () => {
    logarComo("operador");
    valorDe(idCanal(1, "gate_decay")).value = 6;
    valorDe(idCanal(1, "comp_detector")).value = 0x02; // um bit que não conhecemos precisa ficar como está
    valorDe(idCanal(1, "gate_sidechain")).value = 0;
    valorDe(idCanal(1, "comp_sidechain")).value = 0;
    montar("canal");
    await userEvent.click(screen.getByRole("tab", { name: "Dinâmica" }));
    expect(screen.getByText("6 ms")).toBeTruthy();
    expect(idCanal(9, "gate_sidechain")).toBe(0x2232); // capturado no app oficial
    expect(idCanal(16, "comp_sidechain")).toBe(0x23ff);
    expect(idCanal(16, "comp_detector")).toBe(0x0404);

    await userEvent.click(screen.getByRole("button", { name: "RMS · suave" }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idCanal(1, "comp_detector"), valor: 0x42 });

    const [seletorGate, seletorComp] = screen.getAllByRole("combobox", { name: "Sidechain" }) as HTMLSelectElement[];
    expect(seletorGate!.querySelector('option[value="1"]')!.hasAttribute("disabled")).toBe(true); // o próprio canal fica de fora
    fireEvent.change(seletorGate!, { target: { value: "5" } });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idCanal(1, "gate_sidechain"), valor: 5 });
    fireEvent.change(seletorComp!, { target: { value: "25" } });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idCanal(1, "comp_sidechain"), valor: 25 });
  });

  it("voluntário vê as abas Resumo, EQ e Dinâmica, sem Entrada, Envios nem Grupos", () => {
    logarComo("basico");
    montar("canal");
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(expect.arrayContaining(["Resumo", "EQ", "Dinâmica"]));
    for (const nome of ["Entrada", "Presets", "Envios", "Grupos e cópia"]) expect(screen.queryByRole("tab", { name: nome })).toBeNull();
    expect(screen.getByLabelText("Volume do canal 1")).toBeTruthy();
  });

  it("envios para AUX só dos retornos liberados", () => {
    logarComo("basico", { retornos: [2] });
    montar("canal");
    expect(screen.getByLabelText("Envio do CH 1 para AUX 2")).toBeTruthy();
    expect(screen.queryByLabelText("Envio do CH 1 para AUX 1")).toBeNull();
    expect(screen.queryByLabelText("Envio do CH 1 para MAIN L")).toBeNull(); // MAIN/FX pedem ajustes do canal
  });
});

describe("Canal: 48 V seguro", () => {
  it("ligar pede confirmação de condensador e usa a rota segura do servidor", async () => {
    const chamadas = simularRest({ "POST /api/canal/48v": () => json({ sucesso: true }) });
    logarComo("operador");
    montar("canal");
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "48 V: desligado" }));
    const dialogo = await screen.findByRole("dialog", { name: "Ligar 48 V no canal 1?" });
    const ligar = within(dialogo).getByRole("button", { name: /e ligar 48 V/ }) as HTMLButtonElement;
    expect(ligar.disabled).toBe(true);
    await u.click(within(dialogo).getByLabelText(/condensador/));
    await u.click(ligar);
    // A tela do canal também busca a lista de presets: procura a chamada do 48 V.
    await waitFor(() => expect(chamadas.find((c) => c.url === "/api/canal/48v")).toMatchObject({ metodo: "POST", url: "/api/canal/48v", corpo: { canal: 1, ligar: true, confirmacao: true } }));
    expect(enviarFalso).not.toHaveBeenCalledWith(expect.objectContaining({ id: idCanal(1, "48v") })); // nunca direto
  });

  it("desligar vai direto pela rota segura (sem pergunta)", async () => {
    valorDe(idCanal(1, "48v")).value = 1;
    const chamadas = simularRest({ "POST /api/canal/48v": () => json({ sucesso: true }) });
    logarComo("operador");
    montar("canal");
    await userEvent.setup().click(screen.getByRole("button", { name: "48 V: ligado" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(chamadas.find((c) => c.url === "/api/canal/48v")?.corpo).toEqual({ canal: 1, ligar: false, confirmacao: false }));
  });
});

describe("Canal: ajustes", () => {
  it("limiar do gate em dB vira o valor da mesa (−40 dB = 40)", () => {
    logarComo("operador");
    montar("canal");
    fireEvent.input(screen.getByLabelText(/Limiar \(threshold\)/), { target: { value: "-40" } });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idCanal(1, "gate_threshold"), valor: 40 });
  });

  it("ratio vai até 4000 (1:40), o fim da escala do app oficial no 1.0.3", () => {
    logarComo("operador");
    montar("canal");
    fireEvent.input(screen.getByLabelText(/Razão/), { target: { value: "4000" } });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idCanal(1, "comp_ratio"), valor: 4000 });
  });

  it("atraso anda em passos de 0,1 ms e para no máximo de 10 ms", async () => {
    valorDe(idCanal(1, "atraso")).value = 95;
    logarComo("operador");
    montar("canal");
    await userEvent.setup().click(screen.getByRole("button", { name: "Aumentar 1 ms" }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idCanal(1, "atraso"), valor: 100 });
  });

  it("copiar e colar: só o que a mesa informou, nunca o 48 V", async () => {
    valorDe(idCanal(1, "ganho")).value = 30;
    valorDe(idCanal(1, "48v")).value = 1;
    valorDe(idEqCanal(1, "ganho", 2)).value = 560;
    logarComo("operador");
    const u = userEvent.setup();
    montar("canal");
    await u.click(screen.getByRole("button", { name: "Copiar do CH 1" }));
    expect(ajustesCopiados.value?.campos.ganho).toBe(30);
    await u.click(screen.getByRole("tab", { name: "4" }));
    enviarFalso.mockClear();
    reiniciarComandos();
    await u.click(screen.getByRole("button", { name: "Colar do CH 1" }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idCanal(4, "ganho"), valor: 30 });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idEqCanal(4, "ganho", 2), valor: 560 });
    expect(enviarFalso).not.toHaveBeenCalledWith(expect.objectContaining({ id: idCanal(4, "48v") }));
  });
});
