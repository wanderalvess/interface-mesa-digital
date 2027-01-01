import { effect } from "@preact/signals";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import perfisPadrao from "../api/gerado/perfis-padrao.json";
import type { Usuario } from "../api/tipos";
import type { Permissoes } from "../dominio/permissoes";
import { avisos, fecharAviso, mostrarAviso } from "./avisos";
import {
  aplicarMensagemMesa,
  cenaAtiva,
  estadoLido,
  lerValor,
  mesaConectada,
  modoDemo,
  nomeDoAux,
  nomeDoMaster,
  nomeDoCanal,
  nomes,
  resetarMesa,
  valorDe,
} from "./mesa";
import { assinarMedidores, publicarMedidores } from "./medidores";
import { irPara, podeAbrir, telaAtual, telaDoHash, telasVisiveis } from "./roteador";
import { aplicarUsuario, admin, somenteLeitura, usuario } from "./sessao";
import { TEMAS, aplicarTema, normalizarTema, tema } from "./tema";

const PERFIS = perfisPadrao as unknown as Record<string, Permissoes>;
const como = (papel: string): Usuario => ({ id: papel, nome: papel, papel, permissoes: PERFIS[papel]! });

beforeEach(() => {
  resetarMesa();
  usuario.value = null;
  telaAtual.value = "mixer";
});

describe("mesa", () => {
  it("estado_inicial preenche tudo de uma vez", () => {
    aplicarMensagemMesa({
      tipo: "estado_inicial",
      conectado: true,
      estado_lido: true,
      modo_demo: false,
      ip_mesa: "192.168.1.1",
      nomes: { "1": "Voz" },
      cena_ativa: "Culto",
      estado: { "1510": 1200, "1511": 0 },
    });
    expect(mesaConectada.value).toBe(true);
    expect(estadoLido.value).toBe(true);
    expect(lerValor(1510)).toBe(1200);
    expect(lerValor(1511)).toBe(0);
    expect(cenaAtiva.value).toBe("Culto");
    expect(nomeDoCanal(1)).toBe("Voz");
    expect(nomeDoCanal(2)).toBe("CH 2");
  });

  it("uma mudança só avisa quem olha aquele parâmetro", () => {
    const vistoA = vi.fn();
    const vistoB = vi.fn();
    const pararA = effect(() => vistoA(valorDe(100).value));
    const pararB = effect(() => vistoB(valorDe(200).value));
    vistoA.mockClear();
    vistoB.mockClear();
    aplicarMensagemMesa({ tipo: "mudanca", id: 100, valor: 7 });
    expect(vistoA).toHaveBeenCalledWith(7);
    expect(vistoB).not.toHaveBeenCalled();
    pararA();
    pararB();
  });

  it("estado_inicial em lote: quem olha vários parâmetros é avisado uma vez só", () => {
    const visto = vi.fn();
    const parar = effect(() => visto(valorDe(1).value, valorDe(2).value, valorDe(3).value));
    visto.mockClear();
    aplicarMensagemMesa({ tipo: "estado_inicial", conectado: true, estado: { "1": 10, "2": 20, "3": 30 } });
    expect(visto).toHaveBeenCalledTimes(1);
    expect(visto).toHaveBeenCalledWith(10, 20, 30);
    parar();
  });

  it("mesa desconectada zera 'estado lido' quando o servidor não diz", () => {
    aplicarMensagemMesa({ tipo: "status_conexao", conectado: true, estado_lido: true });
    aplicarMensagemMesa({ tipo: "status_conexao", conectado: false });
    expect(mesaConectada.value).toBe(false);
    expect(estadoLido.value).toBe(false);
  });

  it("nome do AUX: guarda, mostra e vazio volta ao padrão", () => {
    expect(nomeDoAux(2)).toBe("AUX 2");
    aplicarMensagemMesa({ tipo: "aux_renomeado", aux: 2, nome: "Bateria" });
    expect(nomeDoAux(2)).toBe("Bateria");
    expect(nomes.value["2"]).toBeUndefined(); // não confunde com o canal 2
    aplicarMensagemMesa({ tipo: "aux_renomeado", aux: 2, nome: "" });
    expect(nomeDoAux(2)).toBe("AUX 2");
  });

  it("nome da saída: o lado sem nome usa o da saída; vazio volta a Master", () => {
    expect([nomeDoMaster(), nomeDoMaster("l"), nomeDoMaster("r")]).toEqual(["Master", "Master L", "Master R"]);
    aplicarMensagemMesa({ tipo: "master_renomeado", nomes: { master: "Nave", master_l: "", master_r: "Transmissão" } });
    expect([nomeDoMaster(), nomeDoMaster("l"), nomeDoMaster("r")]).toEqual(["Nave", "Nave L", "Transmissão"]);
    aplicarMensagemMesa({ tipo: "master_renomeado", nomes: { master: "", master_l: "", master_r: "" } });
    expect([nomeDoMaster(), nomeDoMaster("r")]).toEqual(["Master", "Master R"]);
    expect(Object.keys(nomes.value).filter((k) => k.startsWith("master"))).toEqual([]);
  });

  it("renomear canal, cena carregada, modo demo", () => {
    aplicarMensagemMesa({ tipo: "canal_renomeado", canal: 3, nome: "Violão" });
    expect(nomes.value["3"]).toBe("Violão");
    aplicarMensagemMesa({ tipo: "cena_carregada", nome: "Ensaio", nomes: { "1": "Baixo" } });
    expect(cenaAtiva.value).toBe("Ensaio");
    expect(nomeDoCanal(1)).toBe("Baixo");
    aplicarMensagemMesa({ tipo: "modo_demo", ativo: true });
    expect(modoDemo.value).toBe(true);
  });

  it("resetar volta tudo a vazio sem perder os signals já assinados", () => {
    const s = valorDe(9);
    s.value = 5;
    resetarMesa();
    expect(s.value).toBeUndefined();
    expect(valorDe(9)).toBe(s);
  });
});

describe("sessão e roteador", () => {
  it("admin e somente-leitura derivam do usuário", () => {
    aplicarUsuario(como("admin"));
    expect(admin.value).toBe(true);
    expect(somenteLeitura.value).toBe(false);
    aplicarUsuario(como("leitura"));
    expect(admin.value).toBe(false);
    expect(somenteLeitura.value).toBe(true);
  });

  it("menu mostra só o que o perfil pode ver (Início e Sistema são de todos)", () => {
    aplicarUsuario(como("basico"));
    expect(telasVisiveis.value.map((t) => t.id)).toEqual(["inicio", "mixer", "sistema", "ajuda"]);
    aplicarUsuario(como("musico"));
    expect(telasVisiveis.value.map((t) => t.id)).toEqual(["inicio", "meu_retorno", "sistema", "ajuda"]);
    aplicarUsuario(como("admin"));
    expect(telasVisiveis.value).toHaveLength(12);
  });

  it("tela proibida cai na tela inicial do perfil", () => {
    aplicarUsuario(como("musico"));
    expect(irPara("mixer")).toBe("meu_retorno");
    expect(telaAtual.value).toBe("meu_retorno");
    expect(irPara("cenas")).toBe("meu_retorno");
    aplicarUsuario(como("operador"));
    expect(irPara("cenas")).toBe("cenas");
    expect(podeAbrir("medicao")).toBe(false);
  });

  it("endereço #/tela", () => {
    expect(telaDoHash("#/mixer")).toBe("mixer");
    expect(telaDoHash("#/eq_canal")).toBe("eq_canal");
    expect(telaDoHash("#/nada")).toBeNull();
    expect(telaDoHash("")).toBeNull();
  });
});

describe("tema", () => {
  afterEach(() => localStorage.removeItem("tema_painel"));
  it("normaliza nomes novos, antigos e desconhecidos", () => {
    expect(normalizarTema("palco")).toBe("palco");
    expect(normalizarTema("obsidian")).toBe("palco");
    expect(normalizarTema("luz-solar")).toBe("claro");
    expect(normalizarTema("titanio")).toBe("classico");
    expect(normalizarTema("xyz")).toBe("forge");
    expect(normalizarTema(null)).toBe("forge");
    expect(TEMAS).toHaveLength(6);
    expect(normalizarTema("contraste")).toBe("forge"); // tema removido: quem o tinha salvo volta ao padrão
  });
  it("aplica no documento e guarda no aparelho", () => {
    aplicarTema("claro");
    expect(tema.value).toBe("claro");
    expect(document.documentElement.getAttribute("data-tema")).toBe("claro");
    expect(localStorage.getItem("tema_painel")).toBe("claro");
  });
});

describe("avisos", () => {
  it("some sozinho e não empilha repetidos", () => {
    vi.useFakeTimers();
    avisos.value = [];
    mostrarAviso("Oi", "info", 1000);
    mostrarAviso("Oi", "info", 1000);
    expect(avisos.value).toHaveLength(1);
    vi.advanceTimersByTime(1000);
    expect(avisos.value).toHaveLength(0);
    const id = mostrarAviso("Fixo", "erro", 0);
    vi.advanceTimersByTime(60_000);
    expect(avisos.value).toHaveLength(1);
    fecharAviso(id);
    expect(avisos.value).toHaveLength(0);
    vi.useRealTimers();
  });
  it("guarda no máximo 4 ao mesmo tempo", () => {
    avisos.value = [];
    for (let i = 0; i < 6; i++) mostrarAviso(`m${i}`, "info", 0);
    expect(avisos.value.map((a) => a.texto)).toEqual(["m2", "m3", "m4", "m5"]);
    avisos.value = [];
  });
});

describe("medidores (fora dos signals)", () => {
  it("quem assina recebe o último e as novidades", () => {
    publicarMedidores({ tipo: "medidores", x: 1 });
    const recebidos: unknown[] = [];
    const cancelar = assinarMedidores((m) => recebidos.push(m.x));
    publicarMedidores({ tipo: "medidores", x: 2 });
    cancelar();
    publicarMedidores({ tipo: "medidores", x: 3 });
    expect(recebidos).toEqual([1, 2]);
  });
});
