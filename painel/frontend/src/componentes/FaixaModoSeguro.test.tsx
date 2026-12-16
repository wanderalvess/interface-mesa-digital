import { cleanup, render, screen, waitFor, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmacaoRaiz } from "./Confirmacao";
import { aplicarMensagemMesa } from "../estado/mesa";
import { motivoSoLeitura } from "../estado/modoSeguro";
import { somenteLeitura } from "../estado/sessao";
import { json, limparEstado, logarComo, simularRest } from "../testes/util";
import { FaixaModoSeguro } from "./FaixaModoSeguro";

const montar = () =>
  render(
    <>
      <FaixaModoSeguro />
      <ConfirmacaoRaiz />
    </>,
  );

beforeEach(() => limparEstado());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Mesa de outro modelo: só olhar", () => {
  it("sem aviso do servidor não aparece nada", () => {
    logarComo("admin");
    montar();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("o servidor avisa: faixa, perfil vira só leitura e a mensagem some quando conecta numa 24S", async () => {
    logarComo("admin");
    montar();
    aplicarMensagemMesa({ tipo: "status_conexao", conectado: true, estado_lido: true, so_leitura: "A mesa respondeu como AXIOS32." });
    expect(motivoSoLeitura.value).toContain("AXIOS32");
    expect(somenteLeitura.value).toBe(true);
    expect((await screen.findByRole("alert")).textContent).toContain("AXIOS32");
    aplicarMensagemMesa({ tipo: "status_conexao", conectado: true, estado_lido: true, so_leitura: null });
    expect(motivoSoLeitura.value).toBeNull();
    expect(somenteLeitura.value).toBe(false);
  });

  it("cair a conexão limpa o aviso (vai conferir de novo ao voltar)", () => {
    logarComo("admin");
    aplicarMensagemMesa({ tipo: "status_conexao", conectado: true, so_leitura: "x" });
    aplicarMensagemMesa({ tipo: "status_conexao", conectado: false });
    expect(motivoSoLeitura.value).toBeNull();
  });

  it("só o administrador vê o botão de liberar, e ele pede confirmação", async () => {
    const chamadas = simularRest({ "POST /api/mesa/liberar-modelo": () => json({ sucesso: true }) });
    logarComo("admin");
    montar();
    aplicarMensagemMesa({ tipo: "status_conexao", conectado: true, so_leitura: "A mesa respondeu como AXIOS32." });
    await userEvent.click(await screen.findByRole("button", { name: "Liberar mesmo assim" }));
    expect(chamadas.filter((c) => c.url.includes("liberar-modelo"))).toHaveLength(0);
    const caixa = await screen.findByRole("dialog");
    await userEvent.click(within(caixa).getByRole("button", { name: "Liberar mesmo assim" }));
    await waitFor(() => expect(chamadas.some((c) => c.url.includes("liberar-modelo"))).toBe(true));
  });

  it("operador não vê o botão", async () => {
    logarComo("operador");
    montar();
    aplicarMensagemMesa({ tipo: "status_conexao", conectado: true, so_leitura: "x" });
    expect(screen.queryByRole("button", { name: "Liberar mesmo assim" })).toBeNull();
    expect(await screen.findByRole("alert")).toBeTruthy();
  });
});
