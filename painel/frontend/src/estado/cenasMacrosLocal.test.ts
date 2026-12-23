import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.fn<(mensagem: unknown) => boolean>(() => true);
const conexao = { aberta: true };
vi.mock("./controlador", () => ({
  enviar: (mensagem: unknown) => enviarFalso(mensagem),
  conexaoAberta: () => conexao.aberta,
  AVISO_SEM_CONEXAO: "Sem conexão.",
}));

import { ID_MASTER, idCanal, idEnvioAux, idMuteGroup } from "../dominio/ids";
import { ErroApi } from "../api/rest";
import { CHAVE_CENAS, cenasLocal, esquecerCenaDaDemo, metaDaCena, planejarCena } from "./cenasLocal";
import { reiniciarComandos } from "./comandos";
import { macrosLocal, passoValido } from "./macrosLocal";
import { demoDireto } from "./modoDireto";
import { cenaAtiva, cenas, estadoLido, lerValor, valorDe } from "./mesa";
import { usuario } from "./sessao";

const F = (c: number) => idCanal(c, "fader");
const M = (c: number) => idCanal(c, "mute");
const V48 = (c: number) => idCanal(c, "48v");
const escritas = () => enviarFalso.mock.calls.map((c) => c[0] as { tipo: string; id: number; valor: number }).filter((m) => m.tipo === "definir");
const comoAdmin = () => (usuario.value = { id: "a", nome: "Admin", papel: "admin", permissoes: { admin: true } } as never);
const comoVoluntario = () => (usuario.value = { id: "v", nome: "Vol", papel: "basico", permissoes: { canais: [1, 2], retornos: [] } } as never);

function mesa(valores: Record<number, number>): void {
  for (const [id, v] of Object.entries(valores)) valorDe(Number(id)).value = v;
}

beforeEach(() => {
  localStorage.clear();
  demoDireto.value = false;
  esquecerCenaDaDemo();
  conexao.aberta = true;
  enviarFalso.mockClear();
  reiniciarComandos();
  estadoLido.value = true;
  macrosLocal.esquecerDesfazer();
  comoAdmin();
  mesa({ [F(1)]: 900, [M(1)]: 1, [F(2)]: 800, [M(2)]: 0, [F(3)]: 700, [M(3)]: 1, [V48(1)]: 0 });
});
afterEach(() => {
  reiniciarComandos();
  usuario.value = null as never;
});

describe("cenas no app direto", () => {
  it("salva a posição da mesa sem 48 V e marca como a cena em uso", async () => {
    await cenasLocal.salvarCena("  Culto  ");
    const r = await cenasLocal.cenas();
    expect(r.cena_ativa).toBe("Culto");
    expect(r.cenas.map((c) => c.nome)).toEqual(["Culto"]);
    expect(cenas.value[0]?.ativo).toBe(true);
    const guardada = cenasLocal.tudo()[0]!;
    expect(guardada.valores[String(F(1))]).toBe(900);
    expect(guardada.valores[String(V48(1))]).toBeUndefined();
    expect(guardada.meta).toContain("2 canais abertos"); // 1 e 3 (o 2 está mutado)
  });

  it("a cena em uso na demonstração não vale para a mesa real, e a origem fica escrita", async () => {
    await cenasLocal.salvarCena("Culto");
    demoDireto.value = true;
    expect((await cenasLocal.cenas()).cena_ativa).toBe("");
    await cenasLocal.salvarCena("Ensaio em casa");
    expect((await cenasLocal.cenas()).cena_ativa).toBe("Ensaio em casa");
    expect(cenasLocal.tudo().map((c) => c.meta.includes("feita na demonstração"))).toEqual([false, true]);
    esquecerCenaDaDemo(); // entrar de novo na demonstração recomeça do zero
    expect((await cenasLocal.cenas()).cena_ativa).toBe("");
    demoDireto.value = false;
    expect((await cenasLocal.cenas()).cena_ativa).toBe("Culto");
    demoDireto.value = true;
    await cenasLocal.excluirCena("Culto");
    demoDireto.value = false;
    expect((await cenasLocal.cenas()).cena_ativa).toBe(""); // excluída na demonstração: não fica marcada na mesa real
  });

  it("não salva nem carrega sem a mesa lida ou conectada", async () => {
    estadoLido.value = false;
    await expect(cenasLocal.salvarCena("x")).rejects.toMatchObject({ status: 409 });
    estadoLido.value = true;
    conexao.aberta = false;
    await expect(cenasLocal.salvarCena("x")).rejects.toMatchObject({ status: 503 });
    await expect(cenasLocal.salvarCena(" ")).rejects.toBeInstanceOf(ErroApi);
  });

  it("carrega: o que não é fader vai primeiro e os faders chegam ao valor da cena; só escreve o que muda", async () => {
    await cenasLocal.salvarCena("Culto");
    mesa({ [F(1)]: 500, [M(1)]: 0, [F(2)]: 800 });
    enviarFalso.mockClear();
    await cenasLocal.carregarCena("Culto", false, 0);
    const feitas = escritas();
    expect(feitas[0]).toMatchObject({ id: M(1), valor: 1 });
    expect(lerValor(F(1))).toBe(900);
    expect(feitas.some((e) => e.id === F(2))).toBe(false); // já estava igual
    expect(cenaAtiva.value).toBe("Culto");
  });

  it("canal protegido fica como está e é avisado", async () => {
    await cenasLocal.salvarCena("Culto");
    await cenasLocal.definirProtecaoCenas([3, 3, 99, 1]);
    expect((await cenasLocal.protecaoCenas()).canais).toEqual([1, 3]);
    mesa({ [F(1)]: 100, [F(2)]: 100, [F(3)]: 100 });
    const r = await cenasLocal.carregarCena("Culto", false, 0);
    expect(r.canais_preservados).toEqual([1, 3]);
    expect([lerValor(F(1)), lerValor(F(2)), lerValor(F(3))]).toEqual([100, 800, 100]);
  });

  it("nunca escreve 48 V, mesmo vindo num arquivo do painel do PC, e ignora valor fora da faixa", () => {
    const plano = planejarCena({ [String(V48(1))]: 1, [String(F(1))]: 99999, [String(F(2))]: 1000 }, [], new Map([[F(2), 800]]));
    expect(plano.outros).toEqual([]);
    expect(plano.faders).toEqual([[F(2), 800, 1000]]);
  });

  it("renomeia, exclui, exporta e importa sem trocar a cena em uso nem mexer na mesa", async () => {
    await cenasLocal.salvarCena("Culto");
    await cenasLocal.renomearCena("Culto", "Domingo");
    expect(cenaAtiva.value).toBe("Domingo");
    const arq = await cenasLocal.exportarCena("domingo");
    expect(arq.tipo).toBe("cena-mesa-axios24s");
    enviarFalso.mockClear();
    await expect(cenasLocal.importarCena({ ...arq, substituir: false })).rejects.toMatchObject({ status: 409 });
    const r = await cenasLocal.importarCena({ nome: "Ensaio", valores: { ...arq.valores, "999999": 1 }, nomes_canais: {}, substituir: false });
    expect(r.descartados).toBe(1);
    expect(cenaAtiva.value).toBe("Domingo");
    expect(escritas()).toEqual([]);
    await cenasLocal.excluirCena("Domingo");
    expect(cenaAtiva.value).toBe("");
    expect(cenas.value.map((c) => c.nome)).toEqual(["Ensaio"]);
    await expect(cenasLocal.carregarCena("Domingo")).rejects.toMatchObject({ status: 404 });
  });

  it("dado estragado no aparelho não derruba o app", async () => {
    localStorage.setItem(CHAVE_CENAS, "{isto não é json");
    expect((await cenasLocal.cenas()).cenas).toEqual([]);
    expect(metaDaCena({}, new Date(2026, 11, 11, 9, 5))).toBe("Salva sexta, 9h05 · 0 canais abertos");
  });
});

describe("macros no app direto", () => {
  const nova = (passos: unknown[], nome = "Teste") => ({ nome, descricao: "", passos: passos as never });

  it("confere os passos", () => {
    expect(passoValido({ tipo: "mute", canal: 1, ligado: true })).toBe(true);
    expect(passoValido({ tipo: "mute", canal: 25, ligado: true })).toBe(false);
    expect(passoValido({ tipo: "fader", canal: 1, valor: 9999 })).toBe(false);
    expect(passoValido({ tipo: "envio", canal: 1, aux: 9, valor: 800 })).toBe(false);
    expect(passoValido({ tipo: "48v", canal: 1, ligado: true })).toBe(false);
    expect(passoValido({ tipo: "cena", cena: " " })).toBe(false);
  });

  it("só o administrador cria; nome repetido e passo inválido são recusados", async () => {
    await macrosLocal.criarMacro(nova([{ tipo: "mute", canal: 1, ligado: true }]));
    await expect(macrosLocal.criarMacro(nova([{ tipo: "mute", canal: 1, ligado: true }], "teste"))).rejects.toMatchObject({ status: 400 });
    await expect(macrosLocal.criarMacro(nova([{ tipo: "ganho", canal: 1, valor: 3 }], "Outra"))).rejects.toMatchObject({ status: 400 });
    comoVoluntario();
    await expect(macrosLocal.criarMacro(nova([{ tipo: "silenciar_tudo" }], "X"))).rejects.toMatchObject({ status: 403 });
  });

  it("executa na ordem, guarda o antes e desfaz", async () => {
    const { macro } = await macrosLocal.criarMacro(nova([{ tipo: "mute", canal: 1, ligado: true }, { tipo: "envio", canal: 2, aux: 1, valor: 1000 }, { tipo: "mute_group", grupo: 2, ligado: true }]));
    enviarFalso.mockClear();
    const r = await macrosLocal.executarMacro(macro.id);
    expect(r.comandos).toBe(3);
    expect(escritas().map((e) => [e.id, e.valor])).toEqual([[M(1), 0], [idEnvioAux(2, 1), 1000], [idMuteGroup(2, "ativar"), 1]]);
    expect((await macrosLocal.macros()).desfazer).toBe("Teste");
    await macrosLocal.desfazerMacro();
    expect(lerValor(M(1))).toBe(1);
    expect(lerValor(idMuteGroup(2, "ativar"))).toBe(0);
    await expect(macrosLocal.desfazerMacro()).rejects.toMatchObject({ status: 400 });
  });

  it("silenciar tudo muta os 24 canais e o Master", async () => {
    const { macro } = await macrosLocal.criarMacro(nova([{ tipo: "silenciar_tudo" }]));
    enviarFalso.mockClear();
    await macrosLocal.executarMacro(macro.id);
    const feitas = escritas();
    expect(feitas).toHaveLength(26);
    expect(feitas.every((e) => e.valor === 0)).toBe(true);
    expect(feitas.map((e) => e.id)).toContain(ID_MASTER.mute_l);
  });

  it("passo que o perfil não pode cancela tudo antes de escrever", async () => {
    const { macro } = await macrosLocal.criarMacro(nova([{ tipo: "mute", canal: 1, ligado: true }, { tipo: "mute", canal: 5, ligado: true }]));
    comoVoluntario(); // só canais 1 e 2
    enviarFalso.mockClear();
    await expect(macrosLocal.executarMacro(macro.id)).rejects.toMatchObject({ status: 403 });
    expect(escritas()).toEqual([]);
    expect((await macrosLocal.macros()).desfazer).toBeNull();
  });

  it("carrega a cena primeiro, ajusta por cima e o Desfazer devolve tudo", async () => {
    await cenasLocal.salvarCena("Culto"); // F1 = 900, F3 = 700
    const { macro } = await macrosLocal.criarMacro(nova([{ tipo: "mute", canal: 2, ligado: false }, { tipo: "cena", cena: "Culto" }]));
    expect(macro.passos[0]).toEqual({ tipo: "cena", cena: "Culto" }); // a cena vai para o começo
    mesa({ [F(1)]: 600, [F(3)]: 650 });
    vi.useFakeTimers();
    const p = macrosLocal.executarMacro(macro.id);
    await vi.runAllTimersAsync();
    await p;
    vi.useRealTimers();
    expect([lerValor(F(1)), lerValor(F(3)), lerValor(M(2))]).toEqual([900, 700, 1]);
    await macrosLocal.desfazerMacro();
    expect([lerValor(F(1)), lerValor(F(3)), lerValor(M(2))]).toEqual([600, 650, 0]);
  });

  it("cena apagada dá erro claro e nada é escrito", async () => {
    const { macro } = await macrosLocal.criarMacro(nova([{ tipo: "cena", cena: "Sumiu" }, { tipo: "mute", canal: 1, ligado: true }]));
    enviarFalso.mockClear();
    await expect(macrosLocal.executarMacro(macro.id)).rejects.toMatchObject({ status: 400 });
    expect(escritas()).toEqual([]);
  });
});
