import { describe, expect, it } from "vitest";
import { estadoDeConexao, estadoDeConsulta, rotuloConexao, type EntradaConexao } from "./conexao";

describe("rotuloConexao", () => {
  it("dá um texto em português para cada estado", () => {
    expect(rotuloConexao("conectado")).toBe("Mesa conectada");
    expect(rotuloConexao("mesa_fora")).toBe("Mesa não encontrada");
    expect(rotuloConexao("painel_fora")).toBe("Sem conexão com o painel");
    expect(rotuloConexao("reconectando")).toBe("Procurando o painel…");
    expect(rotuloConexao("demonstracao")).toBe("Modo demonstração");
  });
});

describe("estadoDeConsulta (selo antes do login)", () => {
  it("cada resultado vira um estado", () => {
    expect(estadoDeConsulta({ tipo: "inicial" })).toBe("reconectando");
    expect(estadoDeConsulta({ tipo: "erro" })).toBe("painel_fora");
    expect(estadoDeConsulta({ tipo: "ok", conectado: true, demo: false })).toBe("conectado");
    expect(estadoDeConsulta({ tipo: "ok", conectado: false, demo: false })).toBe("mesa_fora");
    expect(estadoDeConsulta({ tipo: "ok", conectado: true, demo: true })).toBe("demonstracao");
  });
});

describe("estadoDeConexao", () => {
  const base: EntradaConexao = { ws: "aberto", mesaConectada: true, modoDemo: false };
  it("painel e mesa ok", () => expect(estadoDeConexao(base)).toBe("conectado"));
  it("painel ok, mesa fora", () => expect(estadoDeConexao({ ...base, mesaConectada: false })).toBe("mesa_fora"));
  it("modo demonstração vale quando o painel responde", () => {
    expect(estadoDeConexao({ ...base, modoDemo: true })).toBe("demonstracao");
  });
  it("perdeu o painel: mesmo que a mesa estivesse conectada, avisa o painel", () => {
    expect(estadoDeConexao({ ...base, ws: "reconectando" })).toBe("painel_fora");
  });
  it("ainda abrindo a primeira conexão ou parado", () => {
    expect(estadoDeConexao({ ...base, ws: "conectando" })).toBe("reconectando");
    expect(estadoDeConexao({ ...base, ws: "parado" })).toBe("reconectando");
  });
});
