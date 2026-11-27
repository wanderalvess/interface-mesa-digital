import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ClienteWs, esperaDaTentativa, type EstadoWs, type SocketLike } from "./ws";
import type { MensagemServidor } from "./tipos";

class SocketFalso implements SocketLike {
  static todos: SocketFalso[] = [];
  readyState = 0;
  onopen: SocketLike["onopen"] = null;
  onmessage: SocketLike["onmessage"] = null;
  onclose: SocketLike["onclose"] = null;
  onerror: SocketLike["onerror"] = null;
  enviados: string[] = [];
  fechado = false;
  constructor(public url: string) {
    SocketFalso.todos.push(this);
  }
  send(d: string) {
    this.enviados.push(d);
  }
  close() {
    this.fechado = true;
  }
  abrir() {
    this.readyState = 1;
    this.onopen?.({});
  }
  receber(obj: unknown) {
    this.onmessage?.({ data: typeof obj === "string" ? obj : JSON.stringify(obj) });
  }
  cair(code = 1006) {
    this.readyState = 3;
    this.onclose?.({ code });
  }
}

function montar() {
  const estados: Array<[EstadoWs, number]> = [];
  const msgs: MensagemServidor[] = [];
  const naoAut = vi.fn();
  const aoAbrir = vi.fn();
  let token = "t1";
  const c = new ClienteWs({
    url: () => `ws://x/ws?token=${token}`,
    aoMensagem: (m) => msgs.push(m),
    aoEstado: (e, t) => estados.push([e, t]),
    aoNaoAutorizado: naoAut,
    aoAbrir,
    criarSocket: (u) => new SocketFalso(u),
  });
  return { c, estados, msgs, naoAut, aoAbrir, trocarToken: (t: string) => (token = t) };
}
const ultimo = () => SocketFalso.todos[SocketFalso.todos.length - 1]!;

beforeEach(() => {
  SocketFalso.todos = [];
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe("esperaDaTentativa", () => {
  it("3 s, 4 s, … e trava em 10 s", () => {
    expect([1, 2, 3, 8, 9, 50].map(esperaDaTentativa)).toEqual([3000, 4000, 5000, 10000, 10000, 10000]);
  });
});

describe("ClienteWs", () => {
  it("conecta, avisa que abriu e entrega mensagens", () => {
    const { c, estados, msgs, aoAbrir } = montar();
    c.iniciar();
    expect(ultimo().url).toBe("ws://x/ws?token=t1");
    ultimo().abrir();
    expect(estados.at(-1)).toEqual(["aberto", 0]);
    expect(aoAbrir).toHaveBeenCalledOnce();
    ultimo().receber({ tipo: "mudanca", id: 5, valor: 10 });
    expect(msgs).toEqual([{ tipo: "mudanca", id: 5, valor: 10 }]);
  });

  it("mensagem inválida não derruba nada", () => {
    const { c, msgs } = montar();
    const erro = vi.spyOn(console, "error").mockImplementation(() => undefined);
    c.iniciar();
    ultimo().abrir();
    ultimo().receber("isso não é json");
    expect(msgs).toEqual([]);
    expect(erro).toHaveBeenCalled();
    erro.mockRestore();
  });

  it("enviar só funciona com o socket aberto", () => {
    const { c } = montar();
    c.iniciar();
    expect(c.enviar({ tipo: "silenciar_tudo" })).toBe(false);
    ultimo().abrir();
    expect(c.enviar({ tipo: "definir", id: 1, valor: 2 })).toBe(true);
    expect(JSON.parse(ultimo().enviados[0]!)).toEqual({ tipo: "definir", id: 1, valor: 2 });
  });

  it("reconecta com espera crescente e zera ao conseguir", () => {
    const { c, estados, trocarToken } = montar();
    c.iniciar();
    ultimo().cair();
    expect(estados.at(-1)).toEqual(["reconectando", 1]);
    expect(SocketFalso.todos).toHaveLength(1);
    vi.advanceTimersByTime(2999);
    expect(SocketFalso.todos).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(SocketFalso.todos).toHaveLength(2);

    ultimo().cair(); // segunda queda: espera de 4 s
    vi.advanceTimersByTime(3999);
    expect(SocketFalso.todos).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(SocketFalso.todos).toHaveLength(3);

    trocarToken("t2");
    ultimo().abrir();
    expect(c.tentativas).toBe(0);
    ultimo().cair();
    vi.advanceTimersByTime(3000); // voltou a esperar 3 s
    expect(SocketFalso.todos).toHaveLength(4);
    expect(ultimo().url).toBe("ws://x/ws?token=t2"); // pegou o token novo
  });

  it("guarda quando será a próxima tentativa (para a contagem regressiva)", () => {
    const { c } = montar();
    c.iniciar();
    const antes = Date.now();
    ultimo().cair();
    expect(c.proximaTentativaEm).toBe(antes + 3000);
  });

  it("tentar agora reconecta sem esperar", () => {
    const { c } = montar();
    c.iniciar();
    ultimo().cair();
    c.tentarAgora();
    expect(SocketFalso.todos).toHaveLength(2);
    vi.advanceTimersByTime(60_000);
    expect(SocketFalso.todos).toHaveLength(2); // o timer antigo foi cancelado
  });

  it("código 1008 avisa e NÃO reconecta", () => {
    const { c, naoAut, estados } = montar();
    c.iniciar();
    ultimo().abrir();
    ultimo().cair(1008);
    expect(naoAut).toHaveBeenCalledOnce();
    expect(estados.at(-1)).toEqual(["parado", 0]);
    vi.advanceTimersByTime(60_000);
    expect(SocketFalso.todos).toHaveLength(1);
  });

  it("parar cancela a reconexão e fecha o socket", () => {
    const { c, estados } = montar();
    c.iniciar();
    const s = ultimo();
    s.abrir();
    c.parar();
    expect(s.fechado).toBe(true);
    expect(estados.at(-1)).toEqual(["parado", 0]);
    s.cair(); // evento atrasado do socket antigo é ignorado
    vi.advanceTimersByTime(60_000);
    expect(SocketFalso.todos).toHaveLength(1);
  });

  describe("verificação de sessão quando a conexão cai", () => {
    function montarComVerificacao(verificar: () => Promise<boolean>) {
      const naoAut = vi.fn();
      const estados: Array<[EstadoWs, number]> = [];
      const c = new ClienteWs({
        url: () => "ws://x/ws",
        aoMensagem: () => undefined,
        aoEstado: (e, t) => estados.push([e, t]),
        aoNaoAutorizado: naoAut,
        verificarSessao: verificar,
        criarSocket: (u) => new SocketFalso(u),
      });
      return { c, naoAut, estados };
    }
    const deixarPromessasRodarem = () => vi.advanceTimersByTimeAsync(0);

    it("sessão inválida (handshake recusado, código 1006): para e avisa, sem reconectar", async () => {
      const { c, naoAut, estados } = montarComVerificacao(() => Promise.resolve(false));
      c.iniciar();
      ultimo().cair(1006);
      await deixarPromessasRodarem();
      expect(naoAut).toHaveBeenCalledOnce();
      expect(estados.at(-1)).toEqual(["parado", 0]);
      await vi.advanceTimersByTimeAsync(60_000);
      expect(SocketFalso.todos).toHaveLength(1);
    });

    it("sessão válida: reconecta normalmente depois da espera", async () => {
      const { c, naoAut } = montarComVerificacao(() => Promise.resolve(true));
      c.iniciar();
      ultimo().cair(1006);
      await deixarPromessasRodarem();
      expect(naoAut).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(3000);
      expect(SocketFalso.todos).toHaveLength(2);
    });

    it("não deu para verificar (rede fora): segue tentando", async () => {
      const { c, naoAut } = montarComVerificacao(() => Promise.reject(new Error("rede")));
      c.iniciar();
      ultimo().cair(1006);
      await deixarPromessasRodarem();
      expect(naoAut).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(3000);
      expect(SocketFalso.todos).toHaveLength(2);
    });

    it("avisa 'reconectando' na hora, sem esperar a verificação", () => {
      const { c, estados } = montarComVerificacao(() => new Promise(() => undefined)); // nunca responde
      c.iniciar();
      ultimo().cair(1006);
      expect(estados.at(-1)).toEqual(["reconectando", 1]);
    });

    it("resposta atrasada de uma verificação velha é ignorada (parar no meio)", async () => {
      let responder: (v: boolean) => void = () => undefined;
      const { c, naoAut } = montarComVerificacao(() => new Promise<boolean>((r) => (responder = r)));
      c.iniciar();
      ultimo().cair(1006);
      c.parar();
      responder(false);
      await deixarPromessasRodarem();
      expect(naoAut).not.toHaveBeenCalled();
    });

    it("tentar agora durante a verificação não gera conexão dupla", async () => {
      let responder: (v: boolean) => void = () => undefined;
      const { c } = montarComVerificacao(() => new Promise<boolean>((r) => (responder = r)));
      c.iniciar();
      ultimo().cair(1006);
      c.tentarAgora();
      expect(SocketFalso.todos).toHaveLength(2);
      responder(true);
      await deixarPromessasRodarem();
      await vi.advanceTimersByTimeAsync(60_000);
      expect(SocketFalso.todos).toHaveLength(2); // a verificação velha não agendou outra tentativa
    });
  });

  it("evento de um socket antigo não atrapalha o novo", () => {
    const { c, msgs } = montar();
    c.iniciar();
    const velho = ultimo();
    c.tentarAgora();
    velho.receber({ tipo: "mudanca", id: 1, valor: 1 });
    expect(msgs).toEqual([]);
  });
});
