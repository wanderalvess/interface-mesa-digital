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

describe("HP e LP na curva", () => {
  const montar = (hp: number, lp: number) => {
    medidas(800, 300);
    const mexeu: Array<[string, number | null]> = [];
    render(<CurvaEq bandas={BANDAS} hp={hp} lp={lp} ativa="3" aoEscolher={() => {}} aoArrastarFiltro={(f, hz) => mexeu.push([f, hz])} rotulo="EQ" />);
    return mexeu;
  };
  const x = (hz: number) => (Math.log10(hz / 20) / 3) * 800;
  const svg = () => screen.getByRole("img", { name: "EQ" });

  it("arrastar o HP muda a frequência; encostar fora do centro não muda nada; na ponta desliga", () => {
    const mexeu = montar(80, 20000);
    fireEvent.pointerDown(screen.getByRole("button", { name: /HP.*80/ }), { clientX: x(80) - 8, clientY: 145 });
    expect(mexeu).toEqual([]);
    fireEvent.pointerMove(svg(), { clientX: x(160) - 8, clientY: 40 });
    expect(mexeu[0]![0]).toBe("H");
    expect(mexeu[0]![1]).toBeCloseTo(160, 0);
    fireEvent.pointerMove(svg(), { clientX: 0, clientY: 40 });
    expect(mexeu[1]).toEqual(["H", null]);
    fireEvent.pointerUp(svg());
    fireEvent.pointerMove(svg(), { clientX: 300, clientY: 40 });
    expect(mexeu.length).toBe(2);
  });

  it("desligados, HP e LP esperam nas pontas e podem ser puxados", () => {
    const mexeu = montar(20, 20000);
    expect(screen.getByRole("button", { name: /HP.*desligado/ })).toBeTruthy();
    fireEvent.pointerDown(screen.getByRole("button", { name: /LP.*desligado/ }), { clientX: 784, clientY: 145 });
    fireEvent.pointerMove(svg(), { clientX: x(8000) - 16, clientY: 200 });
    expect(mexeu[0]![0]).toBe("L");
    expect(mexeu[0]![1]).toBeCloseTo(8000, -1);
  });

  it("HP e LP ficam na linha de 0 dB; com o HP colado na banda 1, vale o mais perto do toque", () => {
    medidas(800, 300);
    const escolheu: string[] = [];
    render(<CurvaEq bandas={BANDAS} hp={90} lp={20000} ativa="3" aoEscolher={(b) => escolheu.push(b)} aoArrastar={() => {}} aoArrastarFiltro={() => {}} rotulo="EQ" />);
    const ys = Array.from(document.querySelectorAll(".eq-ponto-filtro circle")).map((c) => c.getAttribute("cy"));
    expect(new Set(ys)).toEqual(new Set(["145"]));
    const banda1 = screen.getByRole("button", { name: "Banda 1" });
    fireEvent.pointerDown(banda1, { clientX: x(90) - 12, clientY: 145 });
    fireEvent.pointerDown(banda1, { clientX: x(100) + 5, clientY: 145 });
    expect(escolheu).toEqual(["H", "1"]);
  });

  it("na tela do celular nenhum ponto cobre outro, com HP em 80 Hz e LP desligado", () => {
    medidas(320, 200);
    render(<CurvaEq bandas={BANDAS} hp={80} lp={20000} ativa="3" aoEscolher={() => {}} aoArrastarFiltro={() => {}} rotulo="EQ" />);
    const c = Array.from(document.querySelectorAll('.eq-ponto[role="button"] circle:not(.eq-ponto-toque)')).map((e) => Number(e.getAttribute("cx"))).sort((p, q) => p - q);
    expect(c.length).toBe(7);
    expect(Math.min(...c.slice(1).map((v, i) => v - c[i]!))).toBeGreaterThanOrEqual(19.9);
  });

  it("o corte dos graves é uma linha lisa, sem degraus", () => {
    montar(80, 20000);
    const ys = document.querySelector(".eq-curva")!.getAttribute("d")!.split(/[ML]/).filter(Boolean).map((p) => p.trim().split(" ").map(Number)).filter(([px]) => px! > x(60) && px! < x(78));
    const quedas = ys.slice(1).map((p, i) => ys[i]![1]! - p[1]!);
    expect(Math.max(...quedas) - Math.min(...quedas)).toBeLessThan(0.3);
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
