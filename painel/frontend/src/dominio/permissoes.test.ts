import { describe, expect, it } from "vitest";
import perfisPadrao from "../api/gerado/perfis-padrao.json";
import {
  ehAdmin,
  perfilPodeVer,
  perfilSomenteLeitura,
  podeNoCanal,
  podeNoRetorno,
  perfilSimples,
  telaInicialDoPerfil,
  type Permissoes,
  TELAS_ESCONDIDAS,
} from "./permissoes";

// Os perfis vêm do servidor (servidor/auth.py) por `npm run gerar`. Casos espelham
// TestVisibilidadePerfil de painel/testes/test_front_db_e_visibilidade.py.
const P = perfisPadrao as unknown as Record<string, Permissoes>;
const TELAS = ["mixer", "retornos", "eq_saida", "grupos", "cenas", "media", "ajuda"];

const mapa = (perfil: string) => {
  const p = P[perfil]!;
  return Object.fromEntries(TELAS.map((t) => [t, perfilPodeVer(t, p, p.admin === true)]));
};

describe("visibilidade por perfil", () => {
  it("admin e operador veem tudo", () => {
    expect(Object.values(mapa("admin")).every(Boolean)).toBe(true);
    expect(Object.values(mapa("operador")).every(Boolean)).toBe(true);
  });

  it("voluntário (basico) só vê o mixer", () => {
    const m = mapa("basico");
    expect(m.mixer).toBe(true);
    for (const t of ["retornos", "eq_saida", "grupos", "cenas", "media"]) expect(m[t]).toBe(false);
    expect(perfilPodeVer("digifx", P.basico!, false)).toBe(false);
  });

  it("músico só vê o próprio retorno (tela Meu retorno, não a Retornos do operador)", () => {
    const m = mapa("musico");
    expect(m.retornos).toBe(false);
    expect(perfilPodeVer("meu_retorno", P.musico!, false)).toBe(true);
    expect(perfilPodeVer("meu_retorno", P.operador!, false)).toBe(false);
    expect(perfilPodeVer("meu_retorno", {}, true)).toBe(false);
    for (const t of ["mixer", "eq_saida", "grupos", "cenas", "media"]) expect(m[t]).toBe(false);
  });

  it("leitura vê o mixer só para olhar", () => {
    const m = mapa("leitura");
    expect(m.mixer).toBe(true);
    for (const t of ["retornos", "eq_saida", "grupos", "cenas", "media"]) expect(m[t]).toBe(false);
    expect(perfilSomenteLeitura(P.leitura!, false)).toBe(true);
    expect(perfilPodeVer("canal", P.leitura!, false)).toBe(false);
  });

  it("somente-leitura só vale para quem não pode nada", () => {
    for (const papel of ["admin", "operador", "basico", "musico"]) {
      expect(perfilSomenteLeitura(P[papel]!, P[papel]!.admin === true)).toBe(false);
    }
    expect(perfilSomenteLeitura({ ...P.leitura!, cenas_carregar: true }, false)).toBe(false);
  });

  it("bordas", () => {
    expect(perfilPodeVer("eq_saida", {}, true)).toBe(true); // flag admin ignora permissões
    expect(["retornos", "cenas", "ajuda"].map((t) => perfilPodeVer(t, {}, false))).toEqual([false, false, true]);
    expect(perfilPodeVer("retornos", { retornos: [] }, false)).toBe(false);
    expect(perfilPodeVer("retornos", { retornos: "*" }, false)).toBe(true);
    expect(perfilPodeVer("retornos", { retornos: [3, 4] }, false)).toBe(true);
    expect(perfilPodeVer("retornos", { retornos: [3] }, false)).toBe(false); // um retorno só: usa a tela Meu retorno
    expect(perfilPodeVer("eq_saida", { master: true, equalizador: false }, false)).toBe(false);
    expect(perfilPodeVer("eq_saida", { master: false, equalizador: true }, false)).toBe(false);
    expect(perfilPodeVer("eq_saida", { master: true, equalizador: true }, false)).toBe(true);
  });

  it("tela escondida não abre para ninguém", () => {
    expect(TELAS_ESCONDIDAS).toEqual(["simples"]);
    for (const [perms, adm] of [[P.basico!, false], [P.operador!, false], [P.admin!, true]] as const) expect(perfilPodeVer("simples", perms, adm)).toBe(false);
  });

  it("medição é só do administrador", () => {
    expect(perfilPodeVer("medicao", P.operador!, false)).toBe(false);
    expect(perfilPodeVer("medicao", P.admin!, true)).toBe(true);
  });
});

describe("tela inicial", () => {
  it("cada perfil abre onde pode", () => {
    expect(telaInicialDoPerfil(P.admin!, true)).toBe("mixer");
    expect(telaInicialDoPerfil(P.basico!, false)).toBe("mixer"); // "Volume e mute" está escondida
    expect(telaInicialDoPerfil(P.leitura!, false)).toBe("mixer");
    expect(telaInicialDoPerfil(P.musico!, false)).toBe("meu_retorno");
    expect(telaInicialDoPerfil({}, false)).toBe("mixer"); // vazio = "somente leitura"
  });
});

describe("ehAdmin / canais / retornos", () => {
  it("admin por papel ou por flag", () => {
    expect(ehAdmin("admin", {})).toBe(true);
    expect(ehAdmin("operador", { admin: true })).toBe(true);
    expect(ehAdmin("operador", {})).toBe(false);
  });
  it("canal e retorno liberados", () => {
    expect(podeNoCanal({ canais: "*" }, 24)).toBe(true);
    expect(podeNoCanal({ canais: [1, 2] }, 3)).toBe(false);
    expect(podeNoRetorno({ retornos: [2] }, 2)).toBe(true);
    expect(podeNoRetorno({}, 1)).toBe(false);
  });
});

describe("perfilSimples", () => {
  it("só o voluntário é simples", () => {
    expect(perfilSimples(P.basico!, false)).toBe(true);
    for (const papel of ["operador", "musico", "leitura"]) expect(perfilSimples(P[papel]!, false)).toBe(false);
    expect(perfilSimples(P.basico!, true)).toBe(false);
  });
});
