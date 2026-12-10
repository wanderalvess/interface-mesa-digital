import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { irPara, ligarHash, telaAtual, telaPedidaPeloEndereco } from "./roteador";
import { usuario } from "./sessao";
import { logarComo } from "../testes/util";

beforeEach(() => {
  usuario.value = null;
  telaAtual.value = "mixer";
  window.location.hash = "";
});
afterEach(() => {
  usuario.value = null;
  window.location.hash = "";
});

describe("endereço da página (#/tela)", () => {
  it("abrir a página com #/cenas guarda o pedido, sem apagar o endereço antes do login", () => {
    window.location.hash = "#/cenas";
    const parar = ligarHash();
    expect(window.location.hash).toBe("#/cenas");
    expect(telaPedidaPeloEndereco()).toBe("cenas");
    parar();
  });

  it("depois de entrar, a tela pedida abre se o perfil pode vê-la", () => {
    window.location.hash = "#/cenas";
    const parar = ligarHash();
    logarComo("operador");
    irPara(telaPedidaPeloEndereco() ?? "mixer");
    expect(telaAtual.value).toBe("cenas");
    expect(window.location.hash).toBe("#/cenas");
    parar();
  });

  it("tela proibida para o perfil cai na tela inicial dele e o endereço acompanha", () => {
    window.location.hash = "#/digifx";
    const parar = ligarHash();
    logarComo("musico");
    irPara(telaPedidaPeloEndereco() ?? "mixer");
    expect(telaAtual.value).toBe("meu_retorno");
    expect(window.location.hash).toBe("#/meu_retorno");
    parar();
  });

  it("tela proibida que cai na tela em que já estávamos também corrige o endereço", () => {
    window.location.hash = "#/digifx";
    const parar = ligarHash();
    logarComo("leitura"); // a tela inicial dele é o mixer, o mesmo valor que telaAtual já tinha
    irPara(telaPedidaPeloEndereco() ?? "mixer");
    expect(telaAtual.value).toBe("mixer");
    expect(window.location.hash).toBe("#/mixer");
    parar();
  });

  it("mudar de tela atualiza o endereço", () => {
    const parar = ligarHash();
    logarComo("operador");
    irPara("grupos");
    expect(window.location.hash).toBe("#/grupos");
    parar();
  });
});
