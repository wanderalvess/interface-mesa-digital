import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.hoisted(() => vi.fn<(mensagem: unknown) => boolean>(() => true));
vi.mock("./controlador", () => ({ enviar: (mensagem: unknown) => enviarFalso(mensagem), conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" }));

import { Modal } from "../componentes/Modal";
import { idCanal } from "../dominio/ids";
import { Ajuda } from "../telas/Ajuda";
import { Mixer, reiniciarMixer } from "../telas/Mixer";
import { limparEstado, logarComo, mesaLida } from "../testes/util";
import { secaoAjuda } from "./ajuda";
import { escolherMutePorTecla, ligarAtalhos, mutePorTecla, telasComTecla } from "./atalhos";
import { avisos } from "./avisos";
import { canalSelecionado, reiniciarCanal, visaoMixer } from "./canal";
import { valorDe } from "./mesa";
import { telaAtual } from "./roteador";

const apertar = (key: string, extra: KeyboardEventInit = {}, alvo: Element = document.body) => fireEvent.keyDown(alvo, { key, ...extra });
const mutes = () => enviarFalso.mock.calls.map((c) => c[0] as { tipo: string; id: number; valor: number }).filter((m) => m.tipo === "definir").map((m) => [m.id, m.valor]);
const aba = () => screen.getAllByRole("tab").find((t) => t.getAttribute("aria-selected") === "true")?.textContent;

let desligar = () => {};
beforeEach(() => {
  limparEstado();
  reiniciarCanal();
  reiniciarMixer();
  enviarFalso.mockClear();
  mesaLida();
  visaoMixer.value = "geral";
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 1000 }); // bancos de 8
  for (let c = 1; c <= 24; c++) {
    valorDe(idCanal(c, "mute")).value = 1; // 1 = aberto
    valorDe(idCanal(c, "fader")).value = 1000;
  }
  logarComo("admin");
  desligar = ligarAtalhos();
});
afterEach(() => {
  desligar();
  cleanup();
  escolherMutePorTecla(false);
  localStorage.clear();
});

describe("atalhos: telas e ajuda", () => {
  it("1 a 9 abrem as telas na ordem do menu de quem está usando", () => {
    const telas = telasComTecla();
    apertar("2");
    expect(telaAtual.value).toBe(telas[1]!.id);
    logarComo("basico");
    apertar("9"); // o voluntário não tem nove telas
    expect(telaAtual.value).toBe(telas[1]!.id);
  });

  it("? abre a lista de atalhos na Ajuda", () => {
    apertar("?", { shiftKey: true });
    expect(telaAtual.value).toBe("ajuda");
    expect(secaoAjuda.value).toBe("atalhos");
    render(<Ajuda />);
    expect(screen.getByRole("heading", { name: "Mutar com a tecla M" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Telas" })).toBeTruthy();
  });

  it("não valem antes de entrar, em campo de texto, seletor ou com janela aberta", () => {
    render(
      <>
        <input type="text" aria-label="nome" />
        <input type="search" aria-label="busca" />
        <select aria-label="lista" />
      </>,
    );
    for (const nome of ["nome", "busca", "lista"]) apertar("1", {}, screen.getByLabelText(nome));
    expect(telaAtual.value).toBe("mixer");
    cleanup();

    render(<Modal aberto titulo="Janela" aoFechar={() => {}}>texto</Modal>);
    apertar("1");
    apertar("?");
    expect(telaAtual.value).toBe("mixer");
    cleanup();

    limparEstado(); // sem sessão
    apertar("1");
    expect(telaAtual.value).toBe("mixer");
  });

  it("Ctrl + número fica para o navegador", () => {
    expect(apertar("1", { ctrlKey: true })).toBe(true); // true = ninguém cancelou a tecla
    expect(telaAtual.value).toBe("mixer");
    expect(apertar("1")).toBe(false);
  });
});

describe("atalhos: canal e banco no mixer", () => {
  it("setas andam pelos canais e o banco acompanha, também com a tecla segurada", async () => {
    render(<Mixer />);
    for (let i = 0; i < 8; i++) apertar("ArrowRight", { repeat: i > 0 });
    expect(canalSelecionado.value).toBe(9);
    await waitFor(() => expect(aba()).toBe("9–16"));
    apertar("ArrowLeft");
    expect(canalSelecionado.value).toBe(8);
    await waitFor(() => expect(aba()).toBe("Canais 1–8"));
  });

  it("Shift + setas trocam o banco sem trocar o canal; a seta seguinte começa no banco à vista", async () => {
    render(<Mixer />);
    apertar("ArrowRight", { shiftKey: true });
    await waitFor(() => expect(aba()).toBe("9–16"));
    expect(canalSelecionado.value).toBe(1);
    apertar("ArrowRight");
    expect(canalSelecionado.value).toBe(9);
    apertar("ArrowLeft", { shiftKey: true });
    await waitFor(() => expect(aba()).toBe("Canais 1–8"));
    apertar("ArrowLeft", { shiftKey: true }); // na ponta, fica
    expect(aba()).toBe("Canais 1–8");
  });

  it("não rouba as setas de um fader em foco", () => {
    render(<Mixer />);
    const fader = screen.getByLabelText("Volume do canal 1");
    expect(apertar("ArrowRight", {}, fader)).toBe(true);
    expect(apertar("ArrowRight", { shiftKey: true }, fader)).toBe(true);
    expect(canalSelecionado.value).toBe(1);
  });

  it("perfil com alguns canais só passa pelos dele", () => {
    logarComo("basico", { canais: [2, 7] });
    canalSelecionado.value = 2;
    render(<Mixer />);
    apertar("ArrowRight");
    expect(canalSelecionado.value).toBe(7);
  });

  it("na tela do canal as setas andam; em outra tela não mudam nada escondido", () => {
    telaAtual.value = "canal";
    apertar("ArrowRight");
    expect(canalSelecionado.value).toBe(2);
    telaAtual.value = "cenas";
    apertar("ArrowRight");
    expect(canalSelecionado.value).toBe(2);
  });
});

describe("atalhos: mute pela tecla M", () => {
  it("vem desligado: M não muta, só explica onde ligar", () => {
    expect(mutePorTecla.value).toBe(false);
    render(<Mixer />);
    apertar("m");
    expect(mutes()).toEqual([]);
    expect(avisos.value.at(-1)?.texto).toMatch(/Atalhos de teclado/);
  });

  it("ligado: muta (0) e abre (1) o canal escolhido, avisa, e tecla segurada não repete", () => {
    escolherMutePorTecla(true);
    canalSelecionado.value = 3;
    render(<Mixer />);
    apertar("m");
    apertar("m", { repeat: true });
    apertar("m", { repeat: true });
    expect(valorDe(idCanal(3, "mute")).value).toBe(0);
    expect(mutes()).toEqual([[idCanal(3, "mute"), 0]]);
    expect(avisos.value.at(-1)?.texto).toBe("CH 3: mutado");
    apertar("m");
    expect(valorDe(idCanal(3, "mute")).value).toBe(1);
  });

  it("canal escolhido fora da tela, só leitura, sem leitura da mesa e outras telas: não muta", async () => {
    escolherMutePorTecla(true);
    render(<Mixer />);
    apertar("ArrowRight", { shiftKey: true });
    await waitFor(() => expect(aba()).toBe("9–16"));
    apertar("m"); // CH 1 está no outro banco
    expect(avisos.value.at(-1)?.texto).toMatch(/não está na tela/);
    telaAtual.value = "retornos";
    apertar("m");
    telaAtual.value = "canal";
    valorDe(idCanal(1, "mute")).value = undefined;
    apertar("m");
    valorDe(idCanal(1, "mute")).value = 1;
    logarComo("leitura");
    apertar("m");
    expect(mutes()).toEqual([]);
  });

  it("a chave na Ajuda liga e fica salva neste aparelho", async () => {
    secaoAjuda.value = "atalhos";
    render(<Ajuda />);
    fireEvent.click(screen.getByRole("switch", { name: "Mutar com a tecla M" }));
    expect(mutePorTecla.value).toBe(true);
    expect(localStorage.getItem("atalhos_mute")).toBe("1");
    expect(enviarFalso).not.toHaveBeenCalled();
  });
});
