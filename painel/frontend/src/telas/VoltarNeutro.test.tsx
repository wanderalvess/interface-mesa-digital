import { act, cleanup, render, screen } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.hoisted(() => vi.fn<(mensagem: unknown) => boolean>(() => true));
const conectado = vi.hoisted(() => ({ valor: true }));
vi.mock("../estado/controlador", () => ({ canal48v: vi.fn(), enviar: (mensagem: unknown) => enviarFalso(mensagem), conexaoAberta: () => conectado.valor, AVISO_SEM_CONEXAO: "sem conexão" }));

import { idCanal } from "../dominio/ids";
import { neutrosParaDesfazer, reiniciarCanal, secaoCanal } from "../estado/canal";
import { valorDe } from "../estado/mesa";
import { desfazerNeutro, voltarAoNeutro } from "../estado/neutro";
import { limparEstado, logarComo, mesaLida, simularRest } from "../testes/util";
import { Canal } from "./Canal";

const COMP = { compressor: 1, comp_threshold: 0x8000 | 245, comp_ratio: 400, comp_attack: 55, comp_release: 1200, comp_ganho: 1260 };
const GATE = { gate: 1, gate_threshold: 42 };
const por = (campos: Record<string, number>) => Object.entries(campos).forEach(([k, v]) => (valorDe(idCanal(1, k)).value = v));
const ler = (campos: Record<string, number>) => Object.fromEntries(Object.keys(campos).map((k) => [k, valorDe(idCanal(1, k)).value]));
const escritas = () => enviarFalso.mock.calls.map(([m]) => m as { tipo: string; id: number; valor: number }).filter((m) => m.tipo === "definir");
const botao = (nome: string) => screen.getByRole("button", { name: nome }) as HTMLButtonElement;

beforeEach(() => {
  limparEstado();
  reiniciarCanal();
  simularRest({});
  enviarFalso.mockClear();
  conectado.valor = true;
  mesaLida();
  logarComo("operador");
  secaoCanal.value = "dinamica";
});
afterEach(() => {
  act(() => void cleanup());
  vi.unstubAllGlobals();
});

describe("Voltar ao neutro", () => {
  it("compressor: desliga primeiro, zera só o compressor e o desfazer repõe tudo, ligando por último", async () => {
    por(COMP);
    por(GATE);
    render(<Canal />);
    await userEvent.click(botao("Voltar o compressor ao neutro"));
    expect(ler(COMP)).toEqual({ compressor: 0, comp_threshold: 0, comp_ratio: 100, comp_attack: 100, comp_release: 5000, comp_ganho: 1200 });
    expect(ler(GATE)).toEqual(GATE);
    expect(escritas()[0]).toEqual({ tipo: "definir", id: idCanal(1, "compressor"), valor: 0 });
    expect(new Set(escritas().map((e) => e.id))).toEqual(new Set(Object.keys(COMP).map((k) => idCanal(1, k)))); // nada de volume, ganho, 48 V ou sidechain
    expect(botao("Voltar o compressor ao neutro").disabled).toBe(true); // já está: não apaga o desfazer

    await new Promise((r) => setTimeout(r, 60)); // passa o intervalo entre escritas do mesmo valor
    enviarFalso.mockClear();
    await userEvent.click(botao("Desfazer: repor o compressor do CH 1"));
    expect(ler(COMP)).toEqual(COMP);
    expect(escritas().at(-1)).toEqual({ tipo: "definir", id: idCanal(1, "compressor"), valor: 1 });
    expect(screen.queryByRole("button", { name: /^Desfazer: repor/ })).toBeNull(); // um nível só
  });

  it("gate: desliga e põe o limiar em −80 dB; o desfazer do gate não mexe no do compressor", async () => {
    por(COMP);
    por(GATE);
    render(<Canal />);
    await userEvent.click(botao("Voltar o gate ao neutro"));
    await userEvent.click(botao("Voltar o compressor ao neutro"));
    expect(ler(GATE)).toEqual({ gate: 0, gate_threshold: 80 });
    await userEvent.click(botao("Desfazer: repor o gate do CH 1"));
    expect(ler(GATE)).toEqual(GATE);
    expect(ler(COMP).compressor).toBe(0);
    expect(botao("Desfazer: repor o compressor do CH 1")).toBeTruthy();
  });

  it("sem ler algum valor o botão fica apagado: não daria para desfazer", () => {
    por({ compressor: 1, comp_threshold: 0 });
    render(<Canal />);
    expect(botao("Voltar o compressor ao neutro").disabled).toBe(true);
  });

  it("sem conexão não muda nada na tela e o desfazer continua guardado", () => {
    por(GATE);
    conectado.valor = false;
    voltarAoNeutro(1, "gate");
    expect(ler(GATE)).toEqual(GATE);
    expect(neutrosParaDesfazer.value).toEqual({});
    conectado.valor = true;
    voltarAoNeutro(1, "gate");
    conectado.valor = false;
    desfazerNeutro(1, "gate");
    expect(Object.keys(neutrosParaDesfazer.value)).toEqual(["gate-1"]);
  });
});
