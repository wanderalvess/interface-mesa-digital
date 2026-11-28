import { describe, expect, it } from "vitest";
import { ATALHOS_DE_AJUDA, DESCRICAO_DAS_TELAS, avisosDoInicio, cartoesDoInicio, saudacao, type SituacaoDoInicio } from "./inicio";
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

  it("perdeu o painel é erro; mesa fora é aviso com atalho para conectar", () => {
    const [a] = avisosDoInicio({ ...base, conexao: "painel_fora" });
    expect(a?.tipo).toBe("erro");
    const [b] = avisosDoInicio({ ...base, conexao: "mesa_fora" });
    expect(b).toMatchObject({ tipo: "aviso", acao: { tela: "sistema" } });
  });

  it("lendo a mesa e modo demonstração são só informação", () => {
    expect(avisosDoInicio({ ...base, mesaLida: false })[0]).toMatchObject({ tipo: "info", texto: expect.stringContaining("Lendo a mesa") });
    expect(avisosDoInicio({ ...base, conexao: "demonstracao" })[0]).toMatchObject({ tipo: "info", texto: expect.stringContaining("demonstração") });
  });

  it("pedidos de músicos aparecem só para quem aprova, no singular e no plural", () => {
    expect(avisosDoInicio({ ...base, pendentes: 1 })[0]).toMatchObject({ texto: "1 músico pedindo acesso ao retorno.", acao: { tela: "retornos" } });
    expect(avisosDoInicio({ ...base, pendentes: 3 })[0]?.texto).toBe("3 músicos pedindo acesso ao retorno.");
    expect(avisosDoInicio({ ...base, pendentes: 3, podeAprovar: false })).toEqual([]);
  });

  it("o mais urgente vem primeiro", () => {
    const lista = avisosDoInicio({ ...base, conexao: "mesa_fora", pendentes: 2 });
    expect(lista.map((x) => x.tipo)).toEqual(["aviso", "aviso"]);
    expect(lista[0]?.texto).toMatch(/mesa não está respondendo/);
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
