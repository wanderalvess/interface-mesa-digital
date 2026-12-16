import { describe, expect, it } from "vitest";
import type { AchadoMesa } from "../api/tipos";
import { classeDaEtiqueta, descricaoDoAchado, eDeOutroModelo, etiquetaDoAchado, mensagemNadaAchado, podeUsarComUmToque, resumoDaBusca, situacaoDoAchado } from "./descoberta";

const achado = (mud: Partial<AchadoMesa> = {}): AchadoMesa => ({ ip: "192.168.1.1", porta: 8088, confirmada: true, conectada: false, configurada: false, tempo_ms: 3, rotulo: "cabo de rede", ...mud });

describe("achados da busca", () => {
  it("a situação separa em uso, confirmada e não confirmada", () => {
    expect(situacaoDoAchado(achado({ conectada: true }))).toBe("em_uso");
    expect(situacaoDoAchado(achado())).toBe("confirmada");
    expect(situacaoDoAchado(achado({ confirmada: false }))).toBe("nao_confirmada");
  });

  it("etiquetas em português simples", () => {
    expect(etiquetaDoAchado(achado({ conectada: true }))).toBe("Mesa em uso agora");
    expect(etiquetaDoAchado(achado())).toBe("Mesa AXIOS24S confirmada");
    expect(etiquetaDoAchado(achado({ confirmada: false }))).toMatch(/não deu para confirmar/);
  });

  it("mesa de outro modelo aparece, mas não vale com um toque", () => {
    const ax32 = achado({ modelo: "AXIOS32" });
    expect(eDeOutroModelo(ax32)).toBe(true);
    expect(situacaoDoAchado(ax32)).toBe("outro_modelo");
    expect(etiquetaDoAchado(ax32)).toMatch(/^Mesa AXIOS32: este painel foi feito para a AXIOS 24S/);
    expect(classeDaEtiqueta(ax32)).toBe("msg-erro");
    expect(podeUsarComUmToque(ax32)).toBe(false);
  });

  it("o modelo 24S com outra grafia, ou sem título lido, segue valendo", () => {
    for (const modelo of ["AXIOS24S", "axios 24s", "AXIOS-24S", null, undefined]) {
      const a = achado({ modelo });
      expect(eDeOutroModelo(a)).toBe(false);
      expect(podeUsarComUmToque(a)).toBe(true);
      expect(classeDaEtiqueta(a)).toBe("msg-ok");
    }
    expect(etiquetaDoAchado(achado({ modelo: "AXIOS24S" }))).toBe("Mesa AXIOS24S confirmada");
    expect(classeDaEtiqueta(achado({ confirmada: false }))).toBe("suave");
  });

  it("descrição diz onde está e se é o endereço salvo", () => {
    expect(descricaoDoAchado(achado())).toBe("cabo de rede");
    expect(descricaoDoAchado(achado({ configurada: true }))).toBe("cabo de rede · é o endereço salvo");
    expect(descricaoDoAchado(achado({ configurada: true, conectada: true }))).toBe("cabo de rede");
  });

  it("só a mesa confirmada e fora de uso vale com um toque", () => {
    expect(podeUsarComUmToque(achado())).toBe(true);
    expect(podeUsarComUmToque(achado({ confirmada: false }))).toBe(false);
    expect(podeUsarComUmToque(achado({ conectada: true }))).toBe(false);
  });

  it("mensagens de resumo e de nada achado", () => {
    expect(resumoDaBusca([achado()], 2.34)).toBe("1 aparelho encontrado em 2,3 s.");
    expect(resumoDaBusca([achado(), achado({ ip: "10.0.0.2" })], 3)).toBe("2 aparelhos encontrados em 3 s.");
    expect(mensagemNadaAchado(["192.168.0.0/24"])).toMatch(/Procurei em: 192\.168\.0\.0\/24\./);
    expect(mensagemNadaAchado([])).toMatch(/não está em nenhuma rede local/);
    expect(mensagemNadaAchado([])).toMatch(/AXIOS24S/);
  });
});
