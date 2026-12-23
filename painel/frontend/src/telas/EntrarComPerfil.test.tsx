import { cleanup, render, screen } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pararTempoReal } from "../estado/controlador";
import { demoDireto, modoDireto } from "../estado/modoDireto";
import { cenaAtiva } from "../estado/mesa";
import { telaAtual } from "../estado/roteador";
import { usuario } from "../estado/sessao";
import { adicionarPerfil, reiniciarPerfis } from "../mesaDireta/perfis";
import { ConectarDireto } from "./ConectarDireto";

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  reiniciarPerfis();
  usuario.value = null;
  telaAtual.value = "ajuda"; // diferente do Mixer, para o teste ver a troca
});
afterEach(() => {
  pararTempoReal();
  cleanup();
  vi.useRealTimers();
  modoDireto.value = false;
  demoDireto.value = false;
  localStorage.clear();
});

describe("entrar com perfil pela tela de conexão", () => {
  it("demonstração: escolhe a Maria, digita o PIN e entra como voluntária, no Mixer", async () => {
    adicionarPerfil("Maria", "basico", "1234");
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<ConectarDireto />);
    await u.click(screen.getByRole("button", { name: /demonstração/i }));
    await u.click(await screen.findByRole("button", { name: /Maria/ }));
    await u.type(screen.getByLabelText("PIN de Maria"), "1234");
    await u.click(screen.getByRole("button", { name: "Entrar" }));
    await vi.advanceTimersByTimeAsync(3000);
    expect(demoDireto.value).toBe(true);
    expect(usuario.value?.nome).toBe("Maria");
    expect(telaAtual.value).toBe("mixer");
  });

  it("a cena em uso da mesa real não aparece na demonstração", async () => {
    localStorage.setItem("cenas_app", JSON.stringify([{ nome: "Culto", valores: { "1": 1 } }]));
    localStorage.setItem("cena_ativa_app", "Culto");
    cenaAtiva.value = "Culto"; // o app publica a marca guardada ao abrir
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<ConectarDireto />);
    await u.click(screen.getByRole("button", { name: /demonstração/i }));
    await u.click(await screen.findByRole("button", { name: /Operador/ }));
    await vi.advanceTimersByTimeAsync(3000);
    expect(demoDireto.value).toBe(true);
    expect(cenaAtiva.value).toBe("");
    expect(localStorage.getItem("cena_ativa_app")).toBe("Culto");
  });

  it("PIN errado não entra", async () => {
    adicionarPerfil("Maria", "basico", "1234");
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<ConectarDireto />);
    await u.click(screen.getByRole("button", { name: /demonstração/i }));
    await u.click(await screen.findByRole("button", { name: /Maria/ }));
    await u.type(screen.getByLabelText("PIN de Maria"), "0000");
    await u.click(screen.getByRole("button", { name: "Entrar" }));
    await vi.advanceTimersByTimeAsync(3000);
    expect(usuario.value).toBeNull();
  });
});
