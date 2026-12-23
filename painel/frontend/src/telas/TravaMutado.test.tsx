import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.hoisted(() => vi.fn<(mensagem: unknown) => boolean>(() => true));
vi.mock("../estado/controlador", () => ({ enviar: (mensagem: unknown) => enviarFalso(mensagem), conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" }));

import { ID_MASTER, idCanal, idEnvioAux } from "../dominio/ids";
import { canalSelecionado, reiniciarCanal, secaoCanal, visaoMixer } from "../estado/canal";
import { escolherTravarMutado, travarMutado } from "../estado/interface";
import { valorDe } from "../estado/mesa";
import { limparEstado, logarComo, mesaLida } from "../testes/util";
import { Canal } from "./Canal";
import { Mixer, reiniciarMixer } from "./Mixer";
import { ModalInterface } from "./sistema/Interface";
import { Simples } from "./Simples";

const fader = (nome: string) => screen.getByLabelText(nome) as HTMLInputElement;

beforeEach(() => {
  limparEstado();
  reiniciarCanal();
  reiniciarMixer();
  enviarFalso.mockClear();
  mesaLida();
  visaoMixer.value = "geral";
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 1400 });
  for (let c = 1; c <= 24; c++) {
    for (const t of ["fader", "solo", "ganho"]) valorDe(idCanal(c, t)).value = t === "fader" ? 1000 : 0;
    valorDe(idCanal(c, "mute")).value = 1; // 1 = aberto
    for (let k = 1; k <= 8; k++) valorDe(idEnvioAux(c, k)).value = 600;
  }
  valorDe(idCanal(2, "mute")).value = 0; // 0 = mutado
  for (const id of [ID_MASTER.fader_l, ID_MASTER.fader_r]) valorDe(id).value = 1200;
  for (const id of [ID_MASTER.mute_l, ID_MASTER.mute_r]) valorDe(id).value = 0; // Master mutado: nunca trava
  logarComo("admin");
});
afterEach(() => {
  cleanup();
  escolherTravarMutado(false);
  localStorage.clear();
});

describe("travar o volume do canal mutado", () => {
  it("vem desligado de fábrica: o canal mutado continua mexendo", () => {
    expect(travarMutado.value).toBe(false);
    render(<Mixer />);
    expect(fader("Volume do canal 2").disabled).toBe(false);
  });

  it("ligar em Aparência do mixer guarda no aparelho e não manda nada para a mesa", async () => {
    render(<ModalInterface aoFechar={() => undefined} />);
    await userEvent.setup().click(screen.getByRole("checkbox", { name: /Travar o volume do canal mutado/ }));
    expect(travarMutado.value).toBe(true);
    expect(localStorage.getItem("interface_travar_mutado")).toBe("1");
    expect(enviarFalso).not.toHaveBeenCalled();
  });

  it.each(["geral", "detalhada"] as const)("mixer %s: só o canal mutado trava, o Master não, e abrir o canal devolve o fader", async (visao) => {
    escolherTravarMutado(true);
    visaoMixer.value = visao;
    render(<Mixer />);
    expect(fader("Volume do canal 2").disabled).toBe(true);
    expect(fader("Volume do canal 2").closest(".fader-bloco")!.classList.contains("fader-travado")).toBe(true);
    expect(fader("Volume do canal 1").disabled).toBe(false);
    expect(fader("Volume Master L").disabled).toBe(false);
    fireEvent.input(fader("Volume do canal 2"), { target: { value: "900" } });
    expect(enviarFalso).not.toHaveBeenCalled();

    valorDe(idCanal(2, "mute")).value = 1;
    await waitFor(() => expect(fader("Volume do canal 2").disabled).toBe(false));
    fireEvent.input(fader("Volume do canal 2"), { target: { value: "900" } });
    expect(enviarFalso).toHaveBeenCalledWith(expect.objectContaining({ tipo: "definir", id: idCanal(2, "fader") }));
  });

  it("mutar no meio do arrasto larga o fader e mostra o valor da mesa", async () => {
    escolherTravarMutado(true);
    render(<Mixer />);
    fireEvent.input(fader("Volume do canal 1"), { target: { value: "1000" } });
    valorDe(idCanal(1, "mute")).value = 0;
    valorDe(idCanal(1, "fader")).value = 1200;
    await waitFor(() => expect(fader("Volume do canal 1").getAttribute("aria-valuetext")).toBe("0,0 dB, travado: canal mutado"));
  });

  it("sem leitura do mute não trava", () => {
    escolherTravarMutado(true);
    valorDe(idCanal(3, "mute")).value = undefined;
    render(<Mixer />);
    expect(fader("Volume do canal 3").disabled).toBe(false);
  });

  it("tela do canal: a faixa trava, os envios não", () => {
    escolherTravarMutado(true);
    canalSelecionado.value = 2;
    secaoCanal.value = "envios";
    render(<Canal />);
    expect(fader("Volume do canal 2").disabled).toBe(true);
    expect(screen.getAllByLabelText(/^Envio do CH 2 para AUX 1/).every((e) => !(e as HTMLInputElement).disabled)).toBe(true);
  });

  it("Volume e mute: − e + do canal mutado param, e o botão de abrir continua", () => {
    escolherTravarMutado(true);
    logarComo("basico");
    render(<Simples />);
    const botao = (nome: string) => screen.getByRole("button", { name: nome }) as HTMLButtonElement;
    expect(botao("Aumentar volume de CH 2").disabled).toBe(true);
    expect(botao("Abaixar volume de CH 2").disabled).toBe(true);
    expect(botao("Desmutar CH 2").disabled).toBe(false);
    expect(botao("Aumentar volume de CH 1").disabled).toBe(false);
  });
});
