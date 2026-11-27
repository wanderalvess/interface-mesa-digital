import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.fn<(mensagem: unknown) => boolean>(() => true);
vi.mock("./controlador", () => ({
  enviar: (mensagem: unknown) => enviarFalso(mensagem),
  conexaoAberta: () => conexao.aberta,
  AVISO_SEM_CONEXAO: "Sem conexão com o painel: o comando não foi enviado.",
}));
const conexao = { aberta: true };

import { definir, estaMutado, INTERVALO_MS, reiniciarComandos, valorDeMute } from "./comandos";
import { avisos } from "./avisos";
import { lerValor, valorDe } from "./mesa";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1_000_000);
  enviarFalso.mockClear();
  reiniciarComandos();
});
afterEach(() => {
  reiniciarComandos();
  vi.useRealTimers();
});

describe("sem conexão com o painel", () => {
  afterEach(() => {
    conexao.aberta = true;
    avisos.value = [];
  });
  it("não envia, não mostra o valor como se tivesse mudado e avisa na tela", () => {
    valorDe(7100).value = 1200;
    conexao.aberta = false;
    definir(7100, 500);
    expect(enviarFalso).not.toHaveBeenCalled();
    expect(lerValor(7100)).toBe(1200);
    expect(avisos.value.map((a) => a.texto)).toEqual(["Sem conexão com o painel: o comando não foi enviado."]);
  });
});

describe("comandos de escrita", () => {
  it("o primeiro valor sai na hora e já aparece na tela", () => {
    definir(7001, 600);
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: 7001, valor: 600 });
    expect(lerValor(7001)).toBe(600);
  });

  it("arrastar manda no máximo um comando por intervalo e termina no último valor", () => {
    definir(7002, 100);
    for (let v = 101; v <= 110; v++) definir(7002, v);
    expect(enviarFalso).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(INTERVALO_MS + 1);
    expect(enviarFalso).toHaveBeenCalledTimes(2);
    expect(enviarFalso).toHaveBeenLastCalledWith({ tipo: "definir", id: 7002, valor: 110 });
    expect(lerValor(7002)).toBe(110);
  });

  it("parâmetros diferentes não esperam um pelo outro", () => {
    definir(7003, 1);
    definir(7004, 2);
    expect(enviarFalso).toHaveBeenCalledTimes(2);
  });

  it("depois de uma pausa, o próximo valor sai na hora de novo", () => {
    definir(7005, 1);
    vi.advanceTimersByTime(INTERVALO_MS * 3);
    definir(7005, 2);
    expect(enviarFalso).toHaveBeenCalledTimes(2);
  });

  it("mute é invertido: 0 = mutado, 1 = aberto", () => {
    expect(valorDeMute(true)).toBe(0);
    expect(valorDeMute(false)).toBe(1);
    expect(estaMutado(0)).toBe(true);
    expect(estaMutado(1)).toBe(false);
    expect(estaMutado(undefined)).toBeUndefined();
  });
});
