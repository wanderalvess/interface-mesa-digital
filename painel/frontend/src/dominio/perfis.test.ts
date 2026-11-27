import { describe, expect, it } from "vitest";
import {
  descreverPermissoes,
  erroDoIdentificador,
  erroDoPin,
  listaParaMarcados,
  montarPermissoes,
  normalizarLista,
  permissoesPadraoDoPapel,
  podeExcluirUsuario,
  resumoPermissoes,
  rotuloPapel,
} from "./perfis";

describe("perfis", () => {
  it("rótulos dos papéis", () => {
    expect(rotuloPapel("basico")).toBe("Voluntário");
    expect(rotuloPapel("musico")).toBe("Músico");
    expect(rotuloPapel(undefined)).toBe("—");
    expect(rotuloPapel("xyz")).toBe("xyz");
  });

  it("resumo: admin, só leitura, sem colchetes", () => {
    expect(resumoPermissoes("admin", { admin: true })).toBe("Acesso irrestrito a todos os recursos");
    expect(resumoPermissoes("leitura", { canais: [], retornos: [] })).toBe("Apenas visualização");
    const r = resumoPermissoes("musico", { canais: [], retornos: [1], master: false });
    expect(r).toBe("Pode mexer: AUX 1");
    expect(r).not.toMatch(/[[\]]/);
    expect(resumoPermissoes("operador", { master: true, canais: "*", retornos: "*", equalizador: true })).toContain("Canais 1-24");
  });

  it("descreve permissões do voluntário: só canais", () => {
    const linhas = descreverPermissoes(permissoesPadraoDoPapel("basico"));
    const pode = linhas.filter(([, p]) => p).map(([t]) => t);
    expect(pode).toEqual(["Volume e mute dos canais"]);
  });

  it("normalizarLista: todos viram *, o resto fica ordenado e sem repetição", () => {
    expect(normalizarLista(Array.from({ length: 8 }, (_, i) => i + 1), 8)).toBe("*");
    expect(normalizarLista([3, 1, 3], 8)).toEqual([1, 3]);
    expect(normalizarLista([], 8)).toEqual([]);
    expect(normalizarLista([0, 99], 8)).toEqual([]);
  });

  it("listaParaMarcados", () => {
    expect(listaParaMarcados("*", 3)).toEqual([1, 2, 3]);
    expect(listaParaMarcados([2], 3)).toEqual([2]);
    expect(listaParaMarcados(undefined, 3)).toEqual([]);
  });

  it("PIN opcional de 4 a 6 números", () => {
    expect(erroDoPin("")).toBeNull();
    expect(erroDoPin("1234")).toBeNull();
    expect(erroDoPin("123")).not.toBeNull();
    expect(erroDoPin("1234567")).not.toBeNull();
    expect(erroDoPin("12a4")).not.toBeNull();
  });

  it("identificador com 3 caracteres no mínimo", () => {
    expect(erroDoIdentificador("ab")).not.toBeNull();
    expect(erroDoIdentificador("abc")).toBeNull();
  });

  it("não exclui o único administrador", () => {
    const a = { papel: "admin" };
    expect(podeExcluirUsuario([a, { papel: "operador" }], a)).toBe(false);
    expect(podeExcluirUsuario([a, { papel: "admin" }], a)).toBe(true);
    expect(podeExcluirUsuario([a, { papel: "operador" }], { papel: "operador" })).toBe(true);
  });

  it("admin só quando o papel é admin", () => {
    expect(montarPermissoes({ admin: true, master: true }, "operador").admin).toBe(false);
    expect(montarPermissoes({}, "admin").admin).toBe(true);
  });

  it("o padrão do músico é só o AUX 1; o do voluntário não tem retorno", () => {
    expect(permissoesPadraoDoPapel("musico").retornos).toEqual([1]);
    expect(permissoesPadraoDoPapel("basico").retornos).toEqual([]);
  });
});
