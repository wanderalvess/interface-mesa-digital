import { cleanup, render, screen } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.hoisted(() => vi.fn<(mensagem: unknown) => boolean>(() => true));
vi.mock("../estado/controlador", () => ({ enviar: (mensagem: unknown) => enviarFalso(mensagem), conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" }));

import { ganhoEqEm, formaDoTipo, type BandaEq } from "../dominio/eq";
import { idEqCanal } from "../dominio/ids";
import { reiniciarCanal } from "../estado/canal";
import { reiniciarComandos } from "../estado/comandos";
import { valorDe } from "../estado/mesa";
import { limparEstado, logarComo, mesaLida } from "../testes/util";
import { EqCanal } from "./EqCanal";

beforeEach(() => {
  limparEstado();
  reiniciarCanal();
  reiniciarComandos();
  enviarFalso.mockClear();
  mesaLida();
  logarComo("operador");
  for (let b = 1; b <= 5; b++) {
    valorDe(idEqCanal(1, "tipo", b)).value = 7; // sino
    valorDe(idEqCanal(1, "freq", b)).value = [100, 400, 1000, 3000, 10000][b - 1]!;
    valorDe(idEqCanal(1, "ganho", b)).value = 500;
    valorDe(idEqCanal(1, "q", b)).value = 100;
  }
});
afterEach(() => cleanup());

const abaDaBanda = (n: number) => screen.getAllByRole("tab").find((t) => t.textContent === `Banda ${n}`)!;

describe("EQ do canal: tipo da banda (sino ou prateleira, firmware 1.0.3)", () => {
  it("o tipo é lido da mesa: 7 = sino; 6 na banda 1 e 5 na banda 5 = prateleira; o resto cai em sino", () => {
    expect(formaDoTipo(1, 7)).toBe("sino");
    expect(formaDoTipo(1, 6)).toBe("prateleira-graves");
    expect(formaDoTipo(5, 5)).toBe("prateleira-agudos");
    expect(formaDoTipo(5, 6)).toBe("sino");
    expect(formaDoTipo(3, 5)).toBe("sino");
    expect(formaDoTipo(1, undefined)).toBe("sino");
  });

  it("a curva da prateleira de graves sobe tudo abaixo da frequência e some acima; a de agudos faz o contrário", () => {
    const graves: BandaEq = { b: 1, f: 200, gDb: 6, q: 1, forma: "prateleira-graves" };
    expect(ganhoEqEm(20, [graves])).toBeGreaterThan(5.9);
    expect(ganhoEqEm(200, [graves])).toBeCloseTo(3, 1); // metade do ganho na frequência da banda
    expect(ganhoEqEm(20000, [graves])).toBeLessThan(0.1);
    const agudos: BandaEq = { b: 5, f: 8000, gDb: -4, q: 1, forma: "prateleira-agudos" };
    expect(ganhoEqEm(20000, [agudos])).toBeLessThan(-3.9);
    expect(ganhoEqEm(20, [agudos])).toBeGreaterThan(-0.1);
    const sino: BandaEq = { ...graves, forma: "sino" };
    expect(ganhoEqEm(20, [sino])).toBeLessThan(0.5); // o sino não sobe o fim da escala
  });

  it("só as bandas 1 e 5 mostram Sino/Prateleira; escolher grava 6 ou 5, e Sino volta a 7", async () => {
    render(<EqCanal />);
    const u = userEvent.setup();
    expect(screen.queryByRole("group", { name: "Formato da banda 3" })).toBeNull(); // a banda 3 (aberta) não tem
    await u.click(abaDaBanda(1));
    expect(screen.getByRole("button", { name: "Sino" }).getAttribute("aria-pressed")).toBe("true");
    await u.click(screen.getByRole("button", { name: "Prateleira" }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idEqCanal(1, "tipo", 1), valor: 6 });
    expect(screen.getByText("Prateleira de graves")).toBeTruthy();

    await u.click(abaDaBanda(5));
    await u.click(screen.getByRole("button", { name: "Prateleira" }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idEqCanal(1, "tipo", 5), valor: 5 });
    await u.click(screen.getByRole("button", { name: "Sino" }));
    // mudança seguida no mesmo ajuste sai no envio seguinte (um a cada 40 ms por parâmetro)
    await vi.waitFor(() => expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idEqCanal(1, "tipo", 5), valor: 7 }));
  });
});
