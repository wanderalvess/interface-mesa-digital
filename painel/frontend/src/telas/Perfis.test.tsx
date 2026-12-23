import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { adicionarPerfil, perfilAtivo, perfis, reiniciarPerfis } from "../mesaDireta/perfis";
import { podeAbrir } from "../estado/roteador";
import { modoDireto } from "../estado/modoDireto";
import { logarComo } from "../testes/util";
import { ConfirmacaoRaiz } from "../componentes/Confirmacao";
import { registrar, registros } from "../mesaDireta/auditoria";
import { Configuracoes } from "./Configuracoes";
import { EscolherPerfil, reiniciarEscolhaDePerfil } from "./EscolherPerfil";

beforeEach(() => {
  reiniciarEscolhaDePerfil();
  reiniciarPerfis();
  localStorage.clear();
});
afterEach(cleanup);

describe("Quem está usando?", () => {
  it("perfil sem PIN entra direto", async () => {
    adicionarPerfil("Maria", "basico");
    const pronto = vi.fn();
    render(<EscolherPerfil aoPronto={pronto} aoVoltar={() => undefined} />);
    await userEvent.setup().click(screen.getByRole("button", { name: /Maria/ }));
    expect(pronto).toHaveBeenCalledTimes(1);
    expect(perfilAtivo.value.nome).toBe("Maria");
  });

  it("perfil com PIN: PIN errado não entra, certo entra", async () => {
    adicionarPerfil("João", "operador", "4321");
    const pronto = vi.fn();
    const u = userEvent.setup();
    render(<EscolherPerfil aoPronto={pronto} aoVoltar={() => undefined} />);
    await u.click(screen.getByRole("button", { name: /João/ }));
    const campo = screen.getByLabelText("PIN de João");
    await u.type(campo, "1111");
    await u.click(screen.getByRole("button", { name: "Entrar" }));
    expect(screen.getByRole("alert").textContent).toMatch(/incorreto/i);
    expect(pronto).not.toHaveBeenCalled();
    await u.type(screen.getByLabelText("PIN de João"), "4321");
    await u.click(screen.getByRole("button", { name: "Entrar" }));
    expect(pronto).toHaveBeenCalledTimes(1);
    expect(perfilAtivo.value.nome).toBe("João");
  });

  it("depois de 5 erros seguidos bloqueia por um tempo, mesmo com o PIN certo", async () => {
    adicionarPerfil("Ana", "operador", "2468");
    const pronto = vi.fn();
    const u = userEvent.setup();
    render(<EscolherPerfil aoPronto={pronto} aoVoltar={() => undefined} />);
    await u.click(screen.getByRole("button", { name: /Ana/ }));
    for (let i = 0; i < 5; i++) {
      await u.type(screen.getByLabelText("PIN de Ana"), "0000");
      await u.click(screen.getByRole("button", { name: "Entrar" }));
    }
    await u.type(screen.getByLabelText("PIN de Ana"), "2468");
    await u.click(screen.getByRole("button", { name: "Entrar" }));
    expect(pronto).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toMatch(/espere/i);
  });
});

describe("Configurações", () => {
  it("só existe no app direto e só para o administrador", () => {
    logarComo("operador");
    modoDireto.value = false;
    expect(podeAbrir("config")).toBe(false);
    modoDireto.value = true;
    expect(podeAbrir("config")).toBe(false); // operador comum não vê
    logarComo("admin");
    expect(podeAbrir("config")).toBe(true);
    modoDireto.value = false;
    expect(podeAbrir("config")).toBe(false); // fora do app direto não existe
  });

  it("cria perfil, define e tira PIN, remove só depois de confirmar", async () => {
    const u = userEvent.setup();
    render(<><Configuracoes /><ConfirmacaoRaiz /></>);
    await u.click(screen.getByRole("tab", { name: "Acesso" }));
    await u.type(screen.getByLabelText("Nome"), "Carlos");
    await u.selectOptions(screen.getByLabelText("Tipo"), "leitura");
    await u.click(screen.getByRole("button", { name: "Criar perfil" }));
    expect(perfis.value.map((p) => p.nome)).toContain("Carlos");

    await u.click(screen.getByRole("button", { name: "Definir PIN de Carlos" }));
    await u.type(screen.getByLabelText("Novo PIN de Carlos"), "7777");
    await u.click(screen.getByRole("button", { name: "Salvar" }));
    expect(perfis.value.find((p) => p.nome === "Carlos")!.pin).toBeDefined();

    await u.click(screen.getByRole("button", { name: "Tirar PIN de Carlos" }));
    expect(perfis.value.find((p) => p.nome === "Carlos")!.pin).toBeUndefined();

    await u.click(screen.getByRole("button", { name: "Remover Carlos" }));
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cancelar" }));
    expect(perfis.value.map((p) => p.nome)).toContain("Carlos");
    await u.click(screen.getByRole("button", { name: "Remover Carlos" }));
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Remover perfil" }));
    await waitFor(() => expect(perfis.value.map((p) => p.nome)).not.toContain("Carlos"));
  });

  it("limpar o registro pergunta antes: cancelar mantém, confirmar apaga", async () => {
    registros.value = [];
    registrar("CH 1 silenciado", "Operador");
    const u = userEvent.setup();
    render(<><Configuracoes /><ConfirmacaoRaiz /></>);
    await u.click(screen.getByRole("tab", { name: "Registro" }));
    await u.click(screen.getByRole("button", { name: "Limpar registro" }));
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cancelar" }));
    expect(registros.value).toHaveLength(1);
    await u.click(screen.getByRole("button", { name: "Limpar registro" }));
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Limpar registro" }));
    await waitFor(() => expect(registros.value).toHaveLength(0));
  });

  it("o botão de criar só habilita com nome e PIN válido", async () => {
    const u = userEvent.setup();
    render(<Configuracoes />);
    await u.click(screen.getByRole("tab", { name: "Acesso" }));
    const criar = screen.getByRole("button", { name: "Criar perfil" }) as HTMLButtonElement;
    expect(criar.disabled).toBe(true);
    await u.type(screen.getByLabelText("Nome"), "Bia");
    expect(criar.disabled).toBe(false);
    fireEvent.input(screen.getByLabelText(/PIN \(opcional/), { target: { value: "12" } });
    expect(criar.disabled).toBe(true);
  });

  it("endereço da mesa: só salva se for um IPv4 válido e diferente do atual", async () => {
    const u = userEvent.setup();
    render(<Configuracoes />);
    await u.click(screen.getByRole("tab", { name: "Mesa" }));
    const salvar = screen.getByRole("button", { name: "Salvar e reconectar" }) as HTMLButtonElement;
    expect(salvar.disabled).toBe(true);
    const campo = screen.getByLabelText("Endereço da mesa");
    await u.clear(campo);
    await u.type(campo, "999.1.1.1");
    expect(salvar.disabled).toBe(true);
    await u.clear(campo);
    await u.type(campo, "10.0.0.9");
    expect(salvar.disabled).toBe(false);
  });
});

import { PERFIL_INICIAL, perfilAtivo as perfilAtivoSinal, perfilDaSessao as sessaoDoPerfil, perfis as perfisSinal } from "../mesaDireta/perfis";

describe("administrador sem PIN entra direto", () => {
  it("sem PIN, não pede nada, entra e a sessão fica lembrada", async () => {
    const pronto = vi.fn();
    const u = userEvent.setup();
    render(<EscolherPerfil aoPronto={pronto} aoVoltar={() => undefined} />);
    await u.click(screen.getByRole("button", { name: /Operador/ }));
    expect(pronto).toHaveBeenCalledTimes(1);
    expect(perfisSinal.value.find((p) => p.id === PERFIL_INICIAL.id)!.pin).toBeUndefined();
    expect(perfilAtivoSinal.value.id).toBe(PERFIL_INICIAL.id);
    expect(sessaoDoPerfil()?.id).toBe(PERFIL_INICIAL.id);
  });
});
