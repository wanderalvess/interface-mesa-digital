import { act, cleanup, render, screen } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.hoisted(() => vi.fn<(mensagem: unknown) => boolean>(() => true));
vi.mock("../estado/controlador", () => ({ enviar: (mensagem: unknown) => enviarFalso(mensagem), conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" }));

import { reiniciarCanal } from "../estado/canal";
import { RENOVAR_RTA_MS, SEM_RESPOSTA_RTA_MS, aoReceberRtaMesa, bandasParaDbfs, rtaMesa } from "../estado/rtaMesa";
import { limparEstado, logarComo, mesaLida } from "../testes/util";
import { EqCanal } from "./EqCanal";

beforeEach(() => {
  vi.useFakeTimers();
  limparEstado();
  reiniciarCanal();
  enviarFalso.mockClear();
  rtaMesa.value = null;
  mesaLida();
  logarComo("operador");
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const pedidos = () => enviarFalso.mock.calls.map(([m]) => m as { tipo: string; canal?: number }).filter((m) => m.tipo === "rta_mesa");
const umKhz = Array.from({ length: 31 }, (_, i) => (i === 17 ? 49 : 0));

describe("RTA da própria mesa na tela do EQ do canal", () => {
  it("escala medida com tons: 1 unidade = 1 dB, 49 = −20 dBFS e 0 = silêncio", () => {
    expect(bandasParaDbfs([49, 39, 29, 0])).toEqual([-20, -30, -40, null]);
  });

  it("desligado, não pede nada à mesa; ligar pede o canal e renova a cada 2 s; desligar manda parar", async () => {
    render(<EqCanal />);
    expect(pedidos()).toHaveLength(0);
    await act(async () => {
      await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(screen.getByRole("button", { name: "RTA da mesa" }));
    });
    expect(pedidos()).toEqual([{ tipo: "rta_mesa", canal: 1 }]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(RENOVAR_RTA_MS * 2 + 50);
    });
    expect(pedidos().length).toBeGreaterThanOrEqual(3); // pedido + 2 renovações

    await act(async () => {
      await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(screen.getByRole("button", { name: "RTA da mesa: ligado" }));
    });
    expect(enviarFalso).toHaveBeenLastCalledWith({ tipo: "rta_mesa_parar" });
  });

  it("desenha as barras da mesa atrás da curva só para o canal mostrado", async () => {
    render(<EqCanal />);
    await act(async () => {
      await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(screen.getByRole("button", { name: "RTA da mesa" }));
    });
    expect(document.querySelectorAll(".eq-rta")).toHaveLength(0);
    act(() => aoReceberRtaMesa({ tipo: "rta_mesa", canal: 1, bandas: umKhz }));
    expect(document.querySelectorAll(".eq-rta")).toHaveLength(1); // só a banda de 1 kHz tem som
    act(() => aoReceberRtaMesa({ tipo: "rta_mesa", canal: 2, bandas: umKhz })); // leitura de outro canal não vale
    expect(document.querySelectorAll(".eq-rta")).toHaveLength(0);
    act(() => aoReceberRtaMesa({ tipo: "rta_mesa", canal: null, bandas: null })); // desligou
    expect(rtaMesa.value).toBeNull();
  });

  it("avisa quando a mesa não responde (firmware anterior ao 1.0.3)", async () => {
    render(<EqCanal />);
    await act(async () => {
      await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(screen.getByRole("button", { name: "RTA da mesa" }));
    });
    expect(screen.queryByRole("status")).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SEM_RESPOSTA_RTA_MS + 100);
    });
    expect(screen.getByRole("status").textContent).toMatch(/firmware 1\.0\.3/);
  });
});
