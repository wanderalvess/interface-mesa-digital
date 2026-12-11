import { describe, expect, it } from "vitest";
import { contar, juntar, lerBackup, montarBackup, nomeDoArquivoDeBackup, restaurarBackup, resumoDoBackup } from "./backupApp";

function armazem(inicial: Record<string, string> = {}) {
  const d = new Map(Object.entries(inicial));
  return { getItem: (k: string) => d.get(k) ?? null, setItem: (k: string, v: string) => void d.set(k, v), dados: d };
}

describe("backup do app", () => {
  const cheio = () =>
    armazem({
      cenas_app: JSON.stringify([{ nome: "Culto", valores: { "1": 2 } }]),
      macros_app: JSON.stringify([{ id: "macro1", nome: "Silenciar", passos: [{ tipo: "silenciar_tudo" }] }]),
      nomes_mesa_direta: JSON.stringify({ "1": "Voz", "2": "Violão" }),
      tema_painel: "oceano",
      perfis_app_direto: JSON.stringify([{ nome: "Admin", pin: "resumo-secreto" }]),
      sessao_perfil_app_direto: "x",
      auditoria_app_direto: "[]",
    });

  it("leva os dados e nunca perfis, PIN, sessão nem o registro", () => {
    const b = montarBackup(cheio(), "1.14.0", 1000);
    expect(Object.keys(b.itens).sort()).toEqual(["cenas_app", "macros_app", "nomes_mesa_direta", "tema_painel"]);
    expect(JSON.stringify(b)).not.toContain("resumo-secreto");
  });

  it("lê o próprio arquivo, recusa outros e descarta chaves que não são do backup", () => {
    const b = montarBackup(cheio(), "1.14.0", 1000);
    expect(lerBackup(JSON.stringify(b))?.itens.tema_painel).toBe("oceano");
    expect(lerBackup("{}")).toBeNull();
    expect(lerBackup("não é json")).toBeNull();
    const malicioso = { ...b, itens: { ...b.itens, perfis_app_direto: "[]", politica_pin_app_direto: "nunca" } };
    expect(Object.keys(lerBackup(JSON.stringify(malicioso))!.itens)).not.toContain("perfis_app_direto");
  });

  it("resume o que o arquivo traz", () => {
    const r = resumoDoBackup(montarBackup(cheio(), "1.14.0"));
    expect(r.map((x) => [x.grupo.id, x.quantos])).toEqual([["cenas", 1], ["macros", 1], ["nomes", 2], ["aparencia", 1]]);
    expect(contar(null)).toBe(0);
  });

  it("juntar: o que já existe fica; entra só o que falta", () => {
    expect(JSON.parse(juntar(JSON.stringify([{ nome: "Culto", v: 1 }]), JSON.stringify([{ nome: "culto", v: 9 }, { nome: "Ensaio" }])))).toEqual([{ nome: "Culto", v: 1 }, { nome: "Ensaio" }]);
    expect(JSON.parse(juntar(JSON.stringify({ "1": "Voz" }), JSON.stringify({ "1": "X", "2": "Violão" })))).toEqual({ "1": "Voz", "2": "Violão" });
    expect(JSON.parse(juntar(JSON.stringify([1, 3]), JSON.stringify([3, 5])))).toEqual([1, 3, 5]);
    expect(juntar("oceano", "claro")).toBe("oceano");
    expect(juntar(null, "claro")).toBe("claro");
  });

  it("restaura só os grupos escolhidos, juntando ou substituindo", () => {
    const b = montarBackup(cheio(), "1.14.0");
    const destino = armazem({ nomes_mesa_direta: JSON.stringify({ "1": "Pastor" }), perfis_app_direto: "meus-perfis" });
    expect(restaurarBackup(b, ["nomes"], "juntar", destino)).toBe(1);
    expect(JSON.parse(destino.dados.get("nomes_mesa_direta")!)).toEqual({ "1": "Pastor", "2": "Violão" });
    expect(destino.dados.has("cenas_app")).toBe(false);
    restaurarBackup(b, ["nomes", "cenas"], "substituir", destino);
    expect(JSON.parse(destino.dados.get("nomes_mesa_direta")!)).toEqual({ "1": "Voz", "2": "Violão" });
    expect(destino.dados.get("perfis_app_direto")).toBe("meus-perfis");
  });

  it("nome do arquivo leva o dia", () => {
    expect(nomeDoArquivoDeBackup(new Date(2026, 11, 11).getTime())).toBe("backup-mesa-app-2026-12-11.json");
  });
});
