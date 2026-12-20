import { cleanup, render, screen, waitFor, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmacaoRaiz } from "../componentes/Confirmacao";
import { CAPACIDADES, TEXTO_PERFIL } from "../dominio/perfis";
import { avisos } from "../estado/avisos";
import { estadoWs } from "../estado/controlador";
import { mesaConectada } from "../estado/mesa";
import { nomeDaPrevia, usuario, usuarioOriginal } from "../estado/sessao";
import { json, limparEstado, logarComo, mesaLida, simularRest } from "../testes/util";
import { Sistema } from "./Sistema";

function montar() {
  return render(
    <>
      <Sistema />
      <ConfirmacaoRaiz />
    </>,
  );
}

const USUARIOS = [
  { id: "admin", nome: "Administrador", papel: "admin", permissoes: { admin: true } },
  { id: "ana", nome: "Ana", papel: "operador", permissoes: { master: true, canais: "*", retornos: "*" } },
];

const ROTAS_BASE = {
  "GET /api/sistema/autostart": () => json({ iniciar_com_windows: false, ips_locais: ["192.168.0.10"], porta: 8000 }),
  "GET /api/usuarios": () => json({ usuarios: USUARIOS }),
  "GET /api/novidades": () => json({ versao_painel: "9.9.9", texto: "# Novidades\n- teste" }),
};

beforeEach(() => {
  limparEstado();
  mesaLida();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Sistema: categorias", () => {
  it("o administrador navega por 5 categorias; cada uma mostra só as suas coisas", async () => {
    simularRest(ROTAS_BASE);
    logarComo("admin");
    montar();
    const abas = screen.getAllByRole("tab").map((t) => t.textContent ?? "");
    for (const nome of ["Mesa e conexão", "Quem usa o painel", "Este aparelho", "O painel no computador", "Guias e novidades"]) expect(abas.some((a) => a.startsWith(nome))).toBe(true);
    expect(screen.getByRole("tab", { name: /Mesa e conexão/ }).getAttribute("aria-selected")).toBe("true");
    await userEvent.click(screen.getByRole("tab", { name: /Guias e novidades/ }));
    expect(screen.getByRole("tab", { name: /Guias e novidades/ }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tab", { name: /Mesa e conexão/ }).getAttribute("aria-selected")).toBe("false");
  });

  it("quem não é administrador não vê a categoria de usuários e perfis", () => {
    simularRest(ROTAS_BASE);
    logarComo("operador");
    montar();
    expect(screen.queryByRole("tab", { name: /Quem usa o painel/ })).toBeNull();
    expect(screen.getByRole("tab", { name: /Este aparelho/ })).toBeTruthy();
  });

  it("com a mesa fora, a categoria Mesa e conexão oferece Como reconectar", async () => {
    simularRest(ROTAS_BASE);
    estadoWs.value = "aberto";
    mesaConectada.value = false;
    logarComo("admin");
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Como reconectar" }));
    expect(await screen.findByRole("dialog", { name: "Reconectar à mesa" })).toBeTruthy();
  });
});

describe("Sistema: o que cada perfil vê", () => {
  it("administrador vê conectar à mesa, modo demonstração, conectados, perfis e usuários", async () => {
    simularRest(ROTAS_BASE);
    logarComo("admin");
    montar();
    for (const nome of [/Conectar à mesa/, /Modo Demonstração/, /Aparelhos conectados/, /Perfis de acesso/, /Usuários e permissões/]) {
      expect(screen.getByRole("button", { name: nome })).toBeTruthy();
    }
  });

  it.each(["operador", "basico", "musico", "leitura"])("%s não vê nenhuma opção de administrador", (papel) => {
    simularRest(ROTAS_BASE);
    logarComo(papel);
    montar();
    for (const nome of [/Conectar à mesa/, /Modo Demonstração/, /Aparelhos conectados/, /Perfis de acesso/, /Usuários e permissões/]) {
      expect(screen.queryByRole("button", { name: nome })).toBeNull();
    }
    // mas todos têm ajuda, novidades e sair
    expect(screen.getByRole("button", { name: /Central de ajuda/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Novidades/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Encerrar sessão/ })).toBeTruthy();
  });

  it("o interruptor de iniciar com o Windows só funciona para o administrador", async () => {
    simularRest(ROTAS_BASE);
    logarComo("operador");
    montar();
    const chave = (await screen.findByRole("switch", { name: /junto com o Windows/ })) as HTMLButtonElement;
    expect(chave.disabled).toBe(true);
    expect(screen.getByText(/http:\/\/192\.168\.0\.10:8000/)).toBeTruthy();
  });

  it("administrador liga o início com o Windows", async () => {
    const chamadas = simularRest({
      ...ROTAS_BASE,
      "POST /api/sistema/autostart": () => json({ sucesso: true, iniciar_com_windows: true, ips_locais: [], porta: 8000 }),
    });
    logarComo("admin");
    montar();
    const chave = await screen.findByRole("switch", { name: /junto com o Windows/ });
    await userEvent.setup().click(chave);
    await waitFor(() => expect(chave.getAttribute("aria-checked")).toBe("true"));
    expect(chamadas.find((c) => c.metodo === "POST")?.corpo).toEqual({ ativar: true });
  });

  it("não usa window.confirm", () => {
    const confirmNativo = vi.fn();
    vi.stubGlobal("confirm", confirmNativo);
    simularRest(ROTAS_BASE);
    logarComo("admin");
    montar();
    expect(confirmNativo).not.toHaveBeenCalled();
  });
});

describe("Sistema: novidades e conectados", () => {
  it("mostra a versão, a Evolução para quem usa (com onde funciona) e o histórico técnico recolhido", async () => {
    simularRest(ROTAS_BASE);
    logarComo("operador");
    montar();
    await userEvent.setup().click(screen.getByRole("button", { name: /Novidades/ }));
    expect(await screen.findByText(/Versão do painel: 9\.9\.9/)).toBeTruthy();
    expect(screen.getAllByText("No app e no PC").length).toBeGreaterThan(0);
    const tecnico = screen.getByText("Histórico técnico (para quem mantém o painel)").closest("details")!;
    expect(tecnico.open).toBe(false);
    expect(within(tecnico).getByText("teste")).toBeTruthy();
  });

  it("lista os aparelhos conectados com o perfil por extenso", async () => {
    simularRest({
      ...ROTAS_BASE,
      "GET /api/conectados": () => json({ total: 1, limite: 15, aparelhos: [{ usuario: "Ana", papel: "musico", ip: "192.168.0.20", tela: "meu_retorno", desde: "2026-11-27T10:00:00" }] }),
    });
    logarComo("admin");
    montar();
    await userEvent.setup().click(screen.getByRole("button", { name: /Aparelhos conectados/ }));
    expect(await screen.findByText("1 de 15 aparelhos em uso agora")).toBeTruthy();
    expect(screen.getByText(/192\.168\.0\.20 · tela: meu_retorno · desde 2026-11-27 10:00:00/)).toBeTruthy();
    expect(screen.getByText("Músico")).toBeTruthy();
  });
});

describe("Sistema: usuários", () => {
  const abrirUsuarios = async () => {
    logarComo("admin");
    montar();
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: /Usuários e permissões/ }));
    await screen.findByText("@ana");
    return u;
  };

  it("não oferece excluir o único administrador, mas oferece para os outros", async () => {
    simularRest(ROTAS_BASE);
    await abrirUsuarios();
    expect(screen.queryByRole("button", { name: "Excluir Administrador" })).toBeNull();
    expect(screen.getByRole("button", { name: "Excluir Ana" })).toBeTruthy();
  });

  it("excluir pede confirmação própria e só apaga depois do sim", async () => {
    const chamadas = simularRest({ ...ROTAS_BASE, "DELETE /api/usuarios/ana": () => json({ sucesso: true }) });
    const u = await abrirUsuarios();
    await u.click(screen.getByRole("button", { name: "Excluir Ana" }));
    const dialogo = await screen.findByRole("dialog", { name: "Excluir usuário" });
    expect(chamadas.some((c) => c.metodo === "DELETE")).toBe(false);
    await u.click(within(dialogo).getByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(chamadas.some((c) => c.metodo === "DELETE" && c.url === "/api/usuarios/ana")).toBe(true));
  });

  it("redefinir senha/PIN: exige algo, recusa PIN curto e envia só o que foi digitado", async () => {
    const chamadas = simularRest({ ...ROTAS_BASE, "POST /api/usuarios/ana/redefinir-senha": () => json({ sucesso: true }) });
    const u = await abrirUsuarios();
    await u.click(screen.getByRole("button", { name: "Redefinir senha ou PIN de Ana" }));
    const dialogo = await screen.findByRole("dialog", { name: "Redefinir senha ou PIN" });
    const redefinir = within(dialogo).getByRole("button", { name: "Redefinir" });

    await u.click(redefinir); // nada digitado
    expect((await within(dialogo).findByRole("alert")).textContent).toMatch(/ao menos uma nova senha/);

    await u.type(within(dialogo).getByLabelText(/Novo PIN/), "123");
    await u.click(redefinir);
    expect((await within(dialogo).findByRole("alert")).textContent).toMatch(/entre 4 e 6 números/);
    expect(chamadas.some((c) => c.metodo === "POST")).toBe(false);

    await u.type(within(dialogo).getByLabelText(/Novo PIN/), "456");
    await u.click(redefinir);
    await waitFor(() => expect(chamadas.find((c) => c.metodo === "POST")?.corpo).toEqual({ nova_senha: null, novo_pin: "123456" }));
    expect(avisos.value.map((a) => a.texto)).toContain("Credenciais atualizadas.");
  });

  it("o campo de PIN só aceita números", async () => {
    simularRest(ROTAS_BASE);
    const u = await abrirUsuarios();
    await u.click(screen.getByRole("button", { name: "Redefinir senha ou PIN de Ana" }));
    const campo = within(await screen.findByRole("dialog", { name: "Redefinir senha ou PIN" })).getByLabelText(/Novo PIN/) as HTMLInputElement;
    await u.type(campo, "1a2b3");
    expect(campo.value).toBe("123");
  });

  it("criar usuário exige 3 caracteres e senha, e manda o perfil de fábrica", async () => {
    const chamadas = simularRest({ ...ROTAS_BASE, "POST /api/usuarios": () => json({ sucesso: true }) });
    const u = await abrirUsuarios();
    await u.click(screen.getByRole("button", { name: "Novo usuário" }));
    const dialogo = await screen.findByRole("dialog", { name: "Novo usuário" });
    const salvar = within(dialogo).getByRole("button", { name: "Salvar" });
    await u.type(within(dialogo).getByLabelText(/Identificador/), "ab");
    await u.click(salvar);
    expect((await within(dialogo).findByRole("alert")).textContent).toMatch(/pelo menos 3 caracteres/);

    await u.type(within(dialogo).getByLabelText(/Identificador/), "c");
    await u.click(salvar);
    expect((await within(dialogo).findByRole("alert")).textContent).toMatch(/senha é obrigatória/);

    await u.type(within(dialogo).getByLabelText("Senha"), "segredo");
    await u.selectOptions(within(dialogo).getByLabelText(/Perfil/), "basico");
    await u.click(salvar);
    await waitFor(() => expect(chamadas.some((c) => c.metodo === "POST" && c.url === "/api/usuarios")).toBe(true));
    const corpo = chamadas.find((c) => c.metodo === "POST")?.corpo as Record<string, unknown>;
    expect(corpo).toMatchObject({ id: "abc", papel: "basico", senha: "segredo" });
    expect((corpo.permissoes as Record<string, unknown>).admin).toBe(false);
    expect((corpo.permissoes as Record<string, unknown>).retornos).toEqual([]);
  });
});

describe("Sistema: perfis de acesso", () => {
  const PERFIS = {
    perfis: {
      admin: { admin: true, canais: "*", retornos: "*", master: true },
      basico: { canais: "*", retornos: [], master: false },
    },
    padroes: {},
    personalizados: [],
  };

  it("mostra o texto de cada perfil e deixa o administrador sem editor", async () => {
    simularRest({ ...ROTAS_BASE, "GET /api/auth/perfis": () => json(PERFIS) });
    logarComo("admin");
    montar();
    await userEvent.setup().click(screen.getByRole("button", { name: /Perfis de acesso/ }));
    expect(await screen.findByText(TEXTO_PERFIL.basico![1])).toBeTruthy();
    expect(TEXTO_PERFIL.basico![1]).toContain("Só sobe e desce o volume e muta os canais.");
    expect(screen.getAllByRole("button", { name: "Salvar" })).toHaveLength(1); // só o perfil editável
  });

  it("o editor oferece as 8 capacidades, com o rótulo de ajustes do canal", () => {
    expect(CAPACIDADES).toHaveLength(8);
    expect(CAPACIDADES.map(([, r]) => r)).toContain("Ajustes do canal: pan, atraso e nomes");
  });

  it("salvar manda as permissões sem o campo admin", async () => {
    const chamadas = simularRest({
      ...ROTAS_BASE,
      "GET /api/auth/perfis": () => json(PERFIS),
      "PUT /api/auth/perfis/basico": () => json({ sucesso: true }),
    });
    logarComo("admin");
    montar();
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: /Perfis de acesso/ }));
    await u.click(await screen.findByLabelText("Master (volume geral)"));
    await u.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(chamadas.some((c) => c.metodo === "PUT")).toBe(true));
    const corpo = chamadas.find((c) => c.metodo === "PUT")?.corpo as Record<string, unknown>;
    expect(corpo.master).toBe(true);
    expect("admin" in corpo).toBe(false);
  });

  it("ver como este perfil troca só a tela e dá para voltar", async () => {
    simularRest({ ...ROTAS_BASE, "GET /api/auth/perfis": () => json(PERFIS) });
    logarComo("admin");
    montar();
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: /Perfis de acesso/ }));
    const botoes = await screen.findAllByRole("button", { name: "Ver como este perfil" });
    await u.click(botoes[1]!);
    expect(usuario.value?.papel).toBe("basico");
    expect(nomeDaPrevia.value).toBe("Voluntário");
    expect(usuarioOriginal.value?.papel).toBe("admin");
  });
});
