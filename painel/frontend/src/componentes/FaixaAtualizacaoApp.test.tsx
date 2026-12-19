import { cleanup, render, screen } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { atualizacaoApp, deveAvisarApp, ehMaisNova, faseAtualizacaoApp, numerosDaVersao } from "../estado/atualizacaoApp";
import { FaixaAtualizacaoApp } from "./FaixaAtualizacaoApp";

const INFO = { atual: "1.16.0", ultima: "1.17.0", apk: "https://github.com/x/y/releases/download/v1.17.0/app.apk", pagina: "https://github.com/x/y/releases/tag/v1.17.0" };

beforeEach(() => {
  localStorage.clear();
  atualizacaoApp.value = null;
  faseAtualizacaoApp.value = "ocioso";
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  delete (window as { AndroidAtualizacao?: unknown }).AndroidAtualizacao;
});

describe("versões", () => {
  it("compara número por número, não por texto", () => {
    expect(ehMaisNova("1.17.0", "1.16.0")).toBe(true);
    expect(ehMaisNova("1.10.0", "1.9.0")).toBe(true);
    expect(ehMaisNova("1.16.0", "1.16.0")).toBe(false);
    expect(ehMaisNova("1.15.9", "1.16.0")).toBe(false);
    expect(ehMaisNova("v2", "1.16.0")).toBe(true);
    expect(ehMaisNova("lixo", "1.16.0")).toBe(false);
    expect(numerosDaVersao("v1.16.0")).toEqual([1, 16, 0]);
  });
  it("não avisa de novo uma versão dispensada", () => {
    expect(deveAvisarApp(INFO, null)).toBe(true);
    expect(deveAvisarApp(INFO, "1.17.0")).toBe(false);
    expect(deveAvisarApp(null, null)).toBe(false);
  });
});

describe("FaixaAtualizacaoApp", () => {
  it("fora do app não aparece", () => {
    atualizacaoApp.value = INFO;
    render(<FaixaAtualizacaoApp />);
    expect(screen.queryByText(/disponível/)).toBeNull();
  });

  it("no app: aviso, Atualizar chama a ponte nativa com o endereço do .apk", async () => {
    const instalar = vi.fn();
    (window as { AndroidAtualizacao?: unknown }).AndroidAtualizacao = { versao: () => "1.16.0", instalar };
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false })));
    atualizacaoApp.value = INFO;
    render(<FaixaAtualizacaoApp />);
    expect(screen.getByText(/Versão 1.17.0 disponível/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Atualizar" }));
    expect(instalar).toHaveBeenCalledWith(INFO.apk);
    expect(screen.getByText(/Baixando a versão 1.17.0/)).toBeTruthy();
    window.__atualizacaoEvento?.("progresso", "40");
    expect(await screen.findByText(/40%/)).toBeTruthy();
  });

  it("Depois some o aviso desta versão", async () => {
    (window as { AndroidAtualizacao?: unknown }).AndroidAtualizacao = { versao: () => "1.16.0", instalar: vi.fn() };
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false })));
    atualizacaoApp.value = INFO;
    render(<FaixaAtualizacaoApp />);
    await userEvent.click(screen.getByRole("button", { name: "Depois" }));
    expect(screen.queryByText(/disponível/)).toBeNull();
  });
});
