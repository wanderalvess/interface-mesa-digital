import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ids from "../api/gerado/ids-protocolo.json";
import { CanalEmMedicaoError, ClienteMesaDireta, FirmwareAntigoError, IDS_MEDIDORES, MOTIVO_MESA_OCUPADA, MesaDesconectadaError, motivoDoFechamento, type SocketMesa } from "./cliente";
import { bandasRta, calcularCrc, decodificarQuadro, ID_CANAL_SELECIONADO, ID_REDUCAO_GANHO, ID_RTA_LIGA, reducaoGanho, quadroRtaPedido, TIPO_CONSULTA, TIPO_ESCRITA, TIPO_MUDANCA, TIPO_RTA, todosOsIds } from "./quadros";

class SocketFalso implements SocketMesa {
  binaryType = "blob";
  readyState = 0;
  onopen: ((e: unknown) => void) | null = null;
  onmessage: ((e: { data: ArrayBuffer | string }) => void) | null = null;
  onclose: ((e: unknown) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  enviados: Uint8Array[] = [];
  fechado = false;
  firmware?: "novo" | "antigo" | null;
  constructor(readonly url: string) {}
  send(d: Uint8Array) {
    this.enviados.push(d);
  }
  close() {
    this.fechado = true;
    this.readyState = 3;
  }
  abrir() {
    this.readyState = 1;
    this.onopen?.({});
  }
  cair(code?: number) {
    this.readyState = 3;
    this.onclose?.(code === undefined ? {} : { code });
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

const fader1 = (ids.canal as Record<string, number[]>).fader![0]!;
const ganho1 = (ids.canal as Record<string, number[]>).ganho![0]!;

let sockets: SocketFalso[];
function criar(extra: Partial<ConstructorParameters<typeof ClienteMesaDireta>[0]> = {}) {
  const mudancas: Array<[number, number]> = [];
  const conexoes: boolean[] = [];
  const motivos: Array<string | null | undefined> = [];
  const c = new ClienteMesaDireta({
    ip: "172.14.45.1",
    criarSocket: (url) => {
      const s = new SocketFalso(url);
      sockets.push(s);
      return s;
    },
    aoMudanca: (i, v) => mudancas.push([i, v]),
    aoConexao: (x, motivo) => {
      conexoes.push(x);
      motivos.push(motivo);
    },
    ...extra,
  });
  return { c, mudancas, conexoes, motivos };
}
const ultimo = () => sockets[sockets.length - 1]!;
const decodificados = (s: SocketFalso) => s.enviados.map(decodificarQuadro);

beforeEach(() => {
  vi.useFakeTimers();
  sockets = [];
});
afterEach(() => vi.useRealTimers());

describe("conexão", () => {
  it("abre em ws://IP:8088 e, ao conectar, só lê: nunca escreve", async () => {
    const { c, conexoes } = criar();
    c.iniciar();
    expect(ultimo().url).toBe("ws://172.14.45.1:8088/");
    expect(ultimo().binaryType).toBe("arraybuffer");
    ultimo().abrir();
    await vi.advanceTimersByTimeAsync(5000); // a leitura inicial é feita aos poucos (cerca de 3,5 s)
    expect(conexoes).toEqual([true]);
    const q = decodificados(ultimo());
    expect(q.some((x) => x.tipo === TIPO_ESCRITA)).toBe(false);
    expect(q.every((x) => x.tipo === TIPO_CONSULTA)).toBe(true);
    // leitura inicial: todos os IDs, em lotes de até 30
    const pedidos = new Set(q.flatMap((x) => x.ids));
    expect(todosOsIds().every((id) => pedidos.has(id))).toBe(true);
    expect(q.every((x) => x.ids.length <= 30)).toBe(true);
    c.parar();
  });

  it("manda batimento a cada 1 s e pede os medidores a cada 100 ms", async () => {
    const { c } = criar();
    c.iniciar();
    ultimo().abrir();
    ultimo().enviados.length = 0;
    await vi.advanceTimersByTimeAsync(1000);
    const q = decodificados(ultimo());
    expect(q.filter((x) => x.dados.length === 4 && x.dados.every((b) => b === 0))).toHaveLength(1);
    expect(q.filter((x) => x.ids.length === IDS_MEDIDORES.length && x.ids[0] === 2)).toHaveLength(10);
    c.parar();
  });

  it("cair limpa o que sabia e reconecta com espera dobrando (1, 2, 4 s)", async () => {
    const { c, conexoes } = criar();
    c.iniciar();
    ultimo().abrir();
    ultimo().receber(quadro(TIPO_MUDANCA, [[fader1, 1200]]));
    expect(c.conhecidos.has(fader1)).toBe(true);
    ultimo().cair();
    expect(c.conectado).toBe(false);
    expect(c.conhecidos.size).toBe(0);
    expect(conexoes).toEqual([true, false]);
    await vi.advanceTimersByTimeAsync(999);
    expect(sockets).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1); // 1 s
    expect(sockets).toHaveLength(2);
    ultimo().cair(); // falhou sem nem abrir
    await vi.advanceTimersByTimeAsync(1999);
    expect(sockets).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1); // 2 s
    expect(sockets).toHaveLength(3);
    c.parar();
  });

  it.each([1008, 1013])("mesa recusa com %i: explica o motivo e espera ao menos 3 s", async (codigo) => {
    const { c, conexoes, motivos } = criar();
    c.iniciar();
    ultimo().abrir();
    ultimo().cair(codigo);
    expect(conexoes).toEqual([true, false]);
    expect(motivos[1]).toBe(MOTIVO_MESA_OCUPADA);
    expect(c.motivoDesconexao).toBe(MOTIVO_MESA_OCUPADA);
    expect(c.ultimoCodigoFechamento).toBe(codigo);
    await vi.advanceTimersByTimeAsync(2999);
    expect(sockets).toHaveLength(1); // sem a regra, já teria tentado com 1 s
    await vi.advanceTimersByTimeAsync(1);
    expect(sockets).toHaveLength(2);
    ultimo().abrir();
    expect(c.motivoDesconexao).toBeNull(); // conectou: o motivo some
    c.parar();
  });

  it("queda comum não inventa motivo", async () => {
    const { c, motivos } = criar();
    c.iniciar();
    ultimo().abrir();
    ultimo().cair(1006);
    expect(motivos[1]).toBeNull();
    expect(motivoDoFechamento(1000)).toBeNull();
    expect(motivoDoFechamento(undefined)).toBeNull();
    c.parar();
  });

  it("parar não reconecta", async () => {
    const { c } = criar();
    c.iniciar();
    ultimo().abrir();
    c.parar();
    await vi.advanceTimersByTimeAsync(30000);
    expect(sockets).toHaveLength(1);
    expect(sockets[0]!.fechado).toBe(true);
  });
});

describe("leitura do estado", () => {
  it("guarda valores, avisa só quando muda e separa os medidores", async () => {
    const { c, mudancas } = criar();
    c.iniciar();
    ultimo().abrir();
    ultimo().receber(quadro(TIPO_CONSULTA, [[fader1, 1200], [3, 0xb5b5]]));
    ultimo().receber(quadro(TIPO_MUDANCA, [[fader1, 1200]])); // igual: sem aviso
    ultimo().receber(quadro(TIPO_MUDANCA, [[fader1, 1000]]));
    expect(c.obter(fader1)).toBe(1000);
    expect(mudancas).toEqual([[fader1, 1200], [fader1, 1000]]);
    expect(c.medidores.get(3)).toBe(0xb5b5);
    expect(c.estado.has(3)).toBe(false);
    c.parar();
  });

  it("repete só o que não chegou e para quando leu tudo", async () => {
    const { c } = criar();
    c.iniciar();
    ultimo().abrir();
    const todos = todosOsIds();
    const faltam = todos.slice(0, 5);
    const chegou = todos.filter((i) => !faltam.includes(i));
    for (let i = 0; i < chegou.length; i += 60) {
      ultimo().receber(quadro(TIPO_CONSULTA, chegou.slice(i, i + 60).map((id) => [id, 1] as [number, number])));
    }
    await vi.advanceTimersByTimeAsync(0);
    ultimo().enviados.length = 0;
    await vi.advanceTimersByTimeAsync(2500);
    const pedidos = new Set(decodificados(ultimo()).flatMap((x) => x.ids).filter((i) => i > 14 && !IDS_MEDIDORES.includes(i)));
    expect([...pedidos].sort((a, b) => a - b)).toEqual(faltam);
    // chegou o resto: a leitura para de pedir
    ultimo().receber(quadro(TIPO_CONSULTA, faltam.map((id) => [id, 1] as [number, number])));
    await vi.advanceTimersByTimeAsync(2500);
    ultimo().enviados.length = 0;
    await vi.advanceTimersByTimeAsync(3000);
    expect(decodificados(ultimo()).flatMap((x) => x.ids).filter((i) => i > 14 && !IDS_MEDIDORES.includes(i))).toEqual([]);
    c.parar();
  });

  it("estadoLido só vale com fader e mute dos 24 canais e do Master lidos", () => {
    const { c } = criar();
    c.iniciar();
    ultimo().abrir();
    expect(c.estadoLido()).toBe(false);
    const canal = ids.canal as Record<string, number[]>;
    const essenciais = [...canal.fader!, ...canal.mute!, ids.master.fader_l, ids.master.fader_r, ids.master.mute_l, ids.master.mute_r];
    ultimo().receber(quadro(TIPO_MUDANCA, essenciais.slice(0, 20).map((i) => [i, 1] as [number, number])));
    ultimo().receber(quadro(TIPO_MUDANCA, essenciais.slice(20).map((i) => [i, 1] as [number, number])));
    expect(c.idsNaoLidos()).toEqual([]);
    expect(c.estadoLido()).toBe(true);
    c.parar();
  });
});

describe("escrita", () => {
  it("recusa sem conexão, ID desconhecido e valor fora da faixa", () => {
    const { c } = criar();
    expect(() => c.definir(fader1, 1000)).toThrow(MesaDesconectadaError);
    c.iniciar();
    ultimo().abrir();
    expect(() => c.definir(0x7fff, 0)).toThrow();
    expect(() => c.definir(fader1, 5000)).toThrow();
    expect(ultimo().enviados.filter((e) => e[2] === TIPO_ESCRITA)).toHaveLength(0);
    c.parar();
  });

  it("manda o quadro de escrita certo e não atualiza o estado antes do eco", () => {
    const { c } = criar();
    c.iniciar();
    ultimo().abrir();
    c.definir(fader1, 1000);
    const w = decodificados(ultimo()).filter((x) => x.tipo === TIPO_ESCRITA);
    expect(w).toHaveLength(1);
    expect(w[0]!.pares).toEqual([[fader1, 1000]]);
    expect(c.obter(fader1)).toBeUndefined();
    ultimo().receber(quadro(TIPO_ESCRITA, [[fader1, 1000]])); // eco da mesa
    expect(c.obter(fader1)).toBe(1000);
    c.parar();
  });

  it("limita a 20 por segundo por ID e manda o último valor", async () => {
    const { c } = criar();
    c.iniciar();
    ultimo().abrir();
    for (const v of [100, 200, 300, 400]) c.definir(fader1, v);
    let w = decodificados(ultimo()).filter((x) => x.tipo === TIPO_ESCRITA);
    expect(w).toHaveLength(1); // só o primeiro saiu na hora
    await vi.advanceTimersByTimeAsync(60);
    w = decodificados(ultimo()).filter((x) => x.tipo === TIPO_ESCRITA);
    expect(w.map((x) => x.pares[0]![1])).toEqual([100, 400]);
    c.definir(ganho1, 5); // outro ID não espera
    w = decodificados(ultimo()).filter((x) => x.tipo === TIPO_ESCRITA);
    expect(w).toHaveLength(3);
    c.parar();
  });

  it("preserva o bit 15 do envio AUX (PRE/POS) e da frequência do EQ", () => {
    const { c } = criar();
    c.iniciar();
    ultimo().abrir();
    const aux1 = (ids.canal as Record<string, number[]>).aux1![0]!;
    ultimo().receber(quadro(TIPO_MUDANCA, [[aux1, 0x8000 | 600]]));
    c.definir(aux1, 700);
    const w = decodificados(ultimo()).filter((x) => x.tipo === TIPO_ESCRITA);
    expect(w[0]!.pares[0]).toEqual([aux1, 0x8000 | 700]);
    c.parar();
  });

  it("preserva o bit 15 do solo (fone em PRE no 1.0.3) ao ligar e desligar o solo", () => {
    const { c } = criar();
    c.iniciar();
    ultimo().abrir();
    const solo = (ids.canal as Record<string, number[]>).solo![0]!;
    ultimo().receber(quadro(TIPO_MUDANCA, [[solo, 0x8000]]));
    c.definir(solo, 1200);
    const w = decodificados(ultimo()).filter((x) => x.tipo === TIPO_ESCRITA);
    expect(w[0]!.pares[0]).toEqual([solo, 0x8000 | 1200]);
    c.parar();
  });
});

const canais = ids.canal as Record<string, number[]>;
const escritas = (s: SocketFalso) => decodificados(s).filter((x) => x.tipo === TIPO_ESCRITA).map((x) => x.pares[0]!);
const esperaDoRelogio = async (ms: number) => {
  await vi.advanceTimersByTimeAsync(ms);
};

describe("sequência do 48 V", () => {
  const mute5 = canais.mute![4]!;
  const v48_5 = canais["48v"]![4]!;

  async function pronto(abertoAntes: boolean) {
    const r = criar({ esperar: esperaDoRelogio });
    r.c.iniciar();
    ultimo().abrir();
    ultimo().receber(quadro(TIPO_MUDANCA, [[mute5, abertoAntes ? 1 : 0]]));
    ultimo().enviados.length = 0;
    return r;
  }

  it("ligar: muta, liga o 48 V e só então reabre o canal que estava aberto", async () => {
    const { c } = await pronto(true);
    await c.alternar48v(5, true, true);
    await vi.advanceTimersByTimeAsync(100);
    expect(escritas(ultimo())).toEqual([[mute5, 0], [v48_5, 1], [mute5, 1]]);
    c.parar();
  });

  it("canal que já estava mutado continua mutado no fim", async () => {
    const { c } = await pronto(false);
    await c.alternar48v(5, false);
    await vi.advanceTimersByTimeAsync(100);
    expect(escritas(ultimo())).toEqual([[mute5, 0], [v48_5, 0]]);
    c.parar();
  });

  it("espera 1 s antes de mexer no 48 V e 3 s antes de reabrir ao ligar", async () => {
    const esperas: number[] = [];
    const r = criar({ esperar: async (ms) => { esperas.push(ms); await vi.advanceTimersByTimeAsync(ms); } });
    r.c.iniciar();
    ultimo().abrir();
    ultimo().receber(quadro(TIPO_MUDANCA, [[mute5, 1]]));
    await r.c.alternar48v(5, true, true);
    expect(esperas).toEqual([1000, 3000]);
    r.c.parar();
  });

  it("ligar exige confirmação e canal válido", async () => {
    const { c } = await pronto(true);
    await expect(c.alternar48v(5, true)).rejects.toThrow(/Confirmação/);
    await expect(c.alternar48v(25, false)).rejects.toThrow(/inválido/);
    expect(escritas(ultimo())).toEqual([]);
    c.parar();
  });

  it("se a mesa cair no meio, o canal fica mutado: o 48 V nem é tocado", async () => {
    const { c } = await pronto(true);
    const original = ultimo();
    const seq = c.alternar48v(5, true, true);
    const rejeitada = expect(seq).rejects.toBeInstanceOf(MesaDesconectadaError);
    await vi.advanceTimersByTimeAsync(10);
    original.cair();
    await vi.advanceTimersByTimeAsync(1500);
    await rejeitada;
    expect(escritas(original)).toEqual([[mute5, 0]]);
    expect(sockets.slice(1).flatMap(escritas)).toEqual([]); // nada foi escrito depois da queda
    c.parar();
  });
});

describe("silenciar tudo e desfazer", () => {
  it("devolve exatamente o mute de antes; canal nunca lido volta mutado", () => {
    const { c } = criar();
    c.iniciar();
    ultimo().abrir();
    ultimo().receber(quadro(TIPO_MUDANCA, [[canais.mute![0]!, 1], [canais.mute![1]!, 0]])); // canal 1 aberto, 2 já mutado
    expect(c.desmutarTudo()).toBe(false); // sem "silenciar" antes não faz nada
    c.silenciarTudo();
    let w = escritas(ultimo());
    expect(w).toHaveLength(26);
    expect(w.every(([, v]) => v === 0)).toBe(true);
    ultimo().enviados.length = 0;
    vi.advanceTimersByTime(100);
    expect(c.desmutarTudo()).toBe(true);
    vi.advanceTimersByTime(100);
    w = escritas(ultimo());
    const por = new Map(w);
    expect(por.get(canais.mute![0]!)).toBe(1);
    expect(por.get(canais.mute![1]!)).toBe(0);
    expect(por.get(canais.mute![2]!)).toBe(0); // nunca lido
    expect(c.desmutarTudo()).toBe(false);
    c.parar();
  });
});

describe("rampa do fader e EQ da saída", () => {
  it("salto grande de fader sobe em 10 passos; salto pequeno vai direto", async () => {
    const { c } = criar({ esperar: esperaDoRelogio });
    c.iniciar();
    ultimo().abrir();
    const f = canais.fader![0]!;
    ultimo().receber(quadro(TIPO_MUDANCA, [[f, 0]]));
    await c.definirSuave(f, 1200);
    await vi.advanceTimersByTimeAsync(100);
    const valores = escritas(ultimo()).map(([, v]) => v);
    expect(valores).toHaveLength(10);
    expect(valores[0]).toBe(120);
    expect(valores[9]).toBe(1200);
    expect(valores).toEqual([...valores].sort((a, b) => a - b));
    ultimo().enviados.length = 0;
    ultimo().receber(quadro(TIPO_MUDANCA, [[f, 1200]]));
    await c.definirSuave(f, 1100);
    expect(escritas(ultimo())).toEqual([[f, 1100]]);
    c.parar();
  });

  it("ganho de banda do EQ da saída vai para L e R juntos com o LINK L&R ligado na mesa", () => {
    const { c } = criar();
    c.iniciar();
    ultimo().abrir();
    ultimo().receber(quadro(TIPO_MUDANCA, [[0x0bf0, 16]]));
    c.definir(ids.eq_master.l.ganho[2]!, 560);
    const w = escritas(ultimo());
    expect(w).toContainEqual([ids.eq_master.l.ganho[2]!, 560]);
    expect(w).toContainEqual([ids.eq_master.r.ganho[2]!, 560]);
    expect(w).toHaveLength(2);
    c.parar();
  });
});

describe("DCA, grupos de mute e EQ do canal", () => {
  const dca = ids.dca;
  const mg = ids.mute_group;

  it("marcar um canal muda só o bit dele e preserva os vizinhos (baixa = 1..16, alta = 17..24)", () => {
    const { c } = criar();
    c.iniciar();
    ultimo().abrir();
    ultimo().receber(quadro(TIPO_MUDANCA, [[dca.mask_baixa[1]!, 0b101], [dca.mask_alta[1]!, 0b1]]));
    expect(c.alternarCanalGrupo("dca", 2, 2)).toBe(true);
    expect(c.alternarCanalGrupo("dca", 2, 18)).toBe(true);
    expect(c.alternarCanalGrupo("dca", 2, 1)).toBe(false); // já estava: alterna para fora
    vi.advanceTimersByTime(100);
    const por = new Map(escritas(ultimo()));
    expect(por.get(dca.mask_baixa[1]!)).toBe(0b110);
    expect(por.get(dca.mask_alta[1]!)).toBe(0b11);
    c.parar();
  });

  it("cliques rápidos somam sobre o que já foi escrito, sem esperar o eco da mesa", () => {
    const { c } = criar();
    c.iniciar();
    ultimo().abrir();
    ultimo().receber(quadro(TIPO_MUDANCA, [[mg.mask_baixa[0]!, 0]]));
    c.alternarCanalGrupo("mute", 1, 1);
    c.alternarCanalGrupo("mute", 1, 3);
    vi.advanceTimersByTime(100);
    const w = escritas(ultimo()).filter(([i]) => i === mg.mask_baixa[0]!);
    expect(w.at(-1)![1]).toBe(0b101);
    c.parar();
  });

  it("recusa mudar máscara que a mesa ainda não informou (apagaria os outros canais)", () => {
    const { c } = criar();
    c.iniciar();
    ultimo().abrir();
    expect(() => c.alternarCanalGrupo("dca", 1, 5)).toThrow(/leitura/i);
    expect(escritas(ultimo())).toEqual([]);
    c.parar();
  });

  it("limpar zera as duas máscaras; grupo ou canal inválido é recusado", () => {
    const { c } = criar();
    c.iniciar();
    ultimo().abrir();
    c.limparGrupo("dca", 3);
    const w = escritas(ultimo());
    expect(w).toContainEqual([dca.mask_baixa[2]!, 0]);
    expect(w).toContainEqual([dca.mask_alta[2]!, 0]);
    expect(() => c.limparGrupo("mute", 9)).toThrow();
    expect(() => c.alternarCanalGrupo("dca", 1, 25)).toThrow();
    c.parar();
  });

  it("EQ da saída com o LINK desligado: só o lado pedido recebe, e zerar respeita o lado", () => {
    const { c } = criar();
    c.iniciar();
    ultimo().abrir();
    const { l, r } = ids.eq_master;
    c.definir(l.ganho[0]!, 530);
    expect(escritas(ultimo())).toEqual([[l.ganho[0]!, 530]]);
    c.zerarGanhosEqMaster("r");
    expect(escritas(ultimo()).slice(1)).toEqual(r.ganho.map((id) => [id, 500]));
    c.parar();
  });

  it("zerar o EQ do canal escreve 500 nas 5 bandas desse canal e só nelas", () => {
    const { c } = criar();
    c.iniciar();
    ultimo().abrir();
    c.zerarGanhosEqCanal(7);
    const esperado = [1, 2, 3, 4, 5].map((b) => [(ids.canal as Record<string, number[]>)[`eq_ganho_${b}`]![6]!, 500]);
    expect(escritas(ultimo())).toEqual(esperado);
    expect(() => c.zerarGanhosEqCanal(0)).toThrow();
    c.parar();
  });
});


describe("RTA da mesa (firmware 1.0.3)", () => {
  /** Resposta da mesa: 80 24 46 00 1F + 31 bandas + CRC. */
  const respostaRta = (bandas: number[]): Uint8Array => {
    const corpo = Uint8Array.from([0x80, 0x24, TIPO_RTA, 0x00, 0x1f, ...bandas]);
    const crc = calcularCrc(corpo);
    return Uint8Array.from([...corpo, crc >> 8, crc & 0xff]);
  };
  const umKhz = Array.from({ length: 31 }, (_, i) => (i === 17 ? 49 : 0));
  const escritas = (s: SocketFalso) => decodificados(s).filter((q) => q.tipo === TIPO_ESCRITA).flatMap((q) => q.pares);

  it("o pedido é 80 05 46 00 1F + CRC 0F85, o mesmo do app oficial", () => {
    expect(Array.from(quadroRtaPedido()).map((b) => b.toString(16).padStart(2, "0")).join("")).toBe("800546001f0f85");
    expect(bandasRta(decodificarQuadro(respostaRta(umKhz)))).toEqual(umKhz);
    expect(bandasRta(decodificarQuadro(quadro(TIPO_CONSULTA, [[1, 2]])))).toBeNull();
  });

  async function conectado(extra: Partial<ConstructorParameters<typeof ClienteMesaDireta>[0]> = {}) {
    const lidos: Array<[number | null, number[] | null]> = [];
    const r = criar({ aoRta: (canal, bandas) => lidos.push([canal, bandas]), taxaMaxPorSegundo: 1000, ...extra });
    r.c.iniciar();
    ultimo().abrir();
    r.c.estado.set(ID_CANAL_SELECIONADO, 7); // o canal que a mesa tinha selecionado antes
    return { ...r, lidos };
  }

  it("liga o RTA no canal, pede as bandas ~20 vezes por segundo, repassa a leitura e devolve o canal ao parar", async () => {
    const { c, lidos } = await conectado();
    c.rtaPedir(16);
    await vi.advanceTimersByTimeAsync(120);
    expect(escritas(ultimo())).toEqual(expect.arrayContaining([[ID_RTA_LIGA, 1], [ID_CANAL_SELECIONADO, 16]]));
    const pedidos = ultimo().enviados.filter((b) => b[2] === TIPO_RTA);
    expect(pedidos.length).toBeGreaterThanOrEqual(2);
    expect(Array.from(pedidos[0]!)).toEqual(Array.from(quadroRtaPedido()));

    ultimo().receber(respostaRta(umKhz));
    expect(lidos.at(-1)).toEqual([16, umKhz]);

    c.rtaParar();
    await vi.advanceTimersByTimeAsync(100);
    expect(escritas(ultimo())).toEqual(expect.arrayContaining([[ID_RTA_LIGA, 0], [ID_CANAL_SELECIONADO, 7]]));
    expect(lidos.at(-1)).toEqual([null, null]);
    const antes = ultimo().enviados.length;
    await vi.advanceTimersByTimeAsync(300);
    expect(ultimo().enviados.filter((b) => b[2] === TIPO_RTA).length).toBe(ultimo().enviados.slice(0, antes).filter((b) => b[2] === TIPO_RTA).length);
  });

  it("sem renovar o pedido por 5 s, desliga sozinho e devolve o canal selecionado", async () => {
    const { c, lidos } = await conectado();
    c.rtaPedir(3);
    await vi.advanceTimersByTimeAsync(4000);
    c.rtaPedir(3); // renovar mantém ligado
    await vi.advanceTimersByTimeAsync(4000);
    expect(lidos.at(-1)).not.toEqual([null, null]);
    await vi.advanceTimersByTimeAsync(2000);
    expect(lidos.at(-1)).toEqual([null, null]);
    expect(escritas(ultimo())).toEqual(expect.arrayContaining([[ID_RTA_LIGA, 0], [ID_CANAL_SELECIONADO, 7]]));
  });

  it("recusa canal fora de 1..25 e não liga sem conexão", () => {
    const { c } = criar();
    expect(() => c.rtaPedir(1)).toThrow(MesaDesconectadaError);
    const r = criar();
    r.c.iniciar();
    ultimo().abrir();
    expect(() => r.c.rtaPedir(0)).toThrow();
    expect(() => r.c.rtaPedir(26)).toThrow();
  });

  it("se a conexão cai com o RTA ligado, para sem escrever nada", async () => {
    const { c, lidos } = await conectado();
    c.rtaPedir(5);
    await vi.advanceTimersByTimeAsync(100);
    const s = ultimo();
    s.cair();
    const antes = s.enviados.length;
    await vi.advanceTimersByTimeAsync(500);
    expect(s.enviados.length).toBe(antes);
    expect(lidos.some(([canal]) => canal === 5)).toBe(false); // nenhuma leitura chegou
  });
});

describe("medidor de redução (GR) e o canal selecionado dividido com o RTA", () => {
  const selecoes = () => decodificados(ultimo()).filter((q) => q.tipo === TIPO_ESCRITA).flatMap((q) => q.pares).filter(([id]) => id === ID_CANAL_SELECIONADO).map(([, v]) => v);
  const mesaDiz = (canal: number, gr?: number) =>
    ultimo().receber(quadro(TIPO_CONSULTA, [...(gr === undefined ? [] : [[ID_REDUCAO_GANHO, gr] as [number, number]]), [ID_CANAL_SELECIONADO, canal]]));

  function conectado() {
    const lidos: Array<[number | null, number | null, number | null]> = [];
    const { c } = criar({ aoGr: (canal, gate, comp) => lidos.push([canal, gate, comp]), taxaMaxPorSegundo: 1000 });
    c.iniciar();
    ultimo().abrir();
    c.estado.set(ID_CANAL_SELECIONADO, 7);
    return { c, lidos };
  }

  it("byte alto = gate, byte baixo = compressor", () => {
    expect(reducaoGanho(0x5400)).toEqual({ gate: 84, comp: 0 });
    expect(reducaoGanho(0x0014)).toEqual({ gate: 0, comp: 20 });
  });

  it("lê 0x0034 junto com 0x003A, só vale no canal pedido e devolve o canal de antes", async () => {
    const { c, lidos } = conectado();
    c.grPedir(3);
    await vi.advanceTimersByTimeAsync(250);
    expect(decodificados(ultimo()).some((q) => q.tipo === TIPO_CONSULTA && q.ids.join() === [ID_REDUCAO_GANHO, ID_CANAL_SELECIONADO].join())).toBe(true);
    mesaDiz(7, 0x0a0a); // a mesa ainda não trocou: seria a leitura do canal errado
    expect(lidos).toEqual([]);
    mesaDiz(3, 0x5406);
    expect(lidos).toEqual([[3, 84, 6]]);
    c.grParar();
    await vi.advanceTimersByTimeAsync(20);
    expect(selecoes()).toEqual([3, 7]);
    expect(lidos.at(-1)).toEqual([null, null, null]);
    c.parar();
  });

  it("RTA e GR no mesmo canal: só o último devolve; em outro canal, recusa sem escrever", async () => {
    const { c } = conectado();
    c.rtaPedir(3);
    c.grPedir(3);
    mesaDiz(3);
    expect(() => c.grPedir(5)).toThrow(CanalEmMedicaoError);
    c.rtaParar();
    await vi.advanceTimersByTimeAsync(20);
    expect(selecoes()).toEqual([3]);
    c.grParar();
    await vi.advanceTimersByTimeAsync(20);
    expect(selecoes()).toEqual([3, 7]);
    c.parar();
  });

  it("trocar de canal antes da resposta da mesa ainda devolve o primeiro", async () => {
    const { c } = conectado();
    c.grPedir(3);
    mesaDiz(3);
    c.grParar();
    c.grPedir(4);
    mesaDiz(3); // resposta atrasada
    mesaDiz(4);
    c.grParar();
    await vi.advanceTimersByTimeAsync(20);
    expect(selecoes().at(-1)).toBe(7);
    c.parar();
  });

  it("outro aparelho trocou o canal: não mostra leitura, não briga e não restaura por cima", async () => {
    const { c, lidos } = conectado();
    c.grPedir(3);
    mesaDiz(3, 0x0006);
    mesaDiz(12, 0x0010);
    expect(lidos).toEqual([[3, 0, 6]]);
    expect(() => c.grPedir(3)).toThrow(CanalEmMedicaoError);
    c.grParar();
    await vi.advanceTimersByTimeAsync(20);
    expect(selecoes()).toEqual([3]);
    c.parar();
  });

  it("sem renovar por 5 s para sozinho; se a conexão cai, para sem escrever", async () => {
    const { c, lidos } = conectado();
    c.grPedir(3);
    await vi.advanceTimersByTimeAsync(5300);
    expect(lidos.at(-1)).toEqual([null, null, null]);
    expect(selecoes()).toEqual([3, 7]);
    c.grPedir(3);
    const s = ultimo();
    s.cair();
    const n = s.enviados.length;
    await vi.advanceTimersByTimeAsync(300);
    expect(s.enviados.length).toBe(n);
    c.parar();
  });
});

describe("firmware anterior ao 1.0.3", () => {
  it("o socket diz 'antigo': o cliente guarda e recusa toda escrita, mídia e RTA (nada sai para a mesa)", async () => {
    const { c } = criar();
    c.iniciar();
    ultimo().firmware = "antigo";
    ultimo().abrir();
    expect(c.firmware).toBe("antigo");
    expect(() => c.definir(fader1, 900)).toThrow(FirmwareAntigoError);
    expect(() => c.silenciarTudo()).toThrow(FirmwareAntigoError);
    expect(() => c.enviarMidia("play_pause")).toThrow(FirmwareAntigoError);
    expect(() => c.rtaPedir(1)).toThrow(FirmwareAntigoError);
    expect(() => c.grPedir(1)).toThrow(FirmwareAntigoError);
    await vi.advanceTimersByTimeAsync(1000);
    expect(decodificados(ultimo()).some((x) => x.tipo === TIPO_ESCRITA)).toBe(false);
    c.parar();
  });

  it("socket sem handshake (navegador, simulador) deixa o firmware como não identificado e escreve normalmente", async () => {
    const { c } = criar();
    c.iniciar();
    ultimo().abrir();
    expect(c.firmware).toBeNull();
    c.definir(fader1, 900);
    expect(decodificados(ultimo()).some((x) => x.tipo === TIPO_ESCRITA)).toBe(true);
    c.parar();
  });
});


describe("modelo da mesa no app", () => {
  const escreveu = () => decodificados(ultimo()).some((x) => x.tipo === TIPO_ESCRITA);
  const abrirCom = async (lerModelo: () => Promise<string | null>, ip = "192.168.1.1") => {
    const aoModelo = vi.fn();
    const r = criar({ ip, lerModelo, aoModelo });
    r.c.iniciar();
    ultimo().firmware = "novo";
    ultimo().abrir();
    await vi.advanceTimersByTimeAsync(10);
    return { ...r, aoModelo };
  };

  it("24 E: lê a mesa mas não manda nenhum comando", async () => {
    const { c, aoModelo } = await abrirCom(async () => "AXIOS24E");
    expect(c.motivoSoLeitura).toContain("AXIOS24E");
    expect(aoModelo).toHaveBeenCalled();
    expect(() => c.definir(fader1, 900)).toThrow(/AXIOS24E/);
    expect(() => c.silenciarTudo()).toThrow(/AXIOS24E/);
    expect(() => c.enviarMidia("play_pause")).toThrow(/AXIOS24E/);
    expect(() => c.rtaPedir(1)).toThrow(/AXIOS24E/);
    expect(() => c.grPedir(1)).toThrow(/AXIOS24E/);
    await vi.advanceTimersByTimeAsync(500);
    expect(escreveu()).toBe(false);
    expect(decodificados(ultimo()).some((x) => x.tipo === TIPO_CONSULTA)).toBe(true);
    c.parar();
  });
  it("24 S: escreve normalmente", async () => {
    const { c } = await abrirCom(async () => "AXIOS24S");
    expect(c.motivoSoLeitura).toBeNull();
    c.definir(fader1, 900);
    expect(escreveu()).toBe(true);
    c.parar();
  });
  it("enquanto confere o modelo, segura a escrita", async () => {
    let responder: (m: string | null) => void = () => undefined;
    const { c } = await abrirCom(() => new Promise((r) => (responder = r)));
    expect(() => c.definir(fader1, 900)).toThrow(/Conferindo o modelo/);
    responder("AXIOS24S");
    await vi.advanceTimersByTimeAsync(1);
    expect(() => c.definir(fader1, 900)).not.toThrow();
    c.parar();
  });
  it("página muda: tenta de novo, usa o endereço de fábrica e, sem pista, não bloqueia (igual ao PC)", async () => {
    const ler = vi.fn(async () => null);
    const e = await abrirCom(ler, "172.14.51.1");
    expect(ler).toHaveBeenCalledTimes(2);
    expect(e.c.motivoSoLeitura).toContain("AXIOS24E");
    e.c.parar();
    const cabo = await abrirCom(async () => null);
    expect(cabo.c.motivoSoLeitura).toBeNull();
    cabo.c.parar();
  });
  it("erro ao ler a página não trava o app", async () => {
    const { c } = await abrirCom(async () => Promise.reject(new Error("x")));
    expect(() => c.definir(fader1, 900)).not.toThrow();
    c.parar();
  });
  const rota = ids.roteamento as { entrada: number[]; saida: number[] };
  /** A mesa responde a tudo o que a trava confere: canais 1..n nas rotas, faders e mutes em valores possíveis. */
  const lerMapa = (mud: Record<number, number> = {}) => {
    const pares = new Map<number, number>();
    rota.entrada.forEach((id, i) => pares.set(id, i + 1));
    rota.saida.forEach((id, i) => pares.set(id, i + 1));
    const canal = ids.canal as Record<string, number[]>;
    for (const id of canal.fader!) pares.set(id, 1000);
    for (const id of canal.mute!) pares.set(id, 1);
    for (const [id, v] of Object.entries(mud)) pares.set(Number(id), v);
    const lista = [...pares];
    for (let i = 0; i < lista.length; i += 30) ultimo().receber(quadro(TIPO_CONSULTA, lista.slice(i, i + 30)));
  };
  it("o administrador libera a 24 E depois que a leitura bate com o mapa do app", async () => {
    const { c } = await abrirCom(async () => "AXIOS24E");
    lerMapa();
    c.liberarModelo();
    expect(c.motivoSoLeitura).toBeNull();
    c.definir(fader1, 900);
    expect(escreveu()).toBe(true);
    c.parar();
  });
  it("não libera antes de ler, nem se a mesa responde valores impossíveis para o mapa do app", async () => {
    const { c } = await abrirCom(async () => "AXIOS24E");
    expect(() => c.liberarModelo()).toThrow(/Ainda estou lendo/);
    lerMapa({ [rota.entrada[2]!]: 20000 });
    expect(() => c.liberarModelo()).toThrow(/não batem/);
    expect(c.motivoSoLeitura).toContain("AXIOS24E");
    expect(() => c.definir(fader1, 900)).toThrow(/AXIOS24E/);
    expect(escreveu()).toBe(false);
    c.parar();
  });
  it("a liberação sobrevive a uma queda, mas não vale para outra mesa", async () => {
    const { c } = await abrirCom(async () => "AXIOS24E");
    lerMapa();
    c.liberarModelo();
    ultimo().cair(1006);
    await vi.advanceTimersByTimeAsync(1100);
    ultimo().abrir();
    await vi.advanceTimersByTimeAsync(5);
    expect(c.motivoSoLeitura).toBeNull();
    c.reconectarEm("192.168.0.101");
    ultimo().abrir();
    await vi.advanceTimersByTimeAsync(5);
    expect(c.motivoSoLeitura).toContain("AXIOS24E");
    c.parar();
  });
  it("resposta atrasada de uma conexão que já caiu não vale para a nova", async () => {
    const respostas: Array<(m: string | null) => void> = [];
    const { c } = await abrirCom(() => new Promise((r) => respostas.push(r)));
    ultimo().cair(1006);
    await vi.advanceTimersByTimeAsync(1100);
    ultimo().abrir();
    respostas[0]!("AXIOS24E");
    await vi.advanceTimersByTimeAsync(1);
    expect(() => c.definir(fader1, 900)).toThrow(/Conferindo/);
    respostas[1]!("AXIOS24S");
    await vi.advanceTimersByTimeAsync(1);
    expect(c.motivoSoLeitura).toBeNull();
    c.parar();
  });
});
