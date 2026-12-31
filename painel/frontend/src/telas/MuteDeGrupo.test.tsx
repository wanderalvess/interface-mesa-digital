import { cleanup, render, screen, waitFor } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.hoisted(() => vi.fn<(mensagem: unknown) => boolean>(() => true));
vi.mock("../estado/controlador", () => ({ enviar: (mensagem: unknown) => enviarFalso(mensagem), conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" }));

import { BotaoMute } from "../componentes/BotoesMS";
import { ConfirmacaoRaiz } from "../componentes/Confirmacao";
import { MutesDoMixer } from "../componentes/MutesDoMixer";
import { idAux, idCanal, idMuteGroup } from "../dominio/ids";
import { ganhoDemoDoCanal } from "../estado/demoSom";
import { gruposQueMutam } from "../estado/gruposMute";
import { valorDe } from "../estado/mesa";
import { limparEstado, logarComo, mesaLida } from "../testes/util";
import { Grupos } from "./Grupos";
import { Simples } from "./Simples";

function grupo(k: number, ativo: 0 | 1, baixa = 0, alta = 0, aux = 0) {
  valorDe(idMuteGroup(k, "ativar")).value = ativo;
  valorDe(idMuteGroup(k, "mask_baixa")).value = baixa;
  valorDe(idMuteGroup(k, "mask_alta")).value = alta;
  valorDe(idMuteGroup(k, "mask_aux")).value = aux;
}

beforeEach(() => {
  limparEstado();
  enviarFalso.mockClear();
  mesaLida();
});
afterEach(cleanup);

describe("quem um grupo de mute ativo silencia", () => {
  it("canais 1 a 24, DIGI, FX e AUX; grupo inativo não silencia ninguém", () => {
    grupo(1, 1, 1 << 15, 0x0301, 0b0001);
    grupo(2, 0, 0b1);
    grupo(3, 1, 1 << 15);
    expect(gruposQueMutam(16)).toEqual([1, 3]);
    expect(gruposQueMutam(17)).toEqual([1]);
    expect(gruposQueMutam(1)).toEqual([]);
    expect(gruposQueMutam("digi")).toEqual([1]);
    expect(gruposQueMutam("aux5")).toEqual([1]);
    expect(gruposQueMutam("fx1")).toEqual([]);
  });
});

describe("som da demonstração", () => {
  it("cala o canal com o grupo ativo e volta ao desativar", () => {
    valorDe(idCanal(1, "fader")).value = 1000;
    valorDe(idCanal(1, "mute")).value = 1;
    grupo(1, 0, 0b1);
    const aberto = ganhoDemoDoCanal(1);
    expect(aberto).toBeGreaterThan(0);
    grupo(1, 1, 0b1);
    expect(ganhoDemoDoCanal(1)).toBe(0);
    grupo(1, 0, 0b1);
    expect(ganhoDemoDoCanal(1)).toBe(aberto);
  });
});

describe("botão M com o canal mudo pelo grupo", () => {
  it("marca que o grupo cala, sem fingir que o mute do próprio canal está ligado", async () => {
    valorDe(idCanal(2, "mute")).value = 1;
    grupo(1, 1, 0b10);
    render(<BotaoMute ids={[idCanal(2, "mute")]} alvo={2} rotulo="Mutar canal 2" desabilitado={false} />);
    const b = screen.getByRole("button", { name: "Mutar canal 2 (mudo pelo Mute 1)" });
    expect(b.classList.contains("mudo-pelo-grupo")).toBe(true);
    expect(b.getAttribute("aria-pressed")).toBe("false");
    await userEvent.setup().click(b);
    expect(valorDe(idCanal(2, "mute")).value).toBe(0);
  });

  it("AUX dentro do grupo também; fora do grupo nada muda", () => {
    valorDe(idAux(6, "mute")).value = 1;
    valorDe(idCanal(3, "mute")).value = 1;
    grupo(4, 1, 0, 0, 0b10);
    render(
      <>
        <BotaoMute ids={[idAux(6, "mute")]} alvo="aux6" rotulo="Mutar AUX 6" desabilitado={false} />
        <BotaoMute ids={[idCanal(3, "mute")]} alvo={3} rotulo="Mutar canal 3" desabilitado={false} />
      </>,
    );
    expect(screen.getByRole("button", { name: "Mutar AUX 6 (mudo pelo Mute 4)" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Mutar canal 3" }).classList.contains("mudo-pelo-grupo")).toBe(false);
  });

  it("tela Volume e mute não diz Aberto para um canal calado pelo grupo", () => {
    logarComo("operador");
    for (const c of [1, 2]) valorDe(idCanal(c, "mute")).value = 1;
    grupo(1, 1, 0b1);
    render(<Simples />);
    expect(screen.getByRole("button", { name: "Mutar CH 1 (mudo pelo Mute 1)" }).textContent).toBe("Mudo no grupo");
    expect(screen.getByRole("button", { name: "Mutar CH 2" }).textContent).toBe("Aberto");
  });
});

describe("logo depois de conectar, antes de a mesa informar os grupos", () => {
  it("não deixa marcar canal nem ativar (o toque se perderia, e a confirmação diria que o grupo está vazio)", async () => {
    logarComo("operador");
    render(<><Grupos /><MutesDoMixer /></>);
    await userEvent.setup().click(screen.getByRole("tab", { name: "Grupos de mute" }));
    const botoes = () => ["CH 1", "Grupo 1: inativo", "Mute 1: inativo"].map((name) => screen.getByRole<HTMLButtonElement>("button", { name }).disabled);
    expect(botoes()).toEqual([true, true, true]);
    grupo(1, 0);
    await waitFor(() => expect(botoes()).toEqual([false, false, false]));
  });
});

describe("grupo só com DIGI, FX ou AUX", () => {
  it("mostra o que tem e deixa limpar", async () => {
    logarComo("operador");
    grupo(1, 0, 0, 0x0300, 0b0001);
    render(<><Grupos /><ConfirmacaoRaiz /></>);
    const u = userEvent.setup();
    await u.click(screen.getByRole("tab", { name: "Grupos de mute" }));
    expect(screen.getByText("DIGI, AUX 5")).toBeTruthy();
    const limpar = screen.getByRole<HTMLButtonElement>("button", { name: "Limpar este grupo" });
    expect(limpar.disabled).toBe(false);
    await u.click(limpar);
    await u.click(await screen.findByRole("button", { name: "Limpar grupo" }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "mute_group_limpar", grupo: 1 });
    expect(valorDe(idMuteGroup(1, "mask_alta")).value).toBe(0);
    expect(valorDe(idMuteGroup(1, "mask_aux")).value).toBe(0);
  });
});
