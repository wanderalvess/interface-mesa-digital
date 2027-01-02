import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ids from "../api/gerado/ids-protocolo.json";
import type { MensagemServidor } from "../api/tipos";
import type { SocketMesa } from "./cliente";
import { lerNomes } from "./nomes";
import { calcularCrc, decodificarQuadro, paraHex, TIPO_ESCRITA, TIPO_MUDANCA } from "./quadros";
import { nivelDaFonte } from "../dominio/medidores";
import { byteDoAux, byteDoCanal, medidoresNormalizados, normalizarNivel, TransporteDireto } from "./transporte";

class SocketFalso implements SocketMesa {
  binaryType = "blob";
  readyState = 0;
  onopen: ((e: unknown) => void) | null = null;
  onmessage: ((e: { data: ArrayBuffer | string }) => void) | null = null;
  onclose: ((e: unknown) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  enviados: Uint8Array[] = [];
  send(d: Uint8Array) {
    this.enviados.push(d);
  }
  close() {
    this.readyState = 3;
  }
  abrir() {
    this.readyState = 1;
    this.onopen?.({});
  }
  cair() {
    this.readyState = 3;
    this.onclose?.({});
  }
  receber(bytes: Uint8Array) {
    this.onmessage?.({ data: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer });
  }
}

function quadro(tipo: number, pares: Array<[number, number]>): Uint8Array {
  const corpo = [0x80, 3 + 4 * pares.length, tipo, ...pares.flatMap(([i, v]) => [i >> 8, i & 0xff, v >> 8, v & 0xff])];
  const crc = calcularCrc(Uint8Array.from(corpo));
  return Uint8Array.from([...corpo, crc >> 8, crc & 0xff]);
}

const canal = ids.canal as Record<string, number[]>;
const fader1 = canal.fader![0]!;

let sockets: SocketFalso[];
let msgs: MensagemServidor[];
let estados: string[];

function criar() {
  const t = new TransporteDireto({
    ip: "172.14.45.1",
    aoMensagem: (m) => msgs.push(m),
    aoEstado: (e) => estados.push(e),
    clienteOpcoes: {
      criarSocket: () => {
        const s = new SocketFalso();
        sockets.push(s);
        return s;
      },
    },
  });
  return t;
}
const sock = () => sockets[sockets.length - 1]!;
const tipos = () => msgs.map((m) => m.tipo);

beforeEach(() => {
  vi.useFakeTimers();
  sockets = [];
  msgs = [];
  estados = [];
});
afterEach(() => vi.useRealTimers());

describe("medidores", () => {
  it("normaliza igual ao Python: sem sinal e abaixo de -30 dB dão 0, saturado dá 1", () => {
    expect(normalizarNivel(181)).toBe(0);
    expect(normalizarNivel(222)).toBe(0); // -30 dB
    expect(normalizarNivel(255)).toBe(1);
    expect(normalizarNivel(252)).toBeCloseTo(0.6818, 4); // 0 dB
  });

  it("canal ímpar é o byte baixo e par o byte alto; sem leitura é sem sinal", () => {
    const m = new Map([[0x0002, 0xf0fc]]);
    expect(byteDoCanal(m, 1)).toBe(0xfc);
    expect(byteDoCanal(m, 2)).toBe(0xf0);
    expect(byteDoCanal(m, 3)).toBe(181);
    const r = medidoresNormalizados(m);
    expect(r.tipo).toBe("medidores");
    expect((r.canais as Record<string, number>)["1"]).toBeCloseTo(0.6818, 4);
    expect(Object.keys(r.canais as object)).toHaveLength(24);
    const db = r.nivel_db as number[];
    expect([db.length, db[0], db[1], db[2], db[24]]).toEqual([25, 0, -12, -71, -71]);
  });

  it("FX: 0x0029 e 0x002A, usa o maior dos dois bytes; sem leitura fica em 0", () => {
    const m = new Map([[0x0029, 0xfffc]]);
    const fx = medidoresNormalizados(m).fx as Record<string, number>;
    expect(fx["1"]).toBeGreaterThan(0.9);
    expect(fx["2"]).toBe(0);
    expect(nivelDaFonte({ fx: { "1": 0.5, "2": 0.25 } }, "fx2")).toBe(0.25);
  });

  it("AUX: dois por ID (0x002B..0x002E), ímpar no byte baixo e par no alto; sem leitura é sem sinal", () => {
    const m = new Map([
      [0x002b, 0xf0fc],
      [0x002e, 0xb5ee],
    ]);
    expect(byteDoAux(m, 1)).toBe(0xfc);
    expect(byteDoAux(m, 2)).toBe(0xf0);
    expect(byteDoAux(m, 3)).toBe(181);
    expect(byteDoAux(m, 7)).toBe(0xee);
    expect(byteDoAux(m, 8)).toBe(0xb5);
    const r = medidoresNormalizados(m);
    const aux = r.aux as Record<string, number>;
    expect(Object.keys(aux)).toHaveLength(8);
    expect(aux["1"]).toBeCloseTo(0.6818, 4);
    expect(aux["3"]).toBe(0);
  });
});

describe("transporte direto", () => {
  it("ao conectar manda estado_inicial com operador admin e sem login; ao cair manda status_conexao", async () => {
    const t = criar();
    t.iniciar();
    expect(estados).toEqual(["conectando"]);
    sock().abrir();
    await vi.advanceTimersByTimeAsync(10);
    const ini = msgs.find((m) => m.tipo === "estado_inicial");
    expect(ini).toMatchObject({ conectado: true, ip_mesa: "172.14.45.1", modo_demo: false, usuario: { papel: "admin" } });
    expect(estados).toContain("aberto");
    sock().cair();
    expect(msgs.at(-1)).toEqual({ tipo: "status_conexao", conectado: false, estado_lido: false, motivo: null });
    expect(estados.at(-1)).toBe("reconectando");
    t.parar();
    expect(estados.at(-1)).toBe("parado");
  });

  it("valor que chega da mesa vira mensagem 'mudanca' e a leitura completa vira 'estado_lido'", async () => {
    const t = criar();
    t.iniciar();
    sock().abrir();
    await vi.advanceTimersByTimeAsync(10);
    sock().receber(quadro(TIPO_MUDANCA, [[fader1, 900]]));
    expect(msgs).toContainEqual({ tipo: "mudanca", id: fader1, valor: 900 });
    expect(tipos()).not.toContain("estado_lido");
    const essenciais = [...canal.fader!, ...canal.mute!, ids.master.fader_l, ids.master.fader_r, ids.master.mute_l, ids.master.mute_r];
    sock().receber(quadro(TIPO_MUDANCA, essenciais.map((id): [number, number] => [id, 1])));
    expect(msgs).toContainEqual({ tipo: "estado_lido", estado_lido: true });
    t.parar();
  });

  it("manda medidores normalizados enquanto conectado", async () => {
    const t = criar();
    t.iniciar();
    sock().abrir();
    await vi.advanceTimersByTimeAsync(350);
    expect(msgs.filter((m) => m.tipo === "medidores").length).toBeGreaterThanOrEqual(2);
    t.parar();
    const antes = msgs.length;
    await vi.advanceTimersByTimeAsync(500);
    expect(msgs.length).toBe(antes);
  });

  it("'definir' escreve na mesa; sem conexão devolve false e não escreve", async () => {
    const t = criar();
    expect(t.enviar({ tipo: "definir", id: fader1, valor: 1000 })).toBe(false);
    t.iniciar();
    sock().abrir();
    await vi.advanceTimersByTimeAsync(10);
    expect(t.enviar({ tipo: "definir", id: fader1, valor: 1000 })).toBe(true);
    const escritas = sock().enviados.map(decodificarQuadro).filter((q) => q.tipo === TIPO_ESCRITA);
    expect(escritas).toHaveLength(1);
    expect(escritas[0]!.pares).toEqual([[fader1, 1000]]);
    t.parar();
  });

  it("valor fora da faixa não vai à mesa e vira mensagem de erro na tela", async () => {
    const t = criar();
    t.iniciar();
    sock().abrir();
    await vi.advanceTimersByTimeAsync(10);
    t.enviar({ tipo: "definir", id: fader1, valor: 9999 });
    expect(sock().enviados.map(decodificarQuadro).some((q) => q.tipo === TIPO_ESCRITA)).toBe(false);
    expect(msgs.at(-1)?.tipo).toBe("erro");
    t.parar();
  });

  it("comandos que só o servidor do PC sabe fazer devolvem false (a tela avisa)", async () => {
    const t = criar();
    t.iniciar();
    sock().abrir();
    await vi.advanceTimersByTimeAsync(10);
    expect(t.enviar({ tipo: "comando_media", comando: "play" })).toBe(false);
    expect(t.enviar({ tipo: "tela_ativa", tela: "mixer" })).toBe(true);
    t.parar();
  });

  it("comando de mídia vira o quadro 0xF2 certo, avisa a tela e respeita o intervalo mínimo", async () => {
    const t = criar();
    t.iniciar();
    sock().abrir();
    await vi.advanceTimersByTimeAsync(10);
    const antes = sock().enviados.length;
    expect(t.enviar({ tipo: "comando_media", comando: "play_pause" })).toBe(true);
    expect(paraHex(sock().enviados[antes]!)).toBe("8006f20000a8dda4");
    expect(msgs.some((m) => m.tipo === "comando_media_executado" && m.comando === "play_pause")).toBe(true);
    t.enviar({ tipo: "comando_media", comando: "proximo" }); // dentro dos 300 ms: ignorado
    expect(sock().enviados.length).toBe(antes + 1);
    await vi.advanceTimersByTimeAsync(400);
    t.enviar({ tipo: "comando_media", comando: "gravar_iniciar" });
    expect(paraHex(sock().enviados.at(-1)!)).toBe("8006f20000a61925");
    t.parar();
  });

  it("DCA, grupo de mute e EQ do canal passam pelo cliente; máscara não lida vira erro na tela", async () => {
    const t = criar();
    t.iniciar();
    sock().abrir();
    await vi.advanceTimersByTimeAsync(10);
    expect(t.enviar({ tipo: "dca_alternar_canal", dca: 1, canal: 5 })).toBe(true);
    expect(msgs.at(-1)?.tipo).toBe("erro"); // máscara ainda não lida: nada escrito
    sock().receber(quadro(TIPO_MUDANCA, [[ids.mute_group.mask_baixa[0]!, 0]]));
    expect(t.enviar({ tipo: "mute_group_alternar_canal", grupo: 1, canal: 2 })).toBe(true);
    expect(t.enviar({ tipo: "eq_canal_zerar_ganhos", canal: 3 })).toBe(true);
    await vi.advanceTimersByTimeAsync(100);
    const w = sock().enviados.map(decodificarQuadro).filter((q) => q.tipo === TIPO_ESCRITA).flatMap((q) => q.pares);
    expect(w).toContainEqual([ids.mute_group.mask_baixa[0]!, 0b10]);
    expect(w.filter(([, v]) => v === 500)).toHaveLength(5);
    t.parar();
  });

  it("nomes ficam no aparelho: renomear canal e retorno avisa a tela, grava e volta no próximo estado_inicial", async () => {
    localStorage.clear();
    const t = criar();
    t.iniciar();
    sock().abrir();
    await vi.advanceTimersByTimeAsync(10);
    expect(t.enviar({ tipo: "renomear_canal", canal: 3, nome: "  Voz  " })).toBe(true);
    expect(msgs).toContainEqual({ tipo: "canal_renomeado", canal: 3, nome: "Voz" });
    t.enviar({ tipo: "renomear_canal", canal: 4, nome: "" });
    expect(msgs).toContainEqual({ tipo: "canal_renomeado", canal: 4, nome: "Canal 4" });
    t.renomearAux(2, "Guitarra");
    expect(msgs).toContainEqual({ tipo: "aux_renomeado", aux: 2, nome: "Guitarra" });
    t.renomearAux(2, "");
    t.renomearMaster({ master: " Nave ", master_l: "", master_r: "Rua" });
    expect(msgs).toContainEqual({ tipo: "master_renomeado", nomes: { master: "Nave", master_l: "", master_r: "Rua" } });
    expect(lerNomes()).toEqual({ "3": "Voz", "4": "Canal 4", master: "Nave", master_r: "Rua" }); // guardado e lido de volta
    t.renomearMaster({ master: "", master_l: "", master_r: "" });
    expect(JSON.parse(localStorage.getItem("nomes_mesa_direta")!)).toEqual({ "3": "Voz", "4": "Canal 4" });
    t.parar();
    msgs = [];
    const t2 = criar();
    t2.iniciar();
    sock().abrir();
    await vi.advanceTimersByTimeAsync(10);
    expect(msgs.find((m) => m.tipo === "estado_inicial")).toMatchObject({ nomes: { "3": "Voz" } });
    t2.parar();
    localStorage.clear();
  });
});
