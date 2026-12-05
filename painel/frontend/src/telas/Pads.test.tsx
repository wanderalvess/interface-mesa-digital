import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fade, notaAtiva, trocarMotorDePads, volume } from "../estado/pads";
import type { MotorPads } from "../pads/motor";
import { perfilPodeVer } from "../dominio/permissoes";
import { Pads } from "./Pads";

const motorFalso = {
  notaAtiva: null as number | null,
  tocar: vi.fn((i: number) => {
    motorFalso.notaAtiva = i;
  }),
  parar: vi.fn(() => {
    motorFalso.notaAtiva = null;
  }),
  definirVolume: vi.fn(),
};

beforeEach(() => {
  motorFalso.notaAtiva = null;
  motorFalso.tocar.mockClear();
  motorFalso.parar.mockClear();
  motorFalso.definirVolume.mockClear();
  trocarMotorDePads(motorFalso as unknown as MotorPads);
  fade.value = 4;
  volume.value = 0.5;
});
afterEach(cleanup);

describe("tela Pads", () => {
  it("mostra os 12 tons e toca o tom tocado, marcando-o como ativo", async () => {
    render(<Pads />);
    expect(screen.getAllByRole("button").filter((b) => b.classList.contains("pad")).length).toBe(12);
    await userEvent.setup().click(screen.getByRole("button", { name: "D" }));
    expect(motorFalso.tocar).toHaveBeenCalledWith(2, 4);
    expect(notaAtiva.value).toBe(2);
  });

  it("tocar o tom ativo de novo para o pad; Parar pad também", async () => {
    const u = userEvent.setup();
    const { rerender } = render(<Pads />);
    await u.click(screen.getByRole("button", { name: "G" }));
    expect(notaAtiva.value).toBe(7);
    await u.click(screen.getByRole("button", { name: "G" }));
    expect(motorFalso.parar).toHaveBeenCalledWith(4);
    expect(notaAtiva.value).toBeNull();
    await u.click(screen.getByRole("button", { name: "A" }));
    rerender(<Pads />);
    await u.click(screen.getByRole("button", { name: "Parar pad" }));
    expect(notaAtiva.value).toBeNull();
  });

  it("o tempo de transição vale na próxima troca e o volume vai ao motor", async () => {
    const u = userEvent.setup();
    render(<Pads />);
    await u.click(screen.getByRole("button", { name: "8 s" }));
    await u.click(screen.getByRole("button", { name: "C" }));
    expect(motorFalso.tocar).toHaveBeenCalledWith(0, 8);
    fireEvent.input(screen.getByLabelText("Volume do pad"), { target: { value: "30" } });
    expect(motorFalso.definirVolume).toHaveBeenLastCalledWith(0.3);
  });

  it("só quem controla o Master (e o administrador) vê a tela", () => {
    expect(perfilPodeVer("pads", { master: true }, false)).toBe(true);
    expect(perfilPodeVer("pads", {}, false)).toBe(false);
    expect(perfilPodeVer("pads", {}, true)).toBe(true);
  });
});
