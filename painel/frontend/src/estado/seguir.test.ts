import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.hoisted(() => vi.fn<(m: unknown) => boolean>(() => true));
vi.mock("./controlador", async () => {
  const { signal } = await import("@preact/signals");
  return { enviar: (m: unknown) => enviarFalso(m), estadoWs: signal("aberto"), conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" };
});

import { canalSelecionado } from "./canal";
import { seguindo } from "./espelho";
import { operadorSaiu, posicaoRecebida } from "./mesa";
import { telaAtual } from "./roteador";
import { somenteLeitura } from "./sessao";
import { iniciarSeguir, ligarSeguir, pararSeguir, reiniciarSeguir } from "./seguir";
import { limparEstado, logarComo } from "../testes/util";

beforeEach(() => {
  limparEstado();
  logarComo("admin");
  enviarFalso.mockClear();
  posicaoRecebida.value = null;
  operadorSaiu.value = null;
  canalSelecionado.value = 1;
  ligarSeguir();
});
afterEach(() => reiniciarSeguir());

describe("seguir outro aparelho", () => {
  it("começar a seguir pede o espelho ao servidor e deixa este aparelho só olhando", () => {
    expect(somenteLeitura.value).toBe(false);
    iniciarSeguir("abc", "Ana");
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "espelhar", ativo: true, id: "abc" });
    expect(seguindo.value).toEqual({ id: "abc", usuario: "Ana" });
    expect(somenteLeitura.value).toBe(true);
    pararSeguir();
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "espelhar", ativo: false });
    expect(somenteLeitura.value).toBe(false);
  });

  it("navega junto com o seguido e ignora outros aparelhos", () => {
    iniciarSeguir("abc", "Ana");
    posicaoRecebida.value = { id: "zzz", tela: "cenas", canal: 9, n: 1 };
    expect(telaAtual.value).not.toBe("cenas");
    posicaoRecebida.value = { id: "abc", tela: "retornos", canal: 7, n: 2 };
    expect(telaAtual.value).toBe("retornos");
    expect(canalSelecionado.value).toBe(7);
    posicaoRecebida.value = { id: "abc", tela: "sistema", canal: 7, n: 3 }; // tela pessoal: fica onde está
    expect(telaAtual.value).toBe("retornos");
  });

  it("quando o seguido sai, volta ao controle normal", () => {
    iniciarSeguir("abc", "Ana");
    operadorSaiu.value = { id: "outro", n: 1 };
    expect(seguindo.value).not.toBeNull();
    operadorSaiu.value = { id: "abc", n: 2 };
    expect(seguindo.value).toBeNull();
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "espelhar", ativo: false });
  });

  it("não anuncia a própria posição enquanto segue", async () => {
    vi.useFakeTimers();
    try {
      iniciarSeguir("abc", "Ana");
      enviarFalso.mockClear();
      telaAtual.value = "cenas";
      await vi.advanceTimersByTimeAsync(400);
      expect(enviarFalso.mock.calls.some(([m]) => (m as { tipo: string }).tipo === "posicao")).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
