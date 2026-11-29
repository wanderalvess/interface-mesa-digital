import { cleanup, render, screen } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SeloConexao } from "../componentes/SeloConexao";
import type { Tela } from "../dominio/permissoes";
import { estadoWs } from "../estado/controlador";
import { estadoLido, mesaConectada, modoDemo } from "../estado/mesa";
import { instalado, instalar, origemSegura, ouvirInstalacao, podeInstalar } from "../estado/pwa";
import { TELAS_MENU } from "../estado/roteador";
import { limparEstado, logarComo } from "../testes/util";
import { telaMigrada } from "./registro";
import { ENDERECOS_CONHECIDOS, ModalConectarMesa } from "./sistema/Pequenos";

beforeEach(() => {
  limparEstado();
  estadoWs.value = "aberto";
});
afterEach(() => {
  cleanup();
  estadoWs.value = "parado";
});

describe("pronto para o corte", () => {
  it("todas as telas do menu (e canal / EQ do canal) já existem no front novo", () => {
    const todas: Tela[] = [...TELAS_MENU.map((t) => t.id), "canal", "eq_canal"];
    expect(todas.filter((t) => !telaMigrada(t))).toEqual([]);
  });

  it("o indicador mostra 'Lendo a mesa…' só conectado e antes da leitura terminar", () => {
    mesaConectada.value = true;
    estadoLido.value = false;
    const r = render(<SeloConexao />);
    expect(screen.getByText(/Lendo a mesa…/)).toBeTruthy();
    estadoLido.value = true;
    r.rerender(<SeloConexao />);
    expect(screen.queryByText(/Lendo a mesa…/)).toBeNull();
    mesaConectada.value = false;
    estadoLido.value = false;
    r.rerender(<SeloConexao />);
    expect(screen.queryByText(/Lendo a mesa…/)).toBeNull(); // mesa fora: o indicador mostra a desconexão
  });

  it("no modo demonstração também mostra 'Lendo a mesa…' enquanto lê", () => {
    modoDemo.value = true;
    mesaConectada.value = true;
    estadoLido.value = false;
    render(<SeloConexao />);
    expect(screen.getByText(/Lendo a mesa…/)).toBeTruthy();
  });

  it("atalhos de endereço: cabo de rede 192.168.1.1 e Wi-Fi da mesa 172.14.45.1", async () => {
    logarComo("admin");
    render(<ModalConectarMesa aoFechar={() => undefined} />);
    expect(ENDERECOS_CONHECIDOS.map((e) => e.ip)).toEqual(["192.168.1.1", "172.14.45.1"]);
    await userEvent.setup().click(screen.getByRole("button", { name: "Wi-Fi da própria mesa: 172.14.45.1" }));
    expect((screen.getByLabelText("Endereço IP da mesa") as HTMLInputElement).value).toBe("172.14.45.1");
  });
});

describe("instalar como aplicativo", () => {
  it("só oferece em endereço seguro (https ou localhost)", () => {
    expect(origemSegura({ protocol: "https:", hostname: "painel.igreja" } as Location)).toBe(true);
    expect(origemSegura({ protocol: "http:", hostname: "localhost" } as Location)).toBe(true);
    expect(origemSegura({ protocol: "http:", hostname: "192.168.1.50" } as Location)).toBe(false);
  });

  it("guarda o pedido do navegador e usa quando a pessoa toca em instalar", async () => {
    const alvo = new EventTarget() as unknown as Window;
    ouvirInstalacao(alvo);
    const prompt = vi.fn(async () => undefined);
    const ev = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt, userChoice: Promise.resolve({ outcome: "accepted" as const }) });
    alvo.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
    expect(podeInstalar.value).toBe(true);
    expect(await instalar()).toBe(true);
    expect(prompt).toHaveBeenCalled();
    expect(instalado.value).toBe(true);
    expect(podeInstalar.value).toBe(false);
  });
});
