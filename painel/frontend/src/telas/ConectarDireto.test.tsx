import { cleanup, render, screen } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pararTempoReal } from "../estado/controlador";
import { ipValido, modoDireto } from "../estado/modoDireto";
import { podeAbrir, TELAS_SO_COM_SERVIDOR } from "../estado/roteador";
import { usuario } from "../estado/sessao";
import { definirPinDoPerfil, lembrarSessao, perfis, reiniciarPerfis } from "../mesaDireta/perfis";
import { logarComo } from "../testes/util";
import { ConectarDireto } from "./ConectarDireto";

class WsFalso {
  static todos: WsFalso[] = [];
  readyState = 0;
  binaryType = "";
  onopen = null;
  onmessage = null;
  onclose = null;
  onerror = null;
  constructor(public url: string) {
    WsFalso.todos.push(this);
  }
  send() {}
  close() {}
}

/** O administrador sempre tem PIN; aqui ele já entrou antes e a sessão ainda vale. */
function comSessaoDoAdmin(): void {
  reiniciarPerfis();
  definirPinDoPerfil(perfis.value[0]!.id, "1234");
  lembrarSessao(perfis.value[0]!);
}

beforeEach(() => {
  comSessaoDoAdmin();
  WsFalso.todos = [];
  vi.stubGlobal("WebSocket", WsFalso);
  usuario.value = null;
});
afterEach(() => {
  pararTempoReal();
  cleanup();
  modoDireto.value = false;
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("modo direto", () => {
  it("valida o endereço IPv4", () => {
    expect(ipValido("172.14.45.1")).toBe(true);
    expect(ipValido(" 192.168.0.10 ")).toBe(true);
    expect(ipValido("172.14.45")).toBe(false);
    expect(ipValido("172.14.45.256")).toBe(false);
    expect(ipValido("a.b.c.d")).toBe(false);
  });

  it("mostra o aviso do PC e só conecta com endereço válido, direto na mesa (porta 8088)", async () => {
    const u = userEvent.setup();
    render(<ConectarDireto />);
    expect(screen.getByText(/painel do PC e o app original desconectam/i)).toBeTruthy();
    const campo = screen.getByLabelText(/endereço da mesa/i);
    await u.clear(campo);
    await u.type(campo, "10.0.0");
    expect((screen.getByRole("button", { name: "Conectar" }) as HTMLButtonElement).disabled).toBe(true);
    await u.clear(campo);
    await u.type(campo, "10.0.0.7");
    await u.click(screen.getByRole("button", { name: "Conectar" }));
    expect(modoDireto.value).toBe(true);
    expect(WsFalso.todos.map((s) => s.url)).toEqual(["ws://10.0.0.7:8088/"]);
    expect(localStorage.getItem("ip_mesa_direta")).toBe("10.0.0.7");
    expect(await screen.findByText(/procurando a mesa em 10\.0\.0\.7/i)).toBeTruthy();
  });

  it("Cancelar para de procurar e volta ao formulário, sem reconectar sozinho", async () => {
    // Regressão: o Preact reaproveitava o botão Cancelar como o "Conectar" (type=submit); o clique que cancelava enviava o formulário e reconectava.
    const u = userEvent.setup();
    render(<ConectarDireto />);
    await u.click(screen.getByRole("button", { name: "Conectar" }));
    expect(await screen.findByText(/procurando a mesa em/i)).toBeTruthy();
    expect(WsFalso.todos).toHaveLength(1);
    await u.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(await screen.findByRole("button", { name: "Conectar" })).toBeTruthy();
    expect(screen.queryByText(/procurando a mesa em/i)).toBeNull();
    expect(WsFalso.todos).toHaveLength(1);
  });

  it("esconde as telas que dependem do servidor, mas deixa o mixer", () => {
    logarComo("admin");
    expect(podeAbrir("cenas")).toBe(true);
    modoDireto.value = true;
    for (const t of TELAS_SO_COM_SERVIDOR) expect(podeAbrir(t)).toBe(false);
    expect(podeAbrir("mixer")).toBe(true);
    expect(podeAbrir("retornos")).toBe(true);
  });

  it("no modo direto a Medição abre para o administrador (RTA no aparelho)", () => {
    logarComo("admin");
    modoDireto.value = true;
    expect(podeAbrir("medicao")).toBe(true);
    logarComo("basico");
    expect(podeAbrir("medicao")).toBe(false);
  });
});
