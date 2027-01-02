import { cleanup, render, screen, waitFor, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.hoisted(() => vi.fn<(mensagem: unknown) => boolean>(() => true));
vi.mock("../estado/controlador", () => ({ enviar: (mensagem: unknown) => enviarFalso(mensagem), conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" }));

import { ConfirmacaoRaiz } from "../componentes/Confirmacao";
import { idDca, idMuteGroup } from "../dominio/ids";
import { estadoLido, lerValor, nomes, valorDe } from "../estado/mesa";
import { limparEstado, logarComo, mesaLida } from "../testes/util";
import { Grupos } from "./Grupos";

function montar() {
  return render(
    <>
      <Grupos />
      <ConfirmacaoRaiz />
    </>,
  );
}

beforeEach(() => {
  limparEstado();
  enviarFalso.mockClear();
  mesaLida();
});
afterEach(cleanup);

describe("Grupos: o que cada perfil vê", () => {
  it("operador (Master e grupos de mute) vê as duas abas, começando no DCA", () => {
    logarComo("operador");
    montar();
    expect(screen.getByRole("tab", { name: /Grupos de volume/ })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Grupos de mute" })).toBeTruthy();
    expect(screen.getByText("DCA 1", { selector: "h2" })).toBeTruthy();
  });

  it("só grupos de mute: sem aba de DCA e sem fader de DCA", () => {
    logarComo("basico", { mute_groups: true });
    montar();
    expect(screen.queryByRole("tab", { name: /Grupos de volume/ })).toBeNull();
    expect(screen.getByText("Mute 1", { selector: "h2" })).toBeTruthy();
    expect(screen.queryByLabelText(/Volume do DCA/)).toBeNull();
  });

  it("só Master: mostra o DCA e esconde os grupos de mute", () => {
    logarComo("basico", { master: true });
    montar();
    expect(screen.queryByRole("tab", { name: "Grupos de mute" })).toBeNull();
    expect(screen.getByLabelText("Volume do DCA 1")).toBeTruthy();
  });
});

describe("Grupos de mute", () => {
  const abrirMute = async () => {
    logarComo("operador");
    // a mesa já informou os quatro grupos (o que o teste não definiu fica vazio)
    for (const k of [1, 2, 3, 4]) for (const m of ["mask_baixa", "mask_alta", "mask_aux"] as const) valorDe(idMuteGroup(k, m)).value ??= 0;
    montar();
    await userEvent.setup().click(screen.getByRole("tab", { name: "Grupos de mute" }));
  };

  it("ativar pede confirmação própria e só muta depois do sim", async () => {
    valorDe(idMuteGroup(1, "ativar")).value = 0;
    valorDe(idMuteGroup(1, "mask_baixa")).value = 0b11;
    nomes.value = { "1": "Bumbo" };
    await abrirMute();
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "Grupo 1: inativo" }));
    const dialogo = await screen.findByRole("dialog", { name: "Ativar grupo de mute 1?" });
    expect(within(dialogo).getByText(/CH 1 \(Bumbo\), CH 2\./)).toBeTruthy();
    expect(enviarFalso).not.toHaveBeenCalledWith(expect.objectContaining({ tipo: "definir" }));

    await u.click(within(dialogo).getByRole("button", { name: "Cancelar" }));
    expect(lerValor(idMuteGroup(1, "ativar"))).toBe(0);
    expect(enviarFalso).not.toHaveBeenCalledWith(expect.objectContaining({ tipo: "definir" }));

    await u.click(screen.getByRole("button", { name: "Grupo 1: inativo" }));
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Ativar e mutar" }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idMuteGroup(1, "ativar"), valor: 1 });
  });

  it("desativar libera os canais sem perguntar", async () => {
    valorDe(idMuteGroup(1, "ativar")).value = 1;
    await abrirMute();
    await userEvent.setup().click(screen.getByRole("button", { name: "Grupo 1: ativo (mutado)" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idMuteGroup(1, "ativar"), valor: 0 });
  });

  it("marcar um canal manda o comando do grupo e já mostra a marca", async () => {
    await abrirMute();
    await userEvent.setup().click(screen.getByRole("button", { name: "CH 17" }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "mute_group_alternar_canal", grupo: 1, canal: 17 });
    expect(lerValor(idMuteGroup(1, "mask_alta"))).toBe(1);
    expect(screen.getByText("1 selecionado")).toBeTruthy();
  });

  it("DIGI entra no grupo ligando os dois lados e preserva os outros bits", async () => {
    valorDe(idMuteGroup(2, "mask_alta")).value = 0x8005; // CH17, CH19 e AUX4 já no grupo
    valorDe(idMuteGroup(2, "mask_aux")).value = 0x30; // bits 4 e 5 (incertos) ligados
    await abrirMute();
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "Editar os canais do grupo de mute 2" }));
    await u.click(screen.getByRole("button", { name: "DIGI" }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idMuteGroup(2, "mask_alta"), valor: 0x8305 });
    expect(enviarFalso).not.toHaveBeenCalledWith(expect.objectContaining({ id: idMuteGroup(2, "mask_aux") }));
  });

  it("AUX 6 mexe só no bit 1 da máscara dos AUX 5 a 8, sem tocar nos bits 4 e 5", async () => {
    valorDe(idMuteGroup(1, "mask_alta")).value = 0;
    valorDe(idMuteGroup(1, "mask_aux")).value = 0x30;
    await abrirMute();
    await userEvent.setup().click(screen.getByRole("button", { name: "AUX 6" }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idMuteGroup(1, "mask_aux"), valor: 0x32 });
    expect(enviarFalso).not.toHaveBeenCalledWith(expect.objectContaining({ id: idMuteGroup(1, "mask_alta") }));
  });

  it("ativar lista também DIGI, FX e AUX que vão calar", async () => {
    valorDe(idMuteGroup(1, "ativar")).value = 0;
    valorDe(idMuteGroup(1, "mask_baixa")).value = 0;
    valorDe(idMuteGroup(1, "mask_alta")).value = 0x0700; // DIGI e FX1
    valorDe(idMuteGroup(1, "mask_aux")).value = 0;
    await abrirMute();
    await userEvent.setup().click(screen.getByRole("button", { name: "Grupo 1: inativo" }));
    const dialogo = await screen.findByRole("dialog", { name: "Ativar grupo de mute 1?" });
    expect(within(dialogo).getByText(/DIGI, FX1/)).toBeTruthy();
  });

  it("limpar o grupo também pede confirmação", async () => {
    valorDe(idMuteGroup(1, "mask_baixa")).value = 1;
    await abrirMute();
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "Limpar este grupo" }));
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Limpar grupo" }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "mute_group_limpar", grupo: 1 });
    await waitFor(() => expect(lerValor(idMuteGroup(1, "mask_baixa"))).toBe(0));
  });

  it("sem a mesa lida, nada fica clicável", async () => {
    estadoLido.value = false;
    await abrirMute();
    expect((screen.getByRole("button", { name: "CH 1" }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Grupo 1: inativo" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("DCA", () => {
  it("liga e desliga escreve no parâmetro do DCA escolhido", async () => {
    valorDe(idDca(2, "liga")).value = 1;
    logarComo("operador");
    montar();
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "DCA 2: ligado" }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idDca(2, "liga"), valor: 0 });
  });

  it("o nível do DCA aparece em dB, nunca em %", () => {
    valorDe(idDca(1, "fader")).value = 1200;
    logarComo("operador");
    montar();
    expect(screen.getByText("0,0 dB")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/\d\s*%/);
  });
});
