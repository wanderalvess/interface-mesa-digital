import { beforeEach, describe, expect, it } from "vitest";
import { ID_MASTER, idCanal, idMuteGroup } from "../dominio/ids";
import { auditarMensagem, descreverAlteracao, LIMITE_REGISTROS, registrar, registros, reiniciarAuditoria, limparRegistros } from "./auditoria";

beforeEach(() => reiniciarAuditoria());

describe("descrição das alterações em português", () => {
  it("volume, mute, solo e 48 V do canal", () => {
    expect(descreverAlteracao(idCanal(3, "fader"), 1200)?.texto).toBe("CH 3 volume 0,0 dB");
    expect(descreverAlteracao(idCanal(3, "fader"), 0)?.texto).toMatch(/^CH 3 volume/);
    expect(descreverAlteracao(idCanal(5, "mute"), 0)?.texto).toBe("CH 5 mutado"); // mute invertido: 0 = mutado
    expect(descreverAlteracao(idCanal(5, "mute"), 1)?.texto).toBe("CH 5 aberto");
    expect(descreverAlteracao(idCanal(7, "48v"), 1)?.texto).toBe("CH 7 48 V ligado");
    expect(descreverAlteracao(idCanal(7, "48v"), 0)?.texto).toBe("CH 7 48 V desligado");
  });

  it("parâmetro desconhecido não vira texto", () => {
    expect(descreverAlteracao(0xfffe, 1)).toBeNull();
  });
});

describe("registro", () => {
  it("guarda quem, quando e o quê, e sobrevive a recarregar (fica no aparelho)", () => {
    registrar("Silenciar tudo", "Maria", undefined, 1000);
    expect(registros.value).toEqual([{ t: 1000, quem: "Maria", acao: "Silenciar tudo" }]);
    expect(JSON.parse(localStorage.getItem("auditoria_app_direto")!)).toHaveLength(1);
  });

  it("arrastar um fader (várias mexidas seguidas) vira uma linha só, com o valor final", () => {
    for (let i = 0; i < 20; i++) auditarMensagem({ tipo: "definir", id: idCanal(2, "fader"), valor: 1000 + i * 10 }, "Maria", false);
    expect(registros.value).toHaveLength(1);
    expect(registros.value[0]!.acao).toMatch(/^CH 2 volume/);
  });

  it("mexidas em parâmetros diferentes, de pessoas diferentes ou depois de uma pausa viram linhas separadas", () => {
    registrar("CH 1 volume", "Maria", "a", 1000);
    registrar("CH 2 volume", "Maria", "b", 1500);
    registrar("CH 2 volume", "João", "b", 1600);
    registrar("CH 2 volume", "João", "b", 9000);
    expect(registros.value).toHaveLength(4);
  });

  it("com nomes dados, anota o número e o nome (canal, AUX, DCA, grupo de mute e Master)", () => {
    const nomes = { "3": "Tom 1", "4": "Canal 4", aux2: "Baixista", dca1: "Bateria", mute2: "Banda", master: "Nave" };
    expect(descreverAlteracao(idCanal(3, "mute"), 0, nomes)?.texto).toBe("CH 3 (Tom 1) mutado");
    expect(descreverAlteracao(idCanal(4, "mute"), 0, nomes)?.texto).toBe("CH 4 mutado"); // "Canal 4" é o nome de fábrica
    expect(descreverAlteracao(idCanal(3, "aux2"), 900, nomes)?.texto).toBe("CH 3 (Tom 1) envio para AUX 2 (Baixista)");
    expect(descreverAlteracao(ID_MASTER.fader_l, 1200, nomes)?.texto).toBe("Master L (Nave) volume 0,0 dB");
    expect(descreverAlteracao(ID_MASTER.mute_r, 0, { ...nomes, master_r: "Transmissão" })?.texto).toBe("Master R (Transmissão) mutado");
    expect(descreverAlteracao(ID_MASTER.mute_r, 0)?.texto).toBe("Master R mutado");
    auditarMensagem({ tipo: "dca_alternar_canal", dca: 1, canal: 3 }, "Maria", false, nomes);
    auditarMensagem({ tipo: "mute_group_limpar", grupo: 2 }, "Maria", false, nomes);
    expect(registros.value.map((r) => r.acao)).toEqual(["DCA 1 (Bateria): CH 3 (Tom 1) adicionado/retirado", "Grupo de mute 2 (Banda) esvaziado"]);
  });

  it("guarda só os últimos 500 registros", () => {
    for (let i = 0; i < LIMITE_REGISTROS + 25; i++) registrar(`ação ${i}`, "Maria", undefined, i);
    expect(registros.value).toHaveLength(LIMITE_REGISTROS);
    expect(registros.value[0]!.acao).toBe("ação 25");
    expect(registros.value.at(-1)!.acao).toBe(`ação ${LIMITE_REGISTROS + 24}`);
  });

  it("anota os comandos que mudam algo e marca a demonstração; ignora o que não muda nada", () => {
    auditarMensagem({ tipo: "silenciar_tudo" }, "Maria", true);
    auditarMensagem({ tipo: "comando_media", comando: "play_pause" }, "Maria", false);
    auditarMensagem({ tipo: "renomear_canal", canal: 4, nome: "Violão" }, "Maria", false);
    auditarMensagem({ tipo: "mute_group_alternar_canal", grupo: 2, canal: 5 }, "Maria", false);
    auditarMensagem({ tipo: "tela_ativa", tela: "mixer" }, "Maria", false);
    auditarMensagem({ tipo: "mixer_ativo", ativo: true }, "Maria", false);
    expect(registros.value.map((r) => r.acao)).toEqual([
      "Silenciar tudo (demonstração)",
      "Mídia: play_pause",
      'CH 4 renomeado para "Violão"',
      "Grupo de mute 2: CH 5 adicionado/retirado",
    ]);
    void idMuteGroup;
  });

  it("limpar apaga tudo, inclusive do aparelho", () => {
    registrar("x", "Maria");
    limparRegistros();
    expect(registros.value).toEqual([]);
    expect(JSON.parse(localStorage.getItem("auditoria_app_direto")!)).toEqual([]);
  });
});
