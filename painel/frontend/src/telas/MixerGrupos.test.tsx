import { cleanup, render, screen, waitFor, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.hoisted(() => vi.fn<(mensagem: unknown) => boolean>(() => true));
vi.mock("../estado/controlador", () => ({ enviar: (mensagem: unknown) => enviarFalso(mensagem), conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" }));

import { ConfirmacaoRaiz } from "../componentes/Confirmacao";
import { MutesDoMixer } from "../componentes/MutesDoMixer";
import { idMuteGroup } from "../dominio/ids";
import { avisos } from "../estado/avisos";
import { aplicarMensagemMesa, nomeDoGrupo, valorDe } from "../estado/mesa";
import { limparEstado, logarComo, mesaLida } from "../testes/util";

beforeEach(() => {
  limparEstado();
  enviarFalso.mockClear();
  mesaLida();
  logarComo("operador");
  for (let n = 1; n <= 4; n++) {
    valorDe(idMuteGroup(n, "ativar")).value = 0;
    valorDe(idMuteGroup(n, "mask_baixa")).value = n === 1 ? 0b11 : 0;
    valorDe(idMuteGroup(n, "mask_alta")).value = 0;
    valorDe(idMuteGroup(n, "mask_aux")).value = 0;
  }
});
afterEach(cleanup);

const montar = () =>
  render(
    <>
      <MutesDoMixer />
      <ConfirmacaoRaiz />
    </>,
  );

describe("grupos de mute no mixer", () => {
  it("pede confirmação antes de mutar e desativa sem perguntar", async () => {
    montar();
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "Mute 1: inativo" }));
    expect(enviarFalso).not.toHaveBeenCalled();
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Ativar e mutar" }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idMuteGroup(1, "ativar"), valor: 1 });
    await u.click(screen.getByRole("button", { name: "Mute 1: ativo (mutado)" }));
    // duas escritas seguidas no mesmo parâmetro: a segunda espera a fila de 40 ms
    await waitFor(() => expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idMuteGroup(1, "ativar"), valor: 0 }));
  });

  it("grupo sem canais só avisa", async () => {
    montar();
    await userEvent.setup().click(screen.getByRole("button", { name: "Mute 2: inativo" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(enviarFalso).not.toHaveBeenCalled();
    expect(avisos.value.map((a) => a.texto).join(" ")).toContain("sem canais");
  });

  it("mostra o nome dado ao grupo e volta ao padrão quando apagado", () => {
    aplicarMensagemMesa({ tipo: "grupo_renomeado", grupo_tipo: "mute", grupo: 1, nome: "Vozes" });
    montar();
    expect(screen.getByRole("button", { name: "Vozes: inativo" })).toBeTruthy();
    expect(nomeDoGrupo("dca", 1)).toBe("DCA 1");
    aplicarMensagemMesa({ tipo: "grupo_renomeado", grupo_tipo: "mute", grupo: 1, nome: "" });
    expect(nomeDoGrupo("mute", 1)).toBe("Mute 1");
  });
});
