import { cleanup, render, screen, waitFor } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apagarToken } from "../api/token";
import { avisos } from "../estado/avisos";
import { pararTempoReal } from "../estado/controlador";
import { reiniciarLogin } from "../estado/login";
import { telaAtual } from "../estado/roteador";
import { usuario } from "../estado/sessao";
import { Login } from "./Login";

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

const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status });
const USUARIO = { id: "ana", nome: "Ana", papel: "operador", permissoes: { master: true, canais: "*", retornos: "*" } };

interface Opcoes {
  info?: { conectado: boolean };
  demo?: boolean;
  login?: (corpo: Record<string, unknown>) => Response;
  semRede?: boolean;
}

function simularServidor(op: Opcoes = {}) {
  const chamadasLogin: Array<Record<string, unknown>> = [];
  const fetchFalso = vi.fn(async (url: string, init?: RequestInit) => {
    if (op.semRede) throw new TypeError("Failed to fetch");
    if (url === "/api/info") return json({ versao_painel: "1.2.3", conectado: op.info?.conectado ?? true });
    if (url === "/api/mesa/modo-demo") return json({ modo_demo: op.demo ?? false });
    if (url === "/api/login") {
      const corpo = JSON.parse(String(init?.body)) as Record<string, unknown>;
      chamadasLogin.push(corpo);
      return (op.login ?? (() => json({ sucesso: true, token: "tk", usuario: USUARIO, expira_em_segundos: 1, lembrado: true })))(corpo);
    }
    return json({});
  });
  vi.stubGlobal("fetch", fetchFalso);
  return { chamadasLogin };
}

beforeEach(() => {
  vi.stubGlobal("WebSocket", WsFalso);
  apagarToken();
  usuario.value = null;
  avisos.value = [];
  telaAtual.value = "mixer";
  reiniciarLogin();
});
afterEach(() => {
  cleanup();
  pararTempoReal();
  apagarToken();
  vi.unstubAllGlobals();
});

const campoUsuario = () => screen.getByLabelText("Usuário") as HTMLInputElement;
const campoSenha = () => screen.getByLabelText("Senha") as HTMLInputElement;

describe("Login — usuário e senha", () => {
  it("mostra o selo da mesa e a versão do painel", async () => {
    simularServidor();
    render(<Login />);
    expect(await screen.findByText("Mesa conectada")).toBeTruthy();
    expect(await screen.findByText(/painel 1\.2\.3/)).toBeTruthy();
  });

  it("selo muda conforme a mesa: fora, demonstração e painel fora do ar", async () => {
    simularServidor({ info: { conectado: false } });
    const r = render(<Login />);
    expect(await screen.findByText("Mesa não encontrada")).toBeTruthy();
    r.unmount();

    simularServidor({ demo: true });
    render(<Login />);
    expect(await screen.findByText("Modo demonstração")).toBeTruthy();
    cleanup();

    simularServidor({ semRede: true });
    render(<Login />);
    expect(await screen.findByText("Sem conexão com o painel")).toBeTruthy();
  });

  it("botão Entrar só habilita com usuário e senha", async () => {
    simularServidor();
    const u = userEvent.setup();
    render(<Login />);
    const entrar = screen.getByRole("button", { name: "Entrar" }) as HTMLButtonElement;
    expect(entrar.disabled).toBe(true);
    await u.type(campoUsuario(), "ana");
    expect(entrar.disabled).toBe(true);
    await u.type(campoSenha(), "segredo");
    expect(entrar.disabled).toBe(false);
  });

  it("entra: envia usuário, senha e 'lembrar', mostra boas-vindas e abre a sessão", async () => {
    const { chamadasLogin } = simularServidor();
    const u = userEvent.setup();
    render(<Login />);
    await u.type(campoUsuario(), "  ana ");
    await u.type(campoSenha(), "segredo");
    await u.click(screen.getByRole("button", { name: "Entrar" }));
    await waitFor(() => expect(usuario.value?.nome).toBe("Ana"));
    expect(chamadasLogin).toEqual([{ usuario: "ana", senha: "segredo", lembrar: true }]);
    expect(avisos.value[0]?.texto).toBe("Bem-vindo, Ana!");
    expect(telaAtual.value).toBe("mixer"); // perfil com canais abre no mixer
    expect(localStorage.getItem("axios24s_token")).toBe("tk");
  });

  it("desmarcar 'manter conectado' não guarda o token no aparelho", async () => {
    const { chamadasLogin } = simularServidor();
    const u = userEvent.setup();
    render(<Login />);
    await u.click(screen.getByLabelText(/Manter conectado/));
    await u.type(campoUsuario(), "ana");
    await u.type(campoSenha(), "x");
    await u.click(screen.getByRole("button", { name: "Entrar" }));
    await waitFor(() => expect(usuario.value).not.toBeNull());
    expect(chamadasLogin[0]?.lembrar).toBe(false);
    expect(localStorage.getItem("axios24s_token")).toBeNull();
  });

  it("senha errada: mensagem genérica, não entra e mantém o que foi digitado", async () => {
    simularServidor({ login: () => json({ detail: "Senha incorreta para o usuário ana." }, 401) });
    const u = userEvent.setup();
    render(<Login />);
    await u.type(campoUsuario(), "ana");
    await u.type(campoSenha(), "errada");
    await u.click(screen.getByRole("button", { name: "Entrar" }));
    const alerta = await screen.findByRole("alert");
    expect(alerta.textContent).toBe("Usuário ou senha incorretos."); // não revela se o usuário existe
    expect(usuario.value).toBeNull();
    expect(campoUsuario().value).toBe("ana");
  });

  it("bloqueio por tentativas (429) mostra a mensagem do servidor", async () => {
    simularServidor({ login: () => json({ detail: "Muitas tentativas. Aguarde 60 segundos." }, 429) });
    const u = userEvent.setup();
    render(<Login />);
    await u.type(campoUsuario(), "ana");
    await u.type(campoSenha(), "x");
    await u.click(screen.getByRole("button", { name: "Entrar" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Muitas tentativas. Aguarde 60 segundos.");
  });

  it("mostrar a senha troca o tipo do campo", async () => {
    simularServidor();
    const u = userEvent.setup();
    render(<Login />);
    expect(campoSenha().type).toBe("password");
    await u.click(screen.getByRole("button", { name: "Mostrar a senha" }));
    expect(campoSenha().type).toBe("text");
    await u.click(screen.getByRole("button", { name: "Esconder a senha" }));
    expect(campoSenha().type).toBe("password");
  });

  it("'Esqueci a senha' abre e fecha a orientação", async () => {
    simularServidor();
    const u = userEvent.setup();
    render(<Login />);
    expect(screen.queryByRole("note")).toBeNull();
    await u.click(screen.getByRole("button", { name: "Esqueci a senha" }));
    expect(screen.getByRole("note").textContent).toMatch(/administrador/);
    await u.click(screen.getByRole("button", { name: "Esqueci a senha" }));
    expect(screen.queryByRole("note")).toBeNull();
  });
});

describe("Login — PIN", () => {
  async function abrirPin() {
    const u = userEvent.setup();
    render(<Login />);
    await u.click(screen.getByRole("button", { name: "Entrar com PIN" }));
    return u;
  }
  const pontosCheios = () => document.querySelectorAll(".pin-ponto-cheio").length;
  const botaoEntrarPin = () => screen.getByRole("button", { name: "Entrar com PIN" }) as HTMLButtonElement;

  it("o PIN é um link: abre o teclado numérico e dá para voltar", async () => {
    simularServidor();
    const u = await abrirPin();
    expect(screen.getByRole("group", { name: "Teclado numérico" })).toBeTruthy();
    expect(screen.queryByLabelText("Senha")).toBeNull();
    await u.click(screen.getByRole("button", { name: "Usar usuário e senha" }));
    expect(screen.getByLabelText("Senha")).toBeTruthy();
  });

  it("teclado na tela: pontos acompanham, apagar e limpar funcionam, máximo 6", async () => {
    simularServidor();
    const u = await abrirPin();
    for (const d of ["1", "2", "3"]) await u.click(screen.getByRole("button", { name: d }));
    expect(pontosCheios()).toBe(3);
    expect(botaoEntrarPin().disabled).toBe(true); // mínimo 4
    await u.click(screen.getByRole("button", { name: "4" }));
    expect(botaoEntrarPin().disabled).toBe(false);
    await u.click(screen.getByRole("button", { name: "Apagar o último dígito" }));
    expect(pontosCheios()).toBe(3);
    for (const d of ["5", "6", "7", "8"]) await u.click(screen.getByRole("button", { name: d }));
    expect(pontosCheios()).toBe(6);
    await u.click(screen.getByRole("button", { name: "Limpar tudo" }));
    expect(pontosCheios()).toBe(0);
  });

  it("teclado do aparelho: digita, apaga e Enter envia", async () => {
    const { chamadasLogin } = simularServidor();
    const u = await abrirPin();
    await u.keyboard("12x3");
    expect(pontosCheios()).toBe(3);
    await u.keyboard("{Backspace}45");
    expect(pontosCheios()).toBe(4);
    await u.keyboard("{Enter}");
    await waitFor(() => expect(usuario.value?.nome).toBe("Ana"));
    expect(chamadasLogin).toEqual([{ pin: "1245", lembrar: true }]);
  });

  it("PIN errado: mensagem, e o PIN é apagado para recomeçar", async () => {
    simularServidor({ login: () => json({ detail: "PIN incorreto." }, 401) });
    const u = await abrirPin();
    await u.keyboard("1234");
    await u.click(botaoEntrarPin());
    expect((await screen.findByRole("alert")).textContent).toBe("PIN incorreto. Tente novamente.");
    expect(pontosCheios()).toBe(0);
    expect(usuario.value).toBeNull();
  });

  it("trocar de modo limpa o erro e o PIN", async () => {
    simularServidor({ login: () => json({ detail: "x" }, 401) });
    const u = await abrirPin();
    await u.keyboard("1234{Enter}");
    await screen.findByRole("alert");
    await u.click(screen.getByRole("button", { name: "Usar usuário e senha" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("sem rede: mostra o erro de conexão em português", async () => {
    simularServidor({ semRede: true });
    const u = await abrirPin();
    await u.keyboard("1234");
    await u.click(botaoEntrarPin());
    expect((await screen.findByRole("alert")).textContent).toMatch(/Sem conexão com o painel/);
  });
});
