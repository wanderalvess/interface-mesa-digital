import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.fn<(mensagem: unknown) => boolean>(() => true);
const conexao = { aberta: true };
vi.mock("./controlador", () => ({
  enviar: (mensagem: unknown) => enviarFalso(mensagem),
  conexaoAberta: () => conexao.aberta,
  AVISO_SEM_CONEXAO: "Sem conexão.",
}));

import fabrica from "../api/gerado/presets-fabrica.json";
import type { AjustesCanal, Preset } from "../api/tipos";
import { paraEscritas } from "../dominio/ajustesCanal";
import { reiniciarComandos } from "./comandos";
import { lerValor, valorDe } from "./mesa";
import { ajustesValidos, CHAVE_PRESETS, MAX_PRESETS_DO_USUARIO, presetsLocal } from "./presetsLocal";

const PRESETS = (fabrica as { presets: Preset[] }).presets;
const neutro = PRESETS[0]!.ajustes as AjustesCanal;
const voz = PRESETS.find((p) => p.id === "fabrica-voz-masculina")!.ajustes as AjustesCanal;

beforeEach(() => {
  localStorage.clear();
  conexao.aberta = true;
  enviarFalso.mockClear();
  reiniciarComandos();
});
afterEach(() => {
  vi.useRealTimers();
  reiniciarComandos();
});

describe("presets de fábrica no app direto", () => {
  it("vêm do código, sem servidor, e a lista do usuário começa vazia", async () => {
    const r = await presetsLocal.presets();
    expect(r.fabrica.map((p) => p.id)).toContain("fabrica-pregacao");
    expect(r.fabrica).toHaveLength(13);
    expect(r.meus).toEqual([]);
  });
});

describe("presets do usuário, guardados neste aparelho", () => {
  it("salva, lista, e sobrevive a recarregar", async () => {
    const r = await presetsLocal.salvarPreset({ nome: "  Voz do pastor ", categoria: "", descricao: "", ajustes: voz });
    expect(r.preset).toMatchObject({ id: "meu-voz-do-pastor", nome: "Voz do pastor", categoria: "Meus", fabrica: false });
    expect((await presetsLocal.presets()).meus.map((p) => p.nome)).toEqual(["Voz do pastor"]);
    expect(JSON.parse(localStorage.getItem(CHAVE_PRESETS)!)).toHaveLength(1);
  });

  it("recusa nome repetido (sem diferenciar maiúsculas) e nome vazio", async () => {
    await presetsLocal.salvarPreset({ nome: "Violão", categoria: "x", descricao: "", ajustes: voz });
    await expect(presetsLocal.salvarPreset({ nome: "violão", categoria: "x", descricao: "", ajustes: voz })).rejects.toThrow(/Já existe/);
    await expect(presetsLocal.salvarPreset({ nome: "   ", categoria: "x", descricao: "", ajustes: voz })).rejects.toThrow(/nome/);
  });

  it("recusa preset com formato inválido (arquivo importado estragado)", async () => {
    const estragado = { ...voz, eq: voz.eq.slice(0, 3) } as AjustesCanal;
    await expect(presetsLocal.salvarPreset({ nome: "Ruim", categoria: "x", descricao: "", ajustes: estragado })).rejects.toThrow(/inválidos|incompleto/);
    expect(ajustesValidos({ ...voz, gate: { ligado: "sim", threshold_db: -40 } })).toBe(false);
    expect(ajustesValidos(null)).toBe(false);
    expect(ajustesValidos(voz)).toBe(true);
  });

  it("limite de presets do usuário", async () => {
    const cheio: Preset[] = Array.from({ length: MAX_PRESETS_DO_USUARIO }, (_, i) => ({ id: `m${i}`, nome: `P${i}`, categoria: "x", descricao: "", fabrica: false, ajustes: voz }));
    localStorage.setItem(CHAVE_PRESETS, JSON.stringify(cheio));
    await expect(presetsLocal.salvarPreset({ nome: "Mais um", categoria: "x", descricao: "", ajustes: voz })).rejects.toThrow(/Limite/);
  });

  it("exclui; excluir o que não existe dá erro; os de fábrica não se excluem", async () => {
    const { preset } = await presetsLocal.salvarPreset({ nome: "Temp", categoria: "x", descricao: "", ajustes: voz });
    await presetsLocal.excluirPreset(preset.id);
    expect((await presetsLocal.presets()).meus).toEqual([]);
    await expect(presetsLocal.excluirPreset(preset.id)).rejects.toThrow(/não encontrado/i);
    await expect(presetsLocal.excluirPreset("fabrica-neutro")).rejects.toThrow();
    expect((await presetsLocal.presets()).fabrica).toHaveLength(13);
  });

  it("armazenamento estragado não derruba a lista", async () => {
    localStorage.setItem(CHAVE_PRESETS, "{isso não é json");
    expect((await presetsLocal.presets()).meus).toEqual([]);
    localStorage.setItem(CHAVE_PRESETS, JSON.stringify([{ id: "a", nome: "sem ajustes" }, "lixo", null]));
    expect((await presetsLocal.presets()).meus).toEqual([]);
  });
});

describe("aplicar no canal", () => {
  const carregarMesa = (c: number, a: AjustesCanal) => paraEscritas(c, a).forEach((e) => (valorDe(e.id).value = e.valor));

  it("escreve os 23 valores na ordem, sem pausa nos testes, e devolve o que era antes", async () => {
    carregarMesa(24, neutro);
    const r = await presetsLocal.aplicarAjustes(24, voz, 0);
    expect(r.escritos).toBe(23);
    expect(r.anterior).not.toBeNull();
    expect(paraEscritas(24, r.anterior!)).toEqual(paraEscritas(24, neutro));
    const mandados = enviarFalso.mock.calls.map((c) => (c[0] as { id: number; valor: number }));
    expect(mandados.map((m) => [m.id, m.valor])).toEqual(paraEscritas(24, voz).map((e) => [e.id, e.valor]));
    for (const e of paraEscritas(24, voz)) expect(lerValor(e.id)).toBe(e.valor);
  });

  it("Desfazer = aplicar de novo o anterior volta tudo ao que era", async () => {
    carregarMesa(24, neutro);
    const r = await presetsLocal.aplicarAjustes(24, voz, 0);
    await presetsLocal.aplicarAjustes(24, r.anterior!, 0);
    for (const e of paraEscritas(24, neutro)) expect(lerValor(e.id)).toBe(e.valor);
  });

  it("sem leitura da mesa ainda, aplica mas não oferece Desfazer (anterior nulo)", async () => {
    const r = await presetsLocal.aplicarAjustes(23, voz, 0);
    expect(r.escritos).toBe(23);
    expect(r.anterior).toBeNull();
  });

  it("espera entre uma escrita e outra para não despejar tudo de uma vez na mesa", async () => {
    vi.useFakeTimers();
    carregarMesa(24, neutro);
    const p = presetsLocal.aplicarAjustes(24, voz, 50);
    await vi.advanceTimersByTimeAsync(0);
    expect(enviarFalso.mock.calls.length).toBeLessThanOrEqual(2);
    await vi.advanceTimersByTimeAsync(50 * 30);
    await p;
    expect(enviarFalso).toHaveBeenCalledTimes(23);
  });

  it("sem conexão com a mesa: não escreve nada e explica", async () => {
    conexao.aberta = false;
    await expect(presetsLocal.aplicarAjustes(24, voz, 0)).rejects.toThrow(/desconectada/);
    expect(enviarFalso).not.toHaveBeenCalled();
  });

  it("a mesa cai no meio: para e diz quantos foram", async () => {
    carregarMesa(24, neutro);
    let n = 0;
    enviarFalso.mockImplementation(() => {
      if (++n === 5) conexao.aberta = false;
      return true;
    });
    await expect(presetsLocal.aplicarAjustes(24, voz, 0)).rejects.toThrow(/5 de 23/);
    enviarFalso.mockImplementation(() => true);
  });

  it("recusa ajustes com formato inválido sem escrever", async () => {
    await expect(presetsLocal.aplicarAjustes(24, { ...voz, eq: [] } as unknown as AjustesCanal, 0)).rejects.toThrow(/inválidos/);
    expect(enviarFalso).not.toHaveBeenCalled();
  });

  it("ajustesDoCanal: erro claro se a mesa ainda não foi lida", async () => {
    await expect(presetsLocal.ajustesDoCanal(22)).rejects.toThrow(/ainda não foi lida/);
    carregarMesa(22, voz);
    expect((await presetsLocal.ajustesDoCanal(22)).ajustes.eq[0]!.freq_hz).toBe(150);
  });
});
