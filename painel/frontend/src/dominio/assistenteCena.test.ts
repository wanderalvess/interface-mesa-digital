import { describe, expect, it } from "vitest";
import ids from "../api/gerado/ids-protocolo.json";
import parametros from "../api/gerado/parametros-protocolo.json";
import { validarParametro } from "../mesaDireta/quadros";
import {
  ENVIO_DONO,
  ENVIO_FORA,
  ENVIO_OUTROS,
  FADER_DO_DCA,
  ITENS,
  MODELOS,
  comCanal,
  comLinha,
  comQuantidades,
  fontes,
  gerarCena,
  normalizarRespostas,
  respostasVazias,
  sugerirLinhas,
  totalDeFontes,
  type Contexto,
  type Quantidades,
  type Respostas,
} from "./assistenteCena";
import { canaisDoGrupo } from "./grupos";
import { ID_LINK_MAIN, ID_MASTER, idAux, idCanal, idDca, idEnvioAux, idHiz, idMuteGroup, idOrigem } from "./ids";

const TABELA = parametros as unknown as Record<string, [string, number, number, number, number]>;
const TODOS = Array.from({ length: 24 }, (_, i) => i + 1);

/** Mesa toda em zero (grupos vazios e lidos), com o que o teste mudar por cima. */
const mesa = (valores: Record<number, number> = {}, protegidos: number[] = []): Contexto => ({ ler: (id) => valores[id] ?? 0, protegidos });
const montar = (q: Quantidades, extra: Partial<Respostas> = {}, protegidos: number[] = []): Respostas => ({ ...comQuantidades(respostasVazias(), q, protegidos), ...extra });
const modelo = (id: string): Quantidades => MODELOS.find((m) => m.id === id)!.quantidades;

const cheio: Quantidades = { voz_m: 4, voz_f: 4, pregador: 1, violao: 1, guitarra: 2, baixo: 1, teclado: 1, bateria: 8, computador: 2 };
const CASOS: Array<[string, Respostas]> = [
  ...MODELOS.map((m): [string, Respostas] => [m.rotulo, montar(m.quantidades)]),
  ["24 canais", montar(cheio)],
  ...ITENS.map((i): [string, Respostas] => [`só ${i.rotulo}, no máximo`, montar({ [i.id]: i.max })]),
  ["todos os retornos em uso", montar(modelo("banda"), { retornos: ["todos", "vozes", "banda", "bateria", "pregacao", "midia", "fonte:pregador-1", "fonte:baixo-1"] })],
];

describe.each(CASOS)("cena gerada: %s", (_nome, r) => {
  const cena = gerarCena(r, mesa());
  const nomes = Object.keys(cena.valores).map((id) => TABELA[id]?.[0]);

  it("deixa os 24 canais mudos (0 = mutado) e os faders no mínimo", () => {
    for (const c of TODOS) expect(cena.valores[String(idCanal(c, "mute"))]).toBe(0);
    for (const f of cena.fontes) expect(cena.valores[String(idCanal(f.canal, "fader"))]).toBe(0);
  });

  it("não repete canal e fica entre 1 e 24", () => {
    const canais = cena.fontes.map((f) => f.canal);
    expect(new Set(canais).size).toBe(canais.length);
    expect(canais.every((c) => c >= 1 && c <= 24)).toBe(true);
    expect(canais.length).toBe(totalDeFontes(r.quantidades));
  });

  it("não traz 48 V, ganho de entrada, Hi-Z, origem, roteamento, Master nem ativação de grupo", () => {
    for (const proibido of ["48v", "ganho", "hiz", "origem", "roteamento", "gerador", "mute_group_ativar", "main_l", "main_r", "solo", "modo_saida", "geq_ganho"]) expect(nomes).not.toContain(proibido);
    const fora = [...Object.values(ID_MASTER as Record<string, number>), ...ids.canal["48v"], ...ids.canal.ganho, ...ids.aux.master_fader, ...ids.aux.mute, ...ids.digi.fader, ...ids.digi.mute, ...ids.fx.fader, ...ids.fx.mute];
    for (const id of fora) expect(cena.valores).not.toHaveProperty(String(id));
  });

  it("só tem IDs que aceitam escrita, com valor na faixa e aceitos pela regra da mesa", () => {
    for (const [id, v] of Object.entries(cena.valores)) {
      const l = TABELA[id];
      expect(l, `ID ${id}`).toBeDefined();
      expect(l![3], `ID ${id} só leitura`).toBe(0);
      expect(Number.isInteger(v) && v >= l![1] && v <= l![2], `ID ${id} = ${v}`).toBe(true);
      expect(() => validarParametro(Number(id), v)).not.toThrow();
    }
  });
});

describe("sugestão de canais", () => {
  it("deixa o 1 e o 2 para o computador e começa os outros no 3", () => {
    const fs = fontes(montar(modelo("banda")));
    expect(fs.filter((f) => f.chave.startsWith("computador")).map((f) => f.canal)).toEqual([1, 2]);
    expect(fs[0]?.canal).toBe(3);
  });

  it("sem computador, o 1 e o 2 só entram quando o resto encheu", () => {
    expect(fontes(montar({ voz_m: 4 })).map((f) => f.canal)).toEqual([3, 4, 5, 6]);
    expect(fontes(montar({ voz_m: 8, voz_f: 8, sopro: 6, coral: 1 })).at(-1)?.canal).toBe(1);
  });

  it("desvia dos canais com cadeado enquanto houver outro livre", () => {
    expect(fontes(montar({ voz_m: 2 }, {}, [3, 5])).map((f) => f.canal)).toEqual([4, 6]);
    const todos = fontes(montar(cheio, {}, [3, 5]));
    expect(new Set(todos.map((f) => f.canal)).size).toBe(24);
  });

  it("escolher um canal ocupado troca os dois de lugar", () => {
    const r = comCanal(montar({ voz_m: 2 }), "voz_m-1", 4);
    expect(fontes(r).map((f) => f.canal)).toEqual([4, 3]);
    expect(comCanal(r, "voz_m-1", 25)).toBe(r);
  });

  it("mudar as quantidades mantém o que a pessoa já escolheu", () => {
    let r = comCanal(montar({ voz_m: 2 }), "voz_m-1", 10);
    r = comLinha(r, "voz_m-2", { nome: "João", precisa48: true });
    r = comQuantidades(r, { voz_m: 3, violao: 1 });
    expect(fontes(r).map((f) => [f.nome, f.canal])).toEqual([["Voz masc. 1", 10], ["João", 4], ["Voz masc. 3", 3], ["Violão", 5]]);
    expect(fontes(r)[1]?.precisa48).toBe(true);
  });

  it("nunca passa de 24 fontes", () => {
    const demais = Object.fromEntries(ITENS.map((i) => [i.id, i.max])) as Quantidades;
    expect(sugerirLinhas(demais)).toHaveLength(24);
  });
});

describe("proteções", () => {
  it("canal repetido ou inválido não vira cena", () => {
    const r = montar({ voz_m: 2 });
    expect(() => gerarCena({ ...r, linhas: r.linhas.map((l) => ({ ...l, canal: 7 })) }, mesa())).toThrow(/mesmo canal/);
    expect(() => gerarCena({ ...r, linhas: r.linhas.map((l, i) => ({ ...l, canal: 25 + i })) }, mesa())).toThrow(/sem canal/);
    expect(() => gerarCena(respostasVazias(), mesa())).toThrow();
  });

  it("canal fora do palco só fica mudo: nada mais dele entra", () => {
    const cena = gerarCena(montar({ pregador: 1 }), mesa());
    const doCanal = (c: number) => Object.values(ids.canal as unknown as Record<string, number[]>).map((l) => l[c - 1]).filter((id) => String(id) in cena.valores);
    expect(cena.soMudos).toHaveLength(23);
    for (const c of cena.soMudos) expect(doCanal(c)).toEqual([idCanal(c, "mute")]);
  });

  it("avisa quem precisa de 48 V e estranha o 48 V ligado sem precisar", () => {
    const cena = gerarCena(montar({ coral: 1, pregador: 1 }), mesa({ [idCanal(4, "48v")]: 1 }));
    expect(cena.precisam48).toMatchObject([{ fonte: { nome: "Coral", canal: 3 }, ligado: false }]);
    expect(cena.avisos.join(" ")).toMatch(/48 V está ligado agora em canal 4/);
  });

  it("avisa do som do USB e do Hi-Z nos canais 1 e 2", () => {
    const r = comCanal(montar({ voz_m: 1 }), "voz_m-1", 1);
    const texto = gerarCena(r, mesa({ [idOrigem(1)!]: 0, [idHiz(1)!]: 1 })).avisos.join(" ");
    expect(texto).toMatch(/tocando o som do USB/);
    expect(texto).toMatch(/Hi-Z está ligado/);
    expect(gerarCena(r, mesa({ [idOrigem(1)!]: 1, [idAux(1, "mute")]: 1 })).avisos).toEqual([]);
  });
});

describe("retornos", () => {
  it("o dono entra mais alto, os outros mais baixo e a bateria fora; AUX sem dono não entra", () => {
    const r = montar({ voz_m: 1, violao: 1, bateria: 1 }, { retornos: ["vozes", "", "fonte:violao-1"] });
    const cena = gerarCena(r, mesa());
    const nivel = (chave: string, aux: number) => cena.valores[String(idEnvioAux(cena.fontes.find((f) => f.chave === chave)!.canal, aux))];
    expect([nivel("voz_m-1", 1), nivel("violao-1", 1), nivel("bateria-geral", 1)]).toEqual([ENVIO_DONO, ENVIO_OUTROS, ENVIO_FORA]);
    expect([nivel("voz_m-1", 3), nivel("violao-1", 3)]).toEqual([ENVIO_OUTROS, ENVIO_DONO]);
    expect(nivel("voz_m-1", 2)).toBeUndefined();
  });

  it("nenhum envio passa de −15 dB", () => {
    const cena = gerarCena(montar(cheio, { retornos: ["todos", "vozes", "banda", "bateria", "midia"] }), mesa());
    for (const f of cena.fontes) for (let k = 1; k <= 8; k++) expect(cena.valores[String(idEnvioAux(f.canal, k))] ?? 0).toBeLessThanOrEqual(1050);
  });

  it("AUX em subgrupo fica de fora, e par ligado com donos diferentes gera aviso", () => {
    const cena = gerarCena(montar({ voz_m: 1, violao: 1 }), mesa({ [idAux(1, "modo_saida")]: 0x2000, [ID_LINK_MAIN]: 1, [idAux(2, "mute")]: 1 }));
    expect(cena.retornos.map((x) => x.aux)).toEqual([2]);
    expect(cena.valores).not.toHaveProperty(String(idEnvioAux(3, 1)));
    expect(cena.avisos.join(" ")).toMatch(/AUX 1 & 2 estão ligados em estéreo/);
  });
});

describe("grupos", () => {
  it("monta o DCA em 0 dB e as máscaras com os canais da família, também acima do 16", () => {
    const r = montar(cheio);
    const cena = gerarCena(r, mesa());
    for (const g of cena.grupos) {
      const esperado = cena.fontes.filter((f) => f.familia === g.familia).map((f) => f.canal).sort((a, b) => a - b);
      expect(canaisDoGrupo(cena.valores[String(idDca(g.numero, "mask_baixa"))], cena.valores[String(idDca(g.numero, "mask_alta"))])).toEqual(esperado);
      expect(canaisDoGrupo(cena.valores[String(idMuteGroup(g.numero, "mask_baixa"))], cena.valores[String(idMuteGroup(g.numero, "mask_alta"))])).toEqual(esperado);
      expect(cena.valores[String(idDca(g.numero, "fader"))]).toBe(FADER_DO_DCA);
      expect(cena.valores[String(idDca(g.numero, "liga"))]).toBe(1);
    }
    expect(cena.grupos.length).toBe(4);
  });

  it("mantém a mídia, os efeitos e os AUX que já estavam no grupo de mute", () => {
    const cena = gerarCena(montar({ voz_m: 1 }), mesa({ [idMuteGroup(1, "mask_alta")]: 0x5380 }));
    expect(cena.valores[String(idMuteGroup(1, "mask_alta"))]).toBe(0x5300);
  });

  it("não mexe no DCA que controla mídia ou um canal protegido, nem tira o protegido do grupo de mute", () => {
    const r = montar({ voz_m: 1 });
    const midia = gerarCena(r, mesa({ [idDca(1, "mask_alta")]: 0x0300 }));
    expect(midia.valores).not.toHaveProperty(String(idDca(1, "fader")));
    expect(midia.avisos.join(" ")).toMatch(/DCA 1 já controla/);
    const preso = gerarCena(r, mesa({ [idDca(1, "mask_baixa")]: 1 << 9, [idMuteGroup(1, "mask_baixa")]: (1 << 9) | (1 << 11) }, [10]));
    expect(preso.valores).not.toHaveProperty(String(idDca(1, "mask_baixa")));
    expect(canaisDoGrupo(preso.valores[String(idMuteGroup(1, "mask_baixa"))], 0)).toEqual([3, 10]);
  });

  it("com a mesa sem ler, os grupos ficam de fora", () => {
    const cena = gerarCena(montar({ voz_m: 1 }), { ler: () => undefined, protegidos: [] });
    expect(cena.grupos).toEqual([]);
  });

  it("desmarcados não entram; grupo de mute ativado gera aviso", () => {
    expect(gerarCena(montar({ voz_m: 1 }, { usarDca: false, usarMute: false }), mesa()).grupos).toEqual([]);
    expect(gerarCena(montar({ voz_m: 1 }), mesa({ [idMuteGroup(1, "ativar")]: 1 })).avisos.join(" ")).toMatch(/grupo de mute 1 está ativado/);
  });
});

describe("respostas guardadas", () => {
  it("vão e voltam iguais", () => {
    const r = comLinha(montar(modelo("banda"), { passo: 3, nome: "Domingo" }), "baixo-1", { nome: "Ana" });
    expect(normalizarRespostas(JSON.parse(JSON.stringify(r)))).toEqual(r);
  });

  it("dado estragado é recusado ou consertado", () => {
    expect(normalizarRespostas(null)).toBeNull();
    expect(normalizarRespostas({ versao: 2 })).toBeNull();
    const r = normalizarRespostas({ versao: 1, passo: 99, quantidades: { voz_m: 500, baixo: "x" }, linhas: [{ chave: "voz_m-1", canal: 5 }, { chave: "voz_m-2", canal: 5 }, { chave: "voz_m-3", canal: 90 }, null], retornos: [3], grupos: ["nada"] })!;
    expect(r.quantidades).toEqual({ voz_m: 8 });
    expect(new Set(r.linhas.map((l) => l.canal)).size).toBe(8);
    expect(r.passo).toBe(4);
    expect(() => gerarCena(r, mesa())).not.toThrow();
  });
});
