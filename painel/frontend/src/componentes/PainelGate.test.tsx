import { act, cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../estado/controlador", () => ({ enviar: () => true, conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" }));

import { nivelDbDaEntrada } from "../dominio/medidores";
import { idCanal } from "../dominio/ids";
import { publicarMedidores, zerarMedidores } from "../estado/medidores";
import { lerValor, valorDe } from "../estado/mesa";
import { medindoReducao, reducao } from "../estado/reducaoGanho";
import { limparEstado, logarComo, mesaLida } from "../testes/util";
import { PainelGate } from "./PainelGate";

const ids = {
  liga: idCanal(1, "gate"), limiar: idCanal(1, "gate_threshold"), ataque: idCanal(1, "gate_attack"),
  espera: idCanal(1, "gate_hold"), decaimento: idCanal(1, "gate_decay"), sidechain: idCanal(1, "gate_sidechain"),
};
let relogio = 0;
/** Leitura dos medidores 100 ms depois da anterior, com os níveis dados (canal → dB). */
const som = (niveis: Record<number, number>) =>
  act(() => {
    relogio += 100;
    publicarMedidores({ tipo: "medidores", nivel_db: Array.from({ length: 25 }, (_, i) => niveis[i + 1] ?? -71) });
  });
const estado = () => document.querySelector(".gate-estado")!.textContent;
const montar = (travado = false) => render(<PainelGate entrada={1} ids={ids} travado={travado} />);
const alca = () => document.querySelector(".gate-pegar")!;

beforeEach(() => {
  limparEstado();
  mesaLida();
  logarComo("operador");
  zerarMedidores();
  vi.spyOn(performance, "now").mockImplementation(() => relogio);
  for (const [id, v] of [[ids.liga, 1], [ids.limiar, 40], [ids.ataque, 3], [ids.espera, 0], [ids.decaimento, 5], [ids.sidechain, 0]] as const) valorDe(id).value = v;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  medindoReducao.value = false;
  reducao.value = null;
});

describe("gate ao vivo", () => {
  it("abre com som acima do limiar e fecha abaixo dele, mesmo em níveis que a barrinha não mostra", () => {
    montar();
    som({ 1: -35 });
    expect(estado()).toBe("Aberto: o som passa");
    som({ 1: -50 });
    expect(estado()).toBe("Fechado: som cortado");
  });

  it("as barras mostram o que entra e o que sai: fechado, entra som e não sai nada", () => {
    montar();
    const altura = (i: number) => Number(/scaleY\(([\d.]+)/.exec(document.querySelectorAll<SVGRectElement>(".gate-barra")[i]!.style.transform)![1]);
    som({ 1: -20 });
    expect(altura(0)).toBeGreaterThan(0);
    expect(altura(1)).toBe(altura(0));
    som({ 1: -50 });
    expect(altura(0)).toBeGreaterThan(0);
    expect(altura(1)).toBe(0);
  });

  it("a espera segura o gate aberto depois que o som cai", () => {
    valorDe(ids.espera).value = 250;
    montar();
    som({ 1: -20 });
    som({ 1: -60 });
    som({ 1: -60 });
    expect(estado()).toBe("Aberto: o som passa");
    som({ 1: -60 });
    expect(estado()).toBe("Fechado: som cortado");
  });

  it("com sidechain, quem abre é o som do outro canal", () => {
    valorDe(ids.sidechain).value = 3;
    montar();
    som({ 1: -10, 3: -70 });
    expect(estado()).toBe("Fechado: som cortado");
    som({ 1: -10, 3: -10 });
    expect(estado()).toBe("Aberto: o som passa");
    expect(screen.getByText(/Escutando CH 3/)).toBeTruthy();
  });

  it("medindo, vale o que a mesa diz e não a conta", () => {
    medindoReducao.value = true;
    reducao.value = { canal: 1, gate: 84, comp: 0, em: 0 };
    montar();
    som({ 1: -10 });
    expect(estado()).toBe("Fechado: som cortado");
    expect(screen.getByText(/lido da mesa/)).toBeTruthy();
  });

  it("desligado diz que tudo passa", () => {
    valorDe(ids.liga).value = 0;
    montar();
    som({ 1: -70 });
    expect(estado()).toBe("Desligado: todo o som passa");
    // a bolinha do som some: a curva apagada não está valendo
    expect(document.querySelector<SVGGElement>(".gate-bola")!.style.opacity).toBe("0");
  });

  it("em qualquer limiar o T e o valor ficam dentro do desenho, e o gráfico é quadrado", () => {
    montar();
    for (const v of [0, 5, 40, 75, 80]) {
      act(() => void (valorDe(ids.limiar).value = v));
      const t = document.querySelector(".gate-alca")!;
      const n = (e: Element, a: string) => Number(e.getAttribute(a));
      expect(n(t, "cy") - n(t, "r")).toBeGreaterThan(1);
      expect(n(t, "cy") + n(t, "r")).toBeLessThan(299);
      const texto = document.querySelector(".gate-alca-texto")!;
      expect(n(texto, "y")).toBeGreaterThan(14);
      expect(n(texto, "y")).toBeLessThan(299);
    }
    const fundo = document.querySelector(".gate-fundo")!;
    expect(fundo.getAttribute("width")).toBe(fundo.getAttribute("height"));
  });

  it("arrastar no gráfico muda o limiar na mesa e para em −80 e 0 dB; travado não muda", () => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: 440, height: 300, right: 440, bottom: 300, x: 0, y: 0, toJSON: () => null });
    montar();
    // o T está em x = 232 (−40 dB): pegar 9 px ao lado não muda nada, e o arraste conta a partir dali
    fireEvent.pointerDown(alca(), { clientX: 241, clientY: 60 });
    expect(lerValor(ids.limiar)).toBe(40);
    fireEvent.pointerMove(alca(), { clientX: 272.75, clientY: 60 });
    expect(lerValor(ids.limiar)).toBe(30);
    fireEvent.pointerMove(alca(), { clientX: -50, clientY: 60 });
    expect(lerValor(ids.limiar)).toBe(80);
    fireEvent.pointerUp(alca());
    fireEvent.pointerMove(alca(), { clientX: 400, clientY: 60 });
    expect(lerValor(ids.limiar)).toBe(80);
    // soltar e um "mover" atrasado antes de a tela redesenhar: o gráfico segue o ajuste, não fica preso
    act(() => {
      fireEvent.pointerDown(alca(), { clientX: 274.5, clientY: 60 });
      fireEvent.pointerUp(alca());
      fireEvent.pointerMove(alca(), { clientX: 400, clientY: 60 });
    });
    act(() => void (valorDe(ids.limiar).value = 80));
    expect(screen.getByRole("img", { name: "Gate ligado: corta o som abaixo de −80 dB." })).toBeTruthy();
    cleanup();
    montar(true);
    fireEvent.pointerDown(alca(), { clientX: 274.5, clientY: 60 });
    expect(lerValor(ids.limiar)).toBe(80);
  });
});

describe("nível em dB da entrada", () => {
  it("usa a lista completa; sem ela (servidor antigo) cai na barrinha", () => {
    expect(nivelDbDaEntrada({ nivel_db: [-55, -71] }, 1)).toBe(-55);
    expect(nivelDbDaEntrada({ nivel_db: [-55, -71] }, 2)).toBe(-80);
    expect(nivelDbDaEntrada({ canais: { "1": 0 } }, 1)).toBe(-80);
    expect(nivelDbDaEntrada({ canais: { "1": 15 / 44 } }, 1)).toBeCloseTo(-15);
  });
});
