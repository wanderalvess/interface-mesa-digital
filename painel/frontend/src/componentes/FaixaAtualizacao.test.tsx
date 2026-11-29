import { cleanup, render, screen, waitFor } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { atualizacao, deveAvisar, faseAtualizacao, instalarAtualizacao, type InfoAtualizacao } from "../estado/atualizacao";
import { json, limparEstado, logarComo, simularRest } from "../testes/util";
import { ConfirmacaoRaiz } from "./Confirmacao";
import { FaixaAtualizacao } from "./FaixaAtualizacao";

const NOVA: InfoAtualizacao = { atual: "1.5.0", ultima: "1.6.0", nova: true, notas: "", url: "https://github.com/x/y/releases/tag/v1.6.0", pode_instalar: true, erro: null };

function montar() {
  return render(
    <>
      <FaixaAtualizacao />
      <ConfirmacaoRaiz />
    </>,
  );
}

beforeEach(() => {
  limparEstado();
  localStorage.clear();
  atualizacao.value = null;
  faseAtualizacao.value = "ocioso";
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("deveAvisar", () => {
  it("só quando há versão nova que ainda não foi dispensada", () => {
    expect(deveAvisar(null, null)).toBe(false);
    expect(deveAvisar({ ...NOVA, nova: false }, null)).toBe(false);
    expect(deveAvisar(NOVA, null)).toBe(true);
    expect(deveAvisar(NOVA, "1.6.0")).toBe(false);
    expect(deveAvisar(NOVA, "1.5.5")).toBe(true); // uma versão ainda mais nova avisa de novo
  });
});

describe("FaixaAtualizacao", () => {
  it("o administrador vê o aviso com a versão nova; quem não é admin não vê nada", async () => {
    simularRest({ "GET /api/atualizacao": () => json(NOVA) });
    logarComo("operador");
    const r = montar();
    await new Promise((x) => setTimeout(x, 20));
    expect(screen.queryByText(/disponível/)).toBeNull();
    r.unmount();

    logarComo("admin");
    montar();
    expect(await screen.findByText(/Versão 1\.6\.0 disponível/)).toBeTruthy();
    expect(screen.getByText(/Você está na 1\.5\.0/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Atualizar agora" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ver novidades" }).getAttribute("href")).toBe(NOVA.url);
  });

  it("sem versão nova não mostra nada", async () => {
    simularRest({ "GET /api/atualizacao": () => json({ ...NOVA, nova: false, ultima: "1.5.0" }) });
    logarComo("admin");
    montar();
    await new Promise((x) => setTimeout(x, 20));
    expect(screen.queryByText(/disponível/)).toBeNull();
  });

  it("'Depois' esconde o aviso e ele continua escondido ao voltar", async () => {
    simularRest({ "GET /api/atualizacao": () => json(NOVA) });
    logarComo("admin");
    const r = montar();
    await userEvent.click(await screen.findByRole("button", { name: "Depois" }));
    expect(screen.queryByText(/disponível/)).toBeNull();
    expect(localStorage.getItem("atualizacao_dispensada")).toBe("1.6.0");
    r.unmount();
    montar();
    await new Promise((x) => setTimeout(x, 20));
    expect(screen.queryByText(/disponível/)).toBeNull();
  });

  it("rodando pelo Python (sem o .exe) só avisa: não oferece instalar", async () => {
    simularRest({ "GET /api/atualizacao": () => json({ ...NOVA, pode_instalar: false }) });
    logarComo("admin");
    montar();
    expect(await screen.findByText(/Baixe o instalador novo no site/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Atualizar agora" })).toBeNull();
  });

  it("atualizar pede confirmação, só então manda instalar e mostra que está atualizando", async () => {
    const chamadas = simularRest({
      "GET /api/atualizacao": () => json(NOVA),
      "POST /api/atualizacao/instalar": () => json({ iniciado: true, versao_nova: "1.6.0" }),
      "GET /api/info": () => json({ versao_painel: "1.5.0" }),
    });
    logarComo("admin");
    montar();
    const u = userEvent.setup();
    await u.click(await screen.findByRole("button", { name: "Atualizar agora" }));
    expect(chamadas.some((c) => c.metodo === "POST")).toBe(false); // ainda não confirmou
    await u.click(await screen.findByRole("button", { name: "Cancelar" }));
    expect(chamadas.some((c) => c.metodo === "POST")).toBe(false);

    await u.click(screen.getByRole("button", { name: "Atualizar agora" }));
    const dialogo = await screen.findByRole("dialog");
    await u.click(Array.from(dialogo.querySelectorAll("button")).find((b) => b.textContent === "Atualizar agora")!);
    await waitFor(() => expect(chamadas.some((c) => c.metodo === "POST" && c.url === "/api/atualizacao/instalar")).toBe(true));
    expect(await screen.findByText(/Atualizando para a versão 1\.6\.0/)).toBeTruthy();
    faseAtualizacao.value = "ocioso"; // encerra a espera do teste
  });
});

describe("instalarAtualizacao", () => {
  it("espera o painel voltar na versão nova e então recarrega a página", async () => {
    vi.useFakeTimers();
    let versao = "1.5.0";
    simularRest({
      "POST /api/atualizacao/instalar": () => json({ iniciado: true, versao_nova: "1.6.0" }),
      "GET /api/info": () => json({ versao_painel: versao }),
    });
    const recarregar = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload: recarregar });
    atualizacao.value = NOVA;

    const fim = instalarAtualizacao();
    await vi.advanceTimersByTimeAsync(2100);
    expect(recarregar).not.toHaveBeenCalled(); // ainda na versão antiga
    versao = "1.6.0";
    await vi.advanceTimersByTimeAsync(2100);
    await fim;
    expect(recarregar).toHaveBeenCalledTimes(1);
  });

  it("se o servidor recusar, volta ao normal e avisa", async () => {
    simularRest({ "POST /api/atualizacao/instalar": () => json({ detail: "O arquivo baixado não confere." }, 400) });
    atualizacao.value = NOVA;
    await instalarAtualizacao();
    expect(faseAtualizacao.value).toBe("ocioso");
  });
});
