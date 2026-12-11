import { describe, expect, it } from "vitest";
import { canais48vDoErro, motivoMesaNaoPronta, podeCarregarCena, podeSalvarCena, textoAviso48v } from "./cenas";

describe("cenas", () => {
  it("carregar e salvar seguem as permissões; admin pode tudo", () => {
    expect(podeCarregarCena({ cenas_carregar: true }, false)).toBe(true);
    expect(podeCarregarCena({ cenas_salvar: true }, false)).toBe(false);
    expect(podeSalvarCena({ cenas_salvar: true }, false)).toBe(true);
    expect(podeSalvarCena({}, false)).toBe(false);
    expect(podeCarregarCena({}, true)).toBe(true);
    expect(podeSalvarCena({}, true)).toBe(true);
  });

  it("não carrega nem salva com a mesa fora ou ainda sem leitura", () => {
    expect(motivoMesaNaoPronta("carregar", false, false)).toMatch(/desconectada/);
    expect(motivoMesaNaoPronta("salvar", true, false)).toMatch(/lida por completo/);
    expect(motivoMesaNaoPronta("salvar", true, true)).toBeNull();
  });

  it("409 com canais de 48 V pede confirmação; outros erros não", () => {
    expect(canais48vDoErro(409, { canais_48v_ligar: [3, 5] })).toEqual([3, 5]);
    expect(canais48vDoErro(409, { canais_48v_ligar: [] })).toBeNull();
    expect(canais48vDoErro(409, { detail: "mesa não lida" })).toBeNull();
    expect(canais48vDoErro(500, { canais_48v_ligar: [3] })).toBeNull();
    expect(canais48vDoErro(409, null)).toBeNull();
  });

  it("o aviso de 48 V cita os canais e o risco", () => {
    const t = textoAviso48v([3, 5]);
    expect(t).toContain("canais 3, 5");
    expect(t).toContain("condensador");
  });
});

describe("cena em arquivo", () => {
  it("lê o que o painel exporta e ignora o que não é número", async () => {
    const { cenaDeArquivo, nomeDoArquivoDeCena } = await import("./cenas");
    const c = cenaDeArquivo(JSON.stringify({ tipo: "cena-mesa-axios24s", nome: " Culto ", valores: { "12": 1000, abc: 3, "13": "x" }, nomes_canais: { "1": "Voz", "2": 5 } }));
    expect(c).toEqual({ nome: "Culto", valores: { "12": 1000 }, nomes_canais: { "1": "Voz" } });
    expect(cenaDeArquivo("{}")).toBeNull();
    expect(cenaDeArquivo("não é json")).toBeNull();
    expect(cenaDeArquivo(JSON.stringify({ nome: "x", valores: {} }))).toBeNull();
    expect(nomeDoArquivoDeCena("Culto de Domingo à noite")).toBe("cena-culto-de-domingo-a-noite.json");
  });
});
