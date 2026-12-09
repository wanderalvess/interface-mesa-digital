import { describe, expect, it } from "vitest";
import { ATALHOS_DE_AJUDA, DESCRICAO_DAS_TELAS, avisosDoInicio, cartoesDoInicio, saudacao, separarCartoes, type SituacaoDoInicio } from "./inicio";
import type { Tela } from "./permissoes";

const base: SituacaoDoInicio = { conexao: "conectado", pendentes: 0, podeAprovar: true, mesaLida: true };

describe("cartões do Início", () => {
  it("tiram o próprio Início e trazem uma frase por tela", () => {
    const telas: Array<{ id: Tela; rotulo: string }> = [
      { id: "inicio", rotulo: "Início" },
      { id: "mixer", rotulo: "Mixer" },
      { id: "sistema", rotulo: "Sistema" },
    ];
    expect(cartoesDoInicio(telas)).toEqual([
      { id: "mixer", rotulo: "Mixer", descricao: "Volume, mute e solo dos canais" },
      { id: "sistema", rotulo: "Sistema", descricao: "Conexão com a mesa, usuários e ajuda" },
    ]);
  });

  it("toda tela do menu tem descrição, sem nível em porcentagem", () => {
    for (const id of ["mixer", "retornos", "meu_retorno", "digifx", "eq_saida", "grupos", "cenas", "media", "medicao", "sistema"]) {
      expect(DESCRICAO_DAS_TELAS[id]?.length ?? 0).toBeGreaterThan(5);
    }
    expect(Object.values(DESCRICAO_DAS_TELAS).join(" ")).not.toMatch(/%/);
  });
});

describe("avisos do Início", () => {
  it("tudo certo: nenhum aviso", () => {
    expect(avisosDoInicio(base)).toEqual([]);
  });

  it("conexão e pedidos de músicos NÃO viram aviso do Início: ficam no indicador do topo e num chip", () => {
    expect(avisosDoInicio({ ...base, conexao: "painel_fora" })).toEqual([]);
    expect(avisosDoInicio({ ...base, conexao: "mesa_fora" })).toEqual([]);
    expect(avisosDoInicio({ ...base, mesaLida: false })).toEqual([]);
    expect(avisosDoInicio({ ...base, pendentes: 3 })).toEqual([]);
  });

  it("modo demonstração é só informação", () => {
    expect(avisosDoInicio({ ...base, conexao: "demonstracao" })[0]).toMatchObject({ tipo: "info", texto: expect.stringContaining("demonstração") });
  });
});

describe("saudação e ajuda", () => {
  it("por hora do dia", () => {
    expect([4, 5, 11, 12, 17, 18, 23, 0].map(saudacao)).toEqual(["Boa noite", "Bom dia", "Bom dia", "Boa tarde", "Boa tarde", "Boa noite", "Boa noite", "Boa noite"]);
  });

  it("atalhos de ajuda apontam para páginas da Ajuda offline que existem", () => {
    expect(ATALHOS_DE_AJUDA.map((a) => a.href)).toEqual(["/ajuda/passos.html", "/ajuda/problemas.html", "/ajuda/guia.html"]);
  });
});

import { situacaoDoMaster } from "./inicio";
describe("situacaoDoMaster", () => {
  it("mute é invertido: 0 = mutado", () => {
    expect(situacaoDoMaster(0, 0)).toBe("mutado");
    expect(situacaoDoMaster(1, 1)).toBe("aberto");
    expect(situacaoDoMaster(0, 1)).toBe("parcial");
    expect(situacaoDoMaster(undefined, 1)).toBe("desconhecido");
  });
});

describe("atalhos grandes e pequenos do Início", () => {
  it("o uso diário vai para os grandes e o resto para 'Mais ferramentas', na ordem do menu", () => {
    const telas: Array<{ id: Tela; rotulo: string }> = [
      { id: "simples", rotulo: "Volume e mute" },
      { id: "mixer", rotulo: "Mixer" },
      { id: "cenas", rotulo: "Cenas" },
      { id: "sistema", rotulo: "Sistema" },
    ];
    const { principais, outros } = separarCartoes(cartoesDoInicio(telas));
    expect(principais.map((c) => c.id)).toEqual(["simples", "mixer"]);
    expect(outros.map((c) => c.id)).toEqual(["cenas", "sistema"]);
  });
});
