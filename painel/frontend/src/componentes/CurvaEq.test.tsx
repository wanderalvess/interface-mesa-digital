import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { freqDoX } from "../dominio/eq";
import { idCanal, idEqCanal } from "../dominio/ids";
import { valorDe } from "../estado/mesa";
import { limparEstado, logarComo } from "../testes/util";
import { CurvaEq, corDaBanda } from "./CurvaEq";
import { LedsDinamica, MiniEq } from "./MiniEq";

const BANDAS = [1, 2, 3, 4, 5].map((b) => ({ b, f: [100, 400, 1000, 3000, 10000][b - 1]!, gDb: 0, q: 1 }));

function medidas(w: number, h: number) {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ width: w, height: h, left: 0, top: 0, right: w, bottom: h, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
}

beforeEach(() => {
  limparEstado();
  logarComo("admin");
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("CurvaEq", () => {
  it("o desenho usa o tamanho real do elemento (círculos redondos, sem esticar)", () => {
    medidas(800, 300);
    render(<CurvaEq bandas={BANDAS} ativa="3" aoEscolher={() => {}} rotulo="EQ" />);
    expect(screen.getByRole("img", { name: "EQ" }).getAttribute("viewBox")).toBe("0 0 800 300");
    expect(screen.getByRole("img", { name: "EQ" }).getAttribute("preserveAspectRatio")).toBeNull(); // nunca "none"
  });

  it("eixo de 20 Hz a 20 kHz e de −12 a +12 dB", () => {
    render(<CurvaEq bandas={BANDAS} ativa="3" aoEscolher={() => {}} rotulo="EQ" />);
    const textos = Array.from(document.querySelectorAll("text.eq-rotulo")).map((t) => t.textContent);
    for (const t of ["20", "50", "100", "200", "500", "1k", "2k", "5k", "10k", "20k", "+12 dB", "−12 dB", "0"]) expect(textos).toContain(t);
  });

  it("cada ponto tem a cor da sua banda (a mesma das abas) e as 7 bandas da saída repetem as 5 cores", () => {
    expect(corDaBanda(1)).toBe("var(--eq-banda-1)");
    expect(corDaBanda(5)).toBe("var(--eq-banda-5)");
    expect(corDaBanda(6)).toBe("var(--eq-banda-1)");
    render(<CurvaEq bandas={BANDAS} ativa="3" aoEscolher={() => {}} rotulo="EQ" />);
    const cores = Array.from(document.querySelectorAll("g.eq-ponto")).map((g) => (g as SVGElement).style.getPropertyValue("--cor-banda"));
    expect(cores).toEqual([1, 2, 3, 4, 5].map((b) => `var(--eq-banda-${b})`));
  });

  it("escolher um ponto avisa qual banda; arrastar converte a posição em Hz e dB", () => {
    medidas(800, 300);
    const escolheu: string[] = [];
    const arrastou: Array<[number, number, number]> = [];
    render(<CurvaEq bandas={BANDAS} ativa="3" aoEscolher={(b) => escolheu.push(b)} aoArrastar={(b, hz, db) => arrastou.push([b, hz, db])} rotulo="EQ" />);
    const ponto = screen.getByRole("button", { name: "Banda 2" });
    fireEvent.pointerDown(ponto);
    expect(escolheu).toEqual(["2"]);
    const svg = screen.getByRole("img", { name: "EQ" });
    // meio do gráfico na horizontal; y no meio entre topo (14) e base (276) = 145 → 0 dB
    fireEvent.pointerMove(svg, { clientX: 400, clientY: 145 });
    expect(arrastou.length).toBe(1);
    expect(arrastou[0]![0]).toBe(2);
    expect(arrastou[0]![1]).toBe(freqDoX(400, 800));
    expect(Math.abs(arrastou[0]![2])).toBeLessThan(0.2);
    // bem no topo: +12 dB (nunca passa disso)
    fireEvent.pointerMove(svg, { clientX: 400, clientY: 0 });
    expect(arrastou[1]![2]).toBe(12);
  });
});

describe("EQ em miniatura e luzes G/C", () => {
  it("MiniEq desenha a curva do canal e só põe ponto colorido nas bandas mexidas", () => {
    const { rerender } = render(<MiniEq c={3} />);
    expect(screen.getByRole("img", { name: "Curva do EQ do canal 3" })).toBeTruthy();
    expect(document.querySelectorAll(".mini-eq circle")).toHaveLength(0); // tudo reto: nenhum ponto
    valorDe(idEqCanal(3, "ganho", 2)).value = 560; // +6 dB na banda 2
    valorDe(idEqCanal(3, "freq", 2)).value = 400;
    rerender(<MiniEq c={3} />);
    expect(document.querySelectorAll(".mini-eq circle")).toHaveLength(1);
    expect(document.querySelector(".mini-eq-curva")?.getAttribute("d")).toMatch(/^M/);
  });

  it("as luzes acendem com gate e compressor ligados e dizem 'sem leitura' antes de a mesa informar", () => {
    const { rerender } = render(<LedsDinamica c={2} />);
    expect(screen.getByRole("img", { name: /Gate do canal 2: sem leitura/ })).toBeTruthy();
    valorDe(idCanal(2, "gate")).value = 1;
    valorDe(idCanal(2, "compressor")).value = 0;
    rerender(<LedsDinamica c={2} />);
    expect(screen.getByRole("img", { name: /Gate do canal 2: ligado/ }).classList.contains("ligado")).toBe(true);
    expect(screen.getByRole("img", { name: /Compressor do canal 2: desligado/ }).classList.contains("ligado")).toBe(false);
  });
});
