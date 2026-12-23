import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { limparEstado, logarComo } from "../testes/util";
import { avisos } from "./avisos";
import { irPara, telaAtual, telaInicial } from "./roteador";
import { usuario } from "./sessao";
import { abrirCamada, JANELA_PARA_SAIR_MS, ligarVoltar, voltar } from "./voltar";

let desligar: () => void;
beforeEach(() => {
  limparEstado();
  logarComo("operador");
  irPara(telaInicial());
  avisos.value = [];
  desligar = ligarVoltar();
});
afterEach(() => desligar());

describe("Voltar do Android", () => {
  it("volta pelas telas por onde a pessoa passou", () => {
    irPara("canal");
    irPara("eq_canal");
    expect(voltar()).toBe(true);
    expect(telaAtual.value).toBe("canal");
    expect(voltar()).toBe(true);
    expect(telaAtual.value).toBe(telaInicial());
  });

  it("ir e voltar entre duas telas não vira um vaivém", () => {
    for (let i = 0; i < 4; i++) {
      irPara("canal");
      irPara("mixer");
    }
    irPara("canal");
    voltar();
    expect(telaAtual.value).toBe("mixer");
    expect(voltar(0)).toBe(true); // já é a inicial: só avisa
    expect(telaAtual.value).toBe("mixer");
  });

  it("fecha só a janela de cima, uma por toque, sem trocar de tela", () => {
    irPara("canal");
    const debaixo = vi.fn();
    const decima = vi.fn();
    const a = abrirCamada(debaixo);
    const b = abrirCamada(decima);
    expect(b.noTopo()).toBe(true);
    expect(a.noTopo()).toBe(false);
    expect(voltar()).toBe(true);
    expect(decima).toHaveBeenCalledTimes(1);
    expect(debaixo).not.toHaveBeenCalled();
    b.retirar();
    voltar();
    expect(debaixo).toHaveBeenCalledTimes(1);
    a.retirar();
    expect(telaAtual.value).toBe("canal");
  });

  it("na tela inicial avisa e só deixa sair no segundo toque, dentro do prazo", () => {
    expect(voltar(1000)).toBe(true);
    expect(avisos.value.map((x) => x.texto).join()).toContain("de novo para sair");
    expect(voltar(1000 + JANELA_PARA_SAIR_MS + 1)).toBe(true); // demorou: avisa outra vez
    expect(voltar(1000 + JANELA_PARA_SAIR_MS + 500)).toBe(false);
  });

  it("sem ninguém conectado deixa sair, e o caminho do perfil anterior não vale para o próximo", () => {
    irPara("canal");
    usuario.value = null;
    expect(voltar()).toBe(false);
    logarComo("operador");
    irPara("mixer");
    expect((window as unknown as { __voltarDoApp: () => boolean }).__voltarDoApp()).toBe(true);
    expect(telaAtual.value).not.toBe("eq_canal");
  });
});
