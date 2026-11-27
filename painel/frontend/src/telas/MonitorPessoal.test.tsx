import { cleanup, render, screen, waitFor } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PainelMonitor } from "../api/tipos";
import { apagarToken } from "../api/token";
import { ConfirmacaoRaiz } from "../componentes/Confirmacao";
import { FaixaPedidosMonitor } from "../componentes/FaixaPedidosMonitor";
import { avisos } from "../estado/avisos";
import { pararTempoReal } from "../estado/controlador";
import { cancelarPedido, consultarPedido, reiniciarLogin } from "../estado/login";
import { pedidosPendentes } from "../estado/monitor";
import { telaAtual } from "../estado/roteador";
import { usuario } from "../estado/sessao";
import { Login } from "./Login";
import { MonitorPessoal, auxSugerido } from "./MonitorPessoal";

class WsFalso {
  readyState = 0;
  onopen = null;
  onmessage = null;
  onclose = null;
  onerror = null;
  constructor(public url: string) {}
  send() {}
  close() {}
}

type Chamada = { metodo: string; url: string; corpo: unknown };
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status });

function simular(rotas: (c: Chamada) => Response | undefined): Chamada[] {
  const chamadas: Chamada[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const c = { metodo: init?.method ?? "GET", url, corpo: init?.body ? JSON.parse(String(init.body)) : undefined };
      chamadas.push(c);
      if (url === "/api/info") return json({ versao_painel: "x", conectado: true });
      if (url === "/api/mesa/modo-demo") return json({ modo_demo: false });
      return rotas(c) ?? json({ detail: "não esperado" }, 404);
    }),
  );
  return chamadas;
}

beforeEach(() => {
  vi.stubGlobal("WebSocket", WsFalso);
  apagarToken();
  usuario.value = null;
  avisos.value = [];
  telaAtual.value = "mixer";
  pedidosPendentes.value = 0;
  reiniciarLogin();
});
afterEach(() => {
  cleanup();
  cancelarPedido();
  pararTempoReal();
  apagarToken();
  vi.unstubAllGlobals();
});

describe("auxSugerido", () => {
  it("o primeiro AUX livre", () => {
    expect(auxSugerido([])).toBe(1);
    expect(auxSugerido([{ aux: 1 }, { aux: 2 }, { aux: 4 }])).toBe(3);
    expect(auxSugerido(Array.from({ length: 8 }, (_, i) => ({ aux: i + 1 })))).toBe(1);
  });
});

describe("músico pedindo acesso (tela de entrada)", () => {
  const MUSICO = { id: "monitor-1", nome: "Ana", papel: "musico", permissoes: { retornos: [3], canais: [] } };

  async function pedir(u: ReturnType<typeof userEvent.setup>) {
    render(<Login />);
    await u.click(await screen.findByRole("button", { name: "Sou músico: pedir acesso ao meu retorno" }));
    await u.type(screen.getByLabelText("Seu nome"), "Ana");
    await u.type(screen.getByLabelText("Código do monitor (4 números)"), "12a34");
    await u.click(screen.getByRole("button", { name: "Pedir acesso" }));
  }

  it("só aceita números no código e manda nome e código", async () => {
    const chamadas = simular((c) => (c.url === "/api/monitor/pedir" ? json({ id: "p1", segredo: "s1" }) : undefined));
    const u = userEvent.setup();
    await pedir(u);
    expect(chamadas.find((c) => c.url === "/api/monitor/pedir")?.corpo).toEqual({ nome: "Ana", codigo: "1234" });
    expect(await screen.findByText(/Pedido enviado/)).toBeTruthy();
  });

  it("aprovado: entra direto no Meu retorno, com o acesso guardado no aparelho", async () => {
    simular((c) => {
      if (c.url === "/api/monitor/pedir") return json({ id: "p1", segredo: "s1" });
      if (c.url.startsWith("/api/monitor/pedido/p1")) return json({ status: "aprovado", token: "tk-musico", aux: 3, usuario: MUSICO });
      return undefined;
    });
    const u = userEvent.setup();
    await pedir(u);
    await consultarPedido();
    expect(usuario.value?.nome).toBe("Ana");
    expect(telaAtual.value).toBe("meu_retorno");
    expect(localStorage.getItem("axios24s_token")).toBe("tk-musico");
    expect(avisos.value[0]?.texto).toMatch(/AUX 3/);
  });

  it("consulta leva o segredo do pedido", async () => {
    const chamadas = simular((c) => {
      if (c.url === "/api/monitor/pedir") return json({ id: "p1", segredo: "s e/1" });
      if (c.url.startsWith("/api/monitor/pedido/")) return json({ status: "pendente" });
      return undefined;
    });
    const u = userEvent.setup();
    await pedir(u);
    await consultarPedido();
    expect(chamadas.at(-1)?.url).toBe("/api/monitor/pedido/p1?segredo=s%20e%2F1");
    expect(screen.getByText(/Pedido enviado/)).toBeTruthy(); // continua esperando
  });

  it.each([
    ["recusado", /recusou/],
    ["expirado", /expirou/],
  ])("%s: volta ao formulário com a explicação", async (status, texto) => {
    simular((c) => {
      if (c.url === "/api/monitor/pedir") return json({ id: "p1", segredo: "s1" });
      if (c.url.startsWith("/api/monitor/pedido/")) return json({ status });
      return undefined;
    });
    const u = userEvent.setup();
    await pedir(u);
    await consultarPedido();
    expect((await screen.findByRole("alert")).textContent).toMatch(texto);
    expect(usuario.value).toBeNull();
  });

  it("código errado: mostra a mensagem do servidor", async () => {
    simular((c) => (c.url === "/api/monitor/pedir" ? json({ detail: "Código errado. Confira o código na tela do operador." }, 400) : undefined));
    const u = userEvent.setup();
    await pedir(u);
    expect((await screen.findByRole("alert")).textContent).toMatch(/Código errado/);
  });

  it("cancelar volta ao formulário e para de perguntar", async () => {
    const chamadas = simular((c) => (c.url === "/api/monitor/pedir" ? json({ id: "p1", segredo: "s1" }) : json({ status: "pendente" })));
    const u = userEvent.setup();
    await pedir(u);
    await u.click(screen.getByRole("button", { name: "Cancelar o pedido" }));
    expect(screen.getByLabelText("Seu nome")).toBeTruthy();
    const antes = chamadas.length;
    await consultarPedido(); // sem pedido: não faz nada
    expect(chamadas.length).toBe(antes);
  });
});

describe("operador: cartão do monitor pessoal", () => {
  const PAINEL: PainelMonitor = {
    codigo: "4821",
    pedidos: [{ id: "p1", nome: "Bia", ip: "10.0.0.5", criado_em: Date.now() / 1000 }],
    musicos: [{ id: "monitor-x", nome: "Caio", aux: 1, ip: "10.0.0.6", desde: Date.now() / 1000 }],
  };
  const montar = () =>
    render(
      <>
        <MonitorPessoal />
        <ConfirmacaoRaiz />
      </>,
    );

  it("mostra o código, quem pede e quem está conectado", async () => {
    simular((c) => (c.url === "/api/monitor" ? json(PAINEL) : undefined));
    montar();
    expect(await screen.findByText("4821")).toBeTruthy();
    expect(screen.getByText("Bia")).toBeTruthy();
    expect(screen.getByText("Caio")).toBeTruthy();
    // sugere o primeiro AUX livre (o 1 é do Caio)
    expect((screen.getByLabelText("Retorno de Bia") as HTMLSelectElement).value).toBe("2");
  });

  it("aprovar manda o AUX escolhido; escolher um AUX ocupado avisa", async () => {
    const chamadas = simular((c) => {
      if (c.url === "/api/monitor") return json(PAINEL);
      if (c.url === "/api/monitor/pedidos/p1/aprovar") return json({ sucesso: true });
      return undefined;
    });
    const u = userEvent.setup();
    montar();
    await u.selectOptions(await screen.findByLabelText("Retorno de Bia"), "1");
    expect(screen.getByText(/já é de Caio/)).toBeTruthy();
    await u.selectOptions(screen.getByLabelText("Retorno de Bia"), "5");
    await u.click(screen.getByRole("button", { name: "Aprovar" }));
    await waitFor(() => expect(chamadas.find((c) => c.url === "/api/monitor/pedidos/p1/aprovar")?.corpo).toEqual({ aux: 5 }));
  });

  it("recusar e encerrar (com confirmação)", async () => {
    const chamadas = simular((c) => {
      if (c.url === "/api/monitor") return json(PAINEL);
      if (c.metodo === "POST") return json({ sucesso: true });
      return undefined;
    });
    const u = userEvent.setup();
    montar();
    await u.click(await screen.findByRole("button", { name: "Recusar" }));
    await waitFor(() => expect(chamadas.some((c) => c.url === "/api/monitor/pedidos/p1/recusar")).toBe(true));
    await u.click(screen.getByRole("button", { name: "Encerrar acesso" }));
    expect(chamadas.some((c) => c.url.endsWith("/encerrar"))).toBe(false); // ainda não confirmou
    await u.click(screen.getAllByRole("button", { name: "Encerrar acesso" }).at(-1)!);
    await waitFor(() => expect(chamadas.some((c) => c.url === "/api/monitor/musicos/monitor-x/encerrar")).toBe(true));
  });

  it("aviso no topo só para quem aprova, e não na própria tela de Retornos", () => {
    pedidosPendentes.value = 2;
    usuario.value = { id: "op", nome: "Op", papel: "operador", permissoes: { master: true } };
    const { unmount } = render(<FaixaPedidosMonitor />);
    expect(screen.getByText("2 músicos pedindo")).toBeTruthy();
    unmount();
    telaAtual.value = "retornos";
    render(<FaixaPedidosMonitor />);
    expect(screen.queryByText(/pedindo/)).toBeNull();
    cleanup();
    telaAtual.value = "mixer";
    usuario.value = { id: "m", nome: "M", papel: "musico", permissoes: { retornos: [1] } };
    render(<FaixaPedidosMonitor />);
    expect(screen.queryByText(/pedindo/)).toBeNull();
  });
});
