import { afterEach, describe, expect, it, vi } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { SocketMesa } from "./cliente";
import { MotorDuonn, type CarregadorBlobs } from "./motorDuonn";
import { ClienteMesaDireta, MOTIVO_MOTOR_AUSENTE, MOTIVO_SEM_CONFIRMACAO, motivoDoFechamento } from "./cliente";
import { SocketComHandshake } from "./socketHandshake";
import { deBase64, paraBase64, origemDaMesa } from "./socketNativo";

// O vitest roda dentro de painel/frontend; os arquivos do fabricante ficam fora do git, na raiz do projeto.
const PASTA = `${resolve(process.cwd(), "../../software-original/oraculo_wasm").replace(/\\/g, "/")}/`;
const temBlobs = existsSync(`${PASTA}blob13.out`);
const carregar: CarregadorBlobs = async () =>
  Array.from({ length: 14 }, (_, i) => new Uint8Array(readFileSync(`${PASTA}blob${i}.out`)));

// Desafio 0xA1 e confirmação 0xA3 capturados na mesa real com firmware 1.0.3.
const DESAFIO = "8026a10200006eefabedf64b4d1ae4573c98ae9304d568aaf376c73e128c3ec1a4e4fb1fd4b4f67f";
const CONFIRMA = "8005a302029155";
const hex = (h: string) => Uint8Array.from(h.match(/../g)!.map((x) => parseInt(x, 16)));

class SocketBrutoFalso implements SocketMesa {
  binaryType = "arraybuffer";
  readyState = 0;
  onopen: ((e: unknown) => void) | null = null;
  onmessage: ((e: { data: ArrayBuffer | string }) => void) | null = null;
  onclose: ((e: unknown) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  enviados: Uint8Array[] = [];
  fechado = false;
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
  chega(q: Uint8Array) {
    this.onmessage?.({ data: q.buffer.slice(q.byteOffset, q.byteOffset + q.byteLength) as ArrayBuffer });
  }
}

const esperar = async (cond: () => boolean, ms = 3000) => {
  const t0 = Date.now();
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error("tempo esgotado");
    await new Promise((r) => setTimeout(r, 10));
  }
};

describe("ponte nativa (base64 e Origin)", () => {
  it("base64 ida e volta", () => {
    const b = Uint8Array.from({ length: 300 }, (_, i) => i % 256);
    expect(deBase64(paraBase64(b))).toEqual(b);
  });
  it("Origin é o endereço da mesa, sem porta", () => {
    expect(origemDaMesa("ws://192.168.1.1:8088/")).toBe("http://192.168.1.1");
  });
});

describe.skipIf(!temBlobs)("handshake do firmware 1.0.3 com o WASM oficial", () => {
  afterEach(() => MotorDuonn.esquecerCache());

  it("o motor responde ao desafio com um 0xA2", async () => {
    const motor = await MotorDuonn.criar(carregar);
    const saida: Uint8Array[] = [];
    motor.aoEnviar = (q) => saida.push(q);
    motor.abrir();
    motor.receber(hex(DESAFIO));
    motor.passo();
    motor.fechar();
    expect(saida.some((q) => q[2] === 0xa2)).toBe(true);
  });

  it("só abre depois do 0xA3 e esconde o handshake do cliente", async () => {
    const bruto = new SocketBrutoFalso();
    const s = new SocketComHandshake({ carregarBlobs: carregar, criarBruto: () => bruto });
    const aberto = vi.fn();
    const recebidos: number[] = [];
    s.onopen = aberto;
    s.onmessage = (e) => recebidos.push(new Uint8Array(e.data as ArrayBuffer)[2]!);
    await esperar(() => s["bruto"] !== null);
    bruto.abrir();
    bruto.chega(hex(DESAFIO));
    await esperar(() => bruto.enviados.some((q) => q[2] === 0xa2));
    expect(aberto).not.toHaveBeenCalled();
    bruto.chega(hex(CONFIRMA));
    expect(aberto).not.toHaveBeenCalled(); // espera o primeiro quadro do motor (a mesa real fecha 1008 se falarmos antes)
    bruto.chega(hex("801ca70235cb4d64af18d1ec5f6912d734ce08a5505e5e146bb5eb3d784f"));
    await esperar(() => aberto.mock.calls.length === 1, 4000);
    bruto.chega(hex("800706000000007f13"));
    expect(recebidos).toEqual([0x06]);
    s.close();
    expect(bruto.fechado).toBe(true);
  });

  it("firmware antigo (sem desafio) abre depois da espera, diz 'antigo' e o motor não manda nada à mesa", async () => {
    const bruto = new SocketBrutoFalso();
    const s = new SocketComHandshake({ carregarBlobs: carregar, criarBruto: () => bruto, esperaDesafioMs: 50 });
    const aberto = vi.fn();
    s.onopen = aberto;
    await esperar(() => s["bruto"] !== null);
    bruto.abrir();
    await esperar(() => aberto.mock.calls.length > 0);
    expect(s.firmware).toBe("antigo");
    // O motor da Duonn grava a trava do player (0x0CE5 no mapa do 1.0.3) ao conectar: numa mesa antiga isso é outro ajuste.
    s["motor"]!.passo();
    await new Promise((r) => setTimeout(r, 100));
    expect(bruto.enviados).toEqual([]);
    s.close();
  });

  it("com o desafio, diz 'novo' e o que o motor tentou mandar antes sai na ordem, antes da resposta 0xA2", async () => {
    const bruto = new SocketBrutoFalso();
    const s = new SocketComHandshake({ carregarBlobs: carregar, criarBruto: () => bruto });
    await esperar(() => s["bruto"] !== null);
    bruto.abrir();
    s["motor"]!.aoEnviar!(hex("8007030ce50001180c")); // o motor tentou falar antes do desafio
    expect(bruto.enviados).toEqual([]);
    bruto.chega(hex(DESAFIO));
    await esperar(() => bruto.enviados.some((q) => q[2] === 0xa2));
    expect(bruto.enviados[0]![2]).toBe(0x03);
    bruto.chega(hex(CONFIRMA));
    bruto.chega(hex("801ca70235cb4d64af18d1ec5f6912d734ce08a5505e5e146bb5eb3d784f"));
    await esperar(() => s.readyState === 1, 4000);
    expect(s.firmware).toBe("novo");
    s.close();
  });
});

describe("falhas", () => {
  afterEach(() => MotorDuonn.esquecerCache());

  it("sem os arquivos do motor, fecha com 4001 e texto claro em vez de ficar pendurado", async () => {
    MotorDuonn.esquecerCache();
    const s = new SocketComHandshake({
      criarBruto: () => new SocketBrutoFalso(),
      carregarBlobs: async () => {
        throw new Error("faltam arquivos");
      },
    });
    const fechou = vi.fn();
    s.onclose = fechou;
    await esperar(() => fechou.mock.calls.length > 0);
    const codigo = (fechou.mock.calls[0]![0] as { code: number }).code;
    expect(codigo).toBe(4001);
    expect(motivoDoFechamento(codigo)).toBe(MOTIVO_MOTOR_AUSENTE);
  });

  it("criarBruto que lança vira onclose 1006", async () => {
    const s = new SocketComHandshake({
      carregarBlobs: async () => [],
      criarBruto: () => {
        throw new Error("sem ponte");
      },
    });
    const fechou = vi.fn();
    s.onclose = fechou;
    await esperar(() => fechou.mock.calls.length > 0);
    expect(fechou).toHaveBeenCalledTimes(1);
  });

  it("close() antes do motor ficar pronto não abre a conexão", async () => {
    const criar = vi.fn(() => new SocketBrutoFalso());
    const s = new SocketComHandshake({ carregarBlobs: async () => new Promise<Uint8Array[]>(() => {}), criarBruto: criar });
    s.close();
    await new Promise((r) => setTimeout(r, 50));
    expect(criar).not.toHaveBeenCalled();
  });
});

describe.skipIf(!temBlobs)("falhas com o motor real", () => {
  afterEach(() => MotorDuonn.esquecerCache());

  it("mesa que não confirma: fecha uma única vez com 4002", async () => {
    const bruto = new SocketBrutoFalso();
    const s = new SocketComHandshake({ carregarBlobs: carregar, criarBruto: () => bruto, esperaConfirmacaoMs: 200 });
    const fechou = vi.fn();
    s.onclose = fechou;
    await esperar(() => s["bruto"] !== null);
    bruto.abrir();
    bruto.chega(hex(DESAFIO));
    await esperar(() => fechou.mock.calls.length > 0);
    await new Promise((r) => setTimeout(r, 300));
    expect(fechou).toHaveBeenCalledTimes(1);
    const codigo = (fechou.mock.calls[0]![0] as { code: number }).code;
    expect(motivoDoFechamento(codigo)).toBe(MOTIVO_SEM_CONFIRMACAO);
  });

  it("quadros lixo não derrubam o motor", async () => {
    const m = await MotorDuonn.criar(carregar);
    m.abrir();
    expect(() => {
      m.receber(hex("80"));
      m.receber(hex("8003a7"));
      m.receber(new Uint8Array(70000));
    }).not.toThrow();
    m.fechar();
  });

  it("1008 durante o handshake chega à pessoa como 'mesa ocupada'", async () => {
    const conexoes: Array<[boolean, string | null | undefined]> = [];
    let bruto!: SocketBrutoFalso;
    const c = new ClienteMesaDireta({
      ip: "1.2.3.4",
      reconexaoInicialMs: 60000,
      criarSocket: () => new SocketComHandshake({ carregarBlobs: carregar, criarBruto: () => (bruto = new SocketBrutoFalso()) }),
      aoConexao: (x, m) => conexoes.push([x, m]),
    });
    c.iniciar();
    await esperar(() => !!bruto);
    bruto.abrir();
    bruto.chega(hex(DESAFIO));
    bruto.onclose?.({ code: 1008 });
    expect(conexoes).toHaveLength(1);
    expect(conexoes[0]![1]).toContain("outro aparelho");
    c.parar();
  });
});
