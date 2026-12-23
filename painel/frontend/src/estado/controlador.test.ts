import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apagarToken, guardarToken } from "../api/token";
import { avisos } from "./avisos";
import { neutrosParaDesfazer } from "./canal";
import { AVISO_SEM_CONEXAO, conexao, enviar, estadoWs, iniciarTempoReal, pararTempoReal, proximaTentativaEm, tentativaWs } from "./controlador";
import { estadoLido, lerValor, mesaConectada, resetarMesa } from "./mesa";
import { pedidosPendentes } from "./monitor";
import { telaAtual } from "./roteador";
import { usuario } from "./sessao";

// Teste de ponta a ponta do controlador, com um WebSocket falso no lugar do navegador.
class WsFalso {
  static ultimo: WsFalso;
  static readonly OPEN = 1;
  readyState = 0;
  onopen: ((e: unknown) => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: ((e: { code: number }) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  enviados: Array<Record<string, unknown>> = [];
  constructor(public url: string) {
    WsFalso.ultimo = this;
  }
  send(d: string) {
    this.enviados.push(JSON.parse(d));
  }
  close() {}
  abrir() {
    this.readyState = 1;
    this.onopen?.({});
  }
  receber(o: unknown) {
    this.onmessage?.({ data: JSON.stringify(o) });
  }
  cair(code: number) {
    this.readyState = 3;
    this.onclose?.({ code });
  }
}

beforeEach(() => {
  vi.stubGlobal("WebSocket", WsFalso);
  guardarToken("tok123", true);
  resetarMesa();
  usuario.value = null;
  avisos.value = [];
  telaAtual.value = "mixer";
});
afterEach(() => {
  pararTempoReal();
  apagarToken();
  vi.unstubAllGlobals();
});

describe("controlador", () => {
  it("conecta com o token na URL e avisa a tela ativa ao abrir", () => {
    iniciarTempoReal();
    expect(WsFalso.ultimo.url).toMatch(/\/ws\?token=tok123$/);
    expect(estadoWs.value).toBe("conectando");
    WsFalso.ultimo.abrir();
    expect(estadoWs.value).toBe("aberto");
    expect(WsFalso.ultimo.enviados).toContainEqual({ tipo: "tela_ativa", tela: "mixer" });
    expect(WsFalso.ultimo.enviados).toContainEqual({ tipo: "mixer_ativo", ativo: true });
  });

  it("trocar de tela avisa o servidor (medidores só no mixer)", () => {
    iniciarTempoReal();
    WsFalso.ultimo.abrir();
    WsFalso.ultimo.enviados.length = 0;
    telaAtual.value = "cenas";
    expect(WsFalso.ultimo.enviados).toEqual([
      { tipo: "tela_ativa", tela: "cenas" },
      { tipo: "mixer_ativo", ativo: false },
    ]);
  });

  it("estado inicial traz usuário e valores; mudança atualiza", () => {
    iniciarTempoReal();
    WsFalso.ultimo.abrir();
    WsFalso.ultimo.receber({
      tipo: "estado_inicial",
      conectado: true,
      estado_lido: true,
      usuario: { id: 1, nome: "Ana", papel: "operador", permissoes: { master: true } },
      estado: { "50": 1200 },
    });
    expect(usuario.value?.nome).toBe("Ana");
    expect(mesaConectada.value).toBe(true);
    expect(lerValor(50)).toBe(1200);
    expect(conexao.value).toBe("conectado");
    WsFalso.ultimo.receber({ tipo: "mudanca", id: 50, valor: 900 });
    expect(lerValor(50)).toBe(900);
  });

  it("erros do servidor viram avisos", () => {
    iniciarTempoReal();
    WsFalso.ultimo.abrir();
    WsFalso.ultimo.receber({ tipo: "erro_permissao", mensagem: "Sem permissão no CH 3." });
    expect(avisos.value.map((a) => [a.texto, a.tipo])).toEqual([["Sem permissão no CH 3.", "aviso"]]);
  });

  it("fechamento 1008 encerra a sessão e não reconecta", () => {
    usuario.value = { id: 1, nome: "Ana", papel: "operador", permissoes: {} };
    iniciarTempoReal();
    WsFalso.ultimo.abrir();
    neutrosParaDesfazer.value = { "gate-3": [] };
    WsFalso.ultimo.cair(1008);
    expect(usuario.value).toBeNull();
    expect(neutrosParaDesfazer.value).toEqual({}); // o desfazer de uma mesa não vale em outra
    expect(estadoWs.value).toBe("parado");
    expect(localStorage.getItem("axios24s_token")).toBeNull();
    expect(avisos.value[0]?.texto).toMatch(/Sessão expirada/);
  });

  it("queda comum mostra 'sem conexão com o painel' (servidor fora: segue tentando)", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    usuario.value = { id: 1, nome: "Ana", papel: "operador", permissoes: {} };
    iniciarTempoReal();
    WsFalso.ultimo.abrir();
    WsFalso.ultimo.cair(1006);
    expect(conexao.value).toBe("painel_fora");
    await vi.waitFor(() => expect(proximaTentativaEm.value).not.toBeNull()); // agendou nova tentativa
    expect(usuario.value).not.toBeNull();
  });

  it("queda com sessão expirada (o navegador só vê 1006): encerra a sessão em vez de tentar para sempre", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ autenticado: false }), { status: 200 })));
    usuario.value = { id: 1, nome: "Ana", papel: "operador", permissoes: {} };
    iniciarTempoReal();
    WsFalso.ultimo.abrir();
    WsFalso.ultimo.cair(1006);
    await vi.waitFor(() => expect(usuario.value).toBeNull());
    expect(estadoWs.value).toBe("parado");
    expect(avisos.value[0]?.texto).toMatch(/Sessão expirada/);
  });

  it("queda com sessão ainda válida: mostra a contagem para a próxima tentativa", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ autenticado: true }), { status: 200 })));
    iniciarTempoReal();
    WsFalso.ultimo.abrir();
    WsFalso.ultimo.cair(1006);
    await vi.waitFor(() => expect(proximaTentativaEm.value).toBeGreaterThan(Date.now()));
    expect(tentativaWs.value).toBe(1);
  });

  it("queda da conexão trava os controles (estado 'não lido') até o estado inicial voltar", () => {
    iniciarTempoReal();
    WsFalso.ultimo.abrir();
    WsFalso.ultimo.receber({ tipo: "estado_inicial", conectado: true, estado_lido: true });
    expect(estadoLido.value).toBe(true);
    WsFalso.ultimo.cair(1006);
    expect(estadoLido.value).toBe(false);
  });

  it("enviar sem conexão avisa na tela", () => {
    expect(enviar({ tipo: "silenciar_tudo" })).toBe(false);
    expect(avisos.value.map((a) => a.texto)).toContain(AVISO_SEM_CONEXAO);
  });

  it("enviar devolve false quando não há conexão aberta", () => {
    expect(enviar({ tipo: "silenciar_tudo" })).toBe(false);
    iniciarTempoReal();
    expect(enviar({ tipo: "silenciar_tudo" })).toBe(false);
    WsFalso.ultimo.abrir();
    expect(enviar({ tipo: "silenciar_tudo" })).toBe(true);
  });
});

describe("monitor pessoal pelo WebSocket", () => {
  it("o estado inicial e os avisos atualizam quantos músicos esperam", () => {
    pedidosPendentes.value = 0;
    iniciarTempoReal();
    WsFalso.ultimo.abrir();
    WsFalso.ultimo.receber({ tipo: "estado_inicial", conectado: true, monitor_pendentes: 1 });
    expect(pedidosPendentes.value).toBe(1);
    WsFalso.ultimo.receber({ tipo: "monitor_atualizado", pendentes: 3 });
    expect(pedidosPendentes.value).toBe(3);
    WsFalso.ultimo.receber({ tipo: "monitor_atualizado", pendentes: 0 });
    expect(pedidosPendentes.value).toBe(0);
  });
});

describe("músico convidado tirado pelo operador", () => {
  it("a mensagem diz que o acesso foi encerrado (e não que a sessão expirou)", () => {
    usuario.value = { id: "monitor-abc", nome: "Ana", papel: "musico", permissoes: { retornos: [2] } };
    iniciarTempoReal();
    WsFalso.ultimo.abrir();
    WsFalso.ultimo.cair(1008);
    expect(usuario.value).toBeNull();
    expect(avisos.value[0]?.texto).toMatch(/acesso ao retorno foi encerrado/);
  });
});
