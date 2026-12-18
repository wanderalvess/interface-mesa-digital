// Motor do firmware 1.0.3+: roda o WebAssembly OFICIAL da Duonn (extraído da página da própria mesa) só para
// fazer o handshake (0xA1 → 0xA2 → 0xA3) e responder ao keepalive (0xA7). Não desenha nada nem mexe na mesa:
// é o mesmo que ferramentas/sidecar_handshake.mjs faz no PC, agora dentro do app.
// Os arquivos do fabricante (public/duonn/blobN.bin) NÃO vão para o git: ver scripts/copiar_duonn.mjs.

export const TIPOS_HANDSHAKE: ReadonlySet<number> = new Set([0xa1, 0xa2, 0xa3, 0xa7, 0xa9]);
export const TIPO_DESAFIO = 0xa1;
export const TIPO_CONFIRMA = 0xa3;
export const INTERVALO_PASSO_MS = 200;

const SIPHASH_KEY_OFFSET = 0x1072280;
const SIPHASH_CTR_OFFSET = 0x1072290;
const MASK64 = 0xFFFF_FFFF_FFFF_FFFFn;

function rotl(x: bigint, b: bigint): bigint {
  return ((x << b) | (x >> (64n - b))) & MASK64;
}

function sipHash24(key: DataView, keyOff: number, msg: Uint8Array): Uint8Array {
  const k0 = key.getBigUint64(keyOff, true);
  const k1 = key.getBigUint64(keyOff + 8, true);
  let v0 = k0 ^ 0x736f6d6570736575n;
  let v1 = k1 ^ 0x646f72616e646f6dn;
  let v2 = k0 ^ 0x6c7967656e657261n;
  let v3 = k1 ^ 0x7465646279746573n;
  const len = msg.length;
  const blocks = (len >> 3);
  const msgDv = new DataView(msg.buffer, msg.byteOffset, msg.byteLength);
  const sipRound = () => {
    v0 = (v0 + v1) & MASK64; v1 = rotl(v1, 13n); v1 ^= v0; v0 = rotl(v0, 32n);
    v2 = (v2 + v3) & MASK64; v3 = rotl(v3, 16n); v3 ^= v2;
    v0 = (v0 + v3) & MASK64; v3 = rotl(v3, 21n); v3 ^= v0;
    v2 = (v2 + v1) & MASK64; v1 = rotl(v1, 17n); v1 ^= v2; v2 = rotl(v2, 32n);
  };
  for (let i = 0; i < blocks; i++) {
    const m = msgDv.getBigUint64(i * 8, true);
    v3 ^= m; sipRound(); sipRound(); v0 ^= m;
  }
  let last = BigInt(len & 0xff) << 56n;
  const rem = len & 7;
  const off = blocks * 8;
  for (let i = rem - 1; i >= 0; i--) last |= BigInt(msg[off + i]!) << BigInt(i * 8);
  v3 ^= last; sipRound(); sipRound(); v0 ^= last;
  v2 ^= 0xffn; sipRound(); sipRound(); sipRound(); sipRound();
  const result = v0 ^ v1 ^ v2 ^ v3;
  const buf = new Uint8Array(8);
  new DataView(buf.buffer).setBigUint64(0, result, true);
  return buf;
}
/** Códigos de fechamento nossos (faixa 4000+ é livre para aplicativo): o ClienteMesaDireta os traduz em texto. */
export const CODIGO_MOTOR_AUSENTE = 4001;
export const CODIGO_SEM_CONFIRMACAO = 4002;
/** O aquecimento do próximo motor espera a conexão assentar: iniciar o WASM trava a tela por um instante no celular. */
const ESPERA_AQUECER_MS = 3000;

const NOMES_VFS = [
  "font/AlibabaPuHuiTi-2-55-Regular_6k.ttf",
  "res/common/img_slider_normal.png",
  "res/media/img_bluetooth.png",
  "res/media/img_coaxial.png",
  "res/media/img_disc_body.png",
  "res/media/img_disc_mask.png",
  "res/media/img_disc_tonearm.png",
  "res/media/img_optical.png",
  "res/media/png_icon_next_song.png",
  "res/media/png_icon_pause.png",
  "res/media/png_icon_play.png",
  "res/media/png_icon_prev_song.png",
  "res/logo.png",
];
const ARQUIVO_WASM = 13;
const ENOENT = 44;
const EBADF = 8;
const ENOSYS = 52;

/** Entrega os 14 arquivos blob0..blob13 (13 recursos + o módulo WASM). */
export type CarregadorBlobs = () => Promise<Uint8Array[]>;

interface ExportsWasm {
  memory: WebAssembly.Memory;
  _initialize?: () => void;
  web_inicia(largura: number, altura: number): void;
  web_vivo?: () => void;
  web_passo?: () => void;
  web_rx(): number;
  web_rx_cap(): number;
  web_recebe(n: number): void;
}

let aquecido: Promise<MotorDuonn> | null = null;
let aquecendo: ReturnType<typeof setTimeout> | null = null;
let moduloEmCache: Promise<{ modulo: WebAssembly.Module; vfs: Record<string, Uint8Array> }> | null = null;

async function prepararModulo(carregar: CarregadorBlobs) {
  const blobs = await carregar();
  if (blobs.length <= ARQUIVO_WASM) throw new Error("Arquivos do motor Duonn incompletos");
  const vfs: Record<string, Uint8Array> = {};
  NOMES_VFS.forEach((nome, i) => {
    vfs[nome] = blobs[i]!;
  });
  const modulo = await WebAssembly.compile(blobs[ARQUIVO_WASM]! as BufferSource);
  return { modulo, vfs };
}

/** Uma instância por conexão: o mesmo caminho do primeiro contato, que é o que foi provado na mesa real. */
export class MotorDuonn {
  private ex!: ExportsWasm;
  private mem!: WebAssembly.Memory;
  private aberta = false;
  private geracao = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private readonly decodificador = new TextDecoder();

  /** Chamado com cada quadro que o motor quer mandar à mesa. */
  aoEnviar: ((quadro: Uint8Array) => void) | null = null;

  private constructor(
    private readonly modulo: WebAssembly.Module,
    private readonly vfs: Record<string, Uint8Array>,
  ) {}

  static async criar(carregar: CarregadorBlobs): Promise<MotorDuonn> {
    moduloEmCache ??= prepararModulo(carregar);
    let preparado;
    try {
      preparado = await moduloEmCache;
    } catch (e) {
      moduloEmCache = null;
      throw e;
    }
    const motor = new MotorDuonn(preparado.modulo, preparado.vfs);
    await motor.instanciar();
    return motor;
  }

  /**
   * Entrega um motor pronto e já deixa outro sendo preparado para a próxima conexão: iniciar o WASM leva alguns
   * segundos num celular, e a mesa não espera esse tempo depois de abrir a conexão.
   */
  static obter(carregar: CarregadorBlobs): Promise<MotorDuonn> {
    const este = aquecido ?? MotorDuonn.criar(carregar);
    aquecido = null;
    este.then(
      () => {
        if (aquecendo) return;
        aquecendo = setTimeout(() => {
          aquecendo = null;
          if (aquecido) return;
          const novo = MotorDuonn.criar(carregar);
          aquecido = novo;
          novo.catch(() => {
            if (aquecido === novo) aquecido = null;
          });
        }, ESPERA_AQUECER_MS);
      },
      () => {},
    );
    return este;
  }

  /** Só para teste: esquece o módulo compilado e o motor aquecido. */
  static esquecerCache(): void {
    moduloEmCache = null;
    aquecido?.then((m) => m.fechar()).catch(() => {});
    aquecido = null;
    if (aquecendo) clearTimeout(aquecendo);
    aquecendo = null;
  }

  private u8 = () => new Uint8Array(this.mem.buffer);
  private dv = () => new DataView(this.mem.buffer);
  private texto = (p: number, n: number) => this.decodificador.decode(this.u8().subarray(p, p + n));

  private async instanciar(): Promise<void> {
    const abertos = new Map<number, { d: Uint8Array; pos: number }>();
    let proxFd = 4;
    const vfs = this.vfs;

    const env: Record<string, (...a: number[]) => number | void> = {
      js_envia: (p, n) => {
        this.aoEnviar?.(this.u8().slice(p, p + n));
      },
      js_agora: () => performance.now(),
      js_sujo: () => {},
      js_tela_cheia: () => {},
      js_pronto: () => (this.aberta ? 1 : 0),
      js_geracao: () => this.geracao,
      js_recarrega: () => {},
      js_idioma_le: () => 0,
      js_idioma_grava: () => {},
      js_texto_abre: () => {},
      js_texto_le: () => 0,
      js_baixa: () => {},
      js_escolhe: () => {},
      js_texto_fecha: () => {},
    };

    const zerar = (p: number) => {
      const d = this.dv();
      for (let i = 0; i < 64; i += 4) d.setUint32(p + i, 0, true);
    };
    const wasi: Record<string, (...a: never[]) => number | void> = {
      args_sizes_get: ((a: number, b: number) => {
        this.dv().setUint32(a, 0, true);
        this.dv().setUint32(b, 0, true);
        return 0;
      }) as never,
      args_get: (() => 0) as never,
      environ_sizes_get: ((a: number, b: number) => {
        this.dv().setUint32(a, 0, true);
        this.dv().setUint32(b, 0, true);
        return 0;
      }) as never,
      environ_get: (() => 0) as never,
      clock_time_get: ((_i: number, _p: number, q: number) => {
        this.dv().setBigUint64(q, BigInt(Math.round(performance.now() * 1e6)), true);
        return 0;
      }) as never,
      clock_res_get: ((_i: number, p: number) => {
        this.dv().setBigUint64(p, 1000n, true);
        return 0;
      }) as never,
      random_get: ((p: number, n: number) => {
        crypto.getRandomValues(this.u8().subarray(p, p + n));
        return 0;
      }) as never,
      proc_exit: (() => {
        throw new Error("exit");
      }) as never,
      sched_yield: (() => 0) as never,
      fd_prestat_get: ((fd: number, p: number) => {
        if (fd !== 3) return EBADF;
        this.dv().setUint8(p, 0);
        this.dv().setUint32(p + 4, 1, true);
        return 0;
      }) as never,
      fd_prestat_dir_name: ((fd: number, p: number) => {
        if (fd !== 3) return EBADF;
        this.u8()[p] = 46;
        return 0;
      }) as never,
      fd_fdstat_get: ((fd: number, p: number) => {
        const d = this.dv();
        d.setUint8(p, fd === 3 ? 3 : fd < 3 ? 2 : 4);
        d.setUint16(p + 2, 0, true);
        d.setBigUint64(p + 8, 0xffffffffn, true);
        d.setBigUint64(p + 16, 0xffffffffn, true);
        return 0;
      }) as never,
      fd_fdstat_set_flags: (() => 0) as never,
      path_open: ((_a: number, _b: number, p: number, n: number, _o: number, _r: number, _i: number, _f: number, pfd: number) => {
        const nome = this.texto(p, n).replace(/^\.\//, "");
        if (!(nome in vfs)) return ENOENT;
        const fd = proxFd++;
        abertos.set(fd, { d: vfs[nome]!, pos: 0 });
        this.dv().setUint32(pfd, fd, true);
        return 0;
      }) as never,
      fd_close: ((fd: number) => {
        abertos.delete(fd);
        return 0;
      }) as never,
      fd_readdir: (() => ENOSYS) as never,
      fd_pread: (() => ENOSYS) as never,
      fd_read: ((fd: number, iov: number, k: number, pn: number) => {
        const f = abertos.get(fd);
        if (!f) return EBADF;
        let total = 0;
        const d = this.dv();
        for (let i = 0; i < k; i++) {
          const b = d.getUint32(iov + 8 * i, true);
          const l = d.getUint32(iov + 8 * i + 4, true);
          const pa = f.d.subarray(f.pos, f.pos + l);
          this.u8().set(pa, b);
          f.pos += pa.length;
          total += pa.length;
          if (pa.length < l) break;
        }
        d.setUint32(pn, total, true);
        return 0;
      }) as never,
      fd_seek: ((fd: number, off: bigint, wh: number, pr: number) => {
        const f = abertos.get(fd);
        if (!f) return EBADF;
        const o2 = Number(off);
        f.pos = wh === 0 ? o2 : wh === 1 ? f.pos + o2 : f.d.length + o2;
        if (f.pos < 0) f.pos = 0;
        this.dv().setBigUint64(pr, BigInt(f.pos), true);
        return 0;
      }) as never,
      fd_tell: ((fd: number, pr: number) => {
        const f = abertos.get(fd);
        if (!f) return EBADF;
        this.dv().setBigUint64(pr, BigInt(f.pos), true);
        return 0;
      }) as never,
      fd_filestat_get: ((fd: number, p: number) => {
        const f = abertos.get(fd);
        if (!f) return EBADF;
        zerar(p);
        this.dv().setUint8(p + 16, 4);
        this.dv().setBigUint64(p + 32, BigInt(f.d.length), true);
        return 0;
      }) as never,
      path_filestat_get: ((_a: number, _b: number, p: number, n: number, ps: number) => {
        const nome = this.texto(p, n).replace(/^\.\//, "");
        if (!(nome in vfs)) return ENOENT;
        zerar(ps);
        this.dv().setUint8(ps + 16, 4);
        this.dv().setBigUint64(ps + 32, BigInt(vfs[nome]!.length), true);
        return 0;
      }) as never,
      fd_write: ((_fd: number, iov: number, k: number, pn: number) => {
        let total = 0;
        const d = this.dv();
        for (let i = 0; i < k; i++) total += d.getUint32(iov + 8 * i + 4, true);
        d.setUint32(pn, total, true);
        return 0;
      }) as never,
    };

    const imports: WebAssembly.Imports = { env: {}, wasi_snapshot_preview1: {} };
    for (const i of WebAssembly.Module.imports(this.modulo)) {
      if (i.kind !== "function") continue;
      const origem = i.module === "env" ? env : wasi;
      (imports[i.module] ??= {})[i.name] = (origem[i.name] as WebAssembly.ImportValue | undefined) ?? (() => ENOSYS);
    }
    const inst = await WebAssembly.instantiate(this.modulo, imports);
    this.ex = inst.exports as unknown as ExportsWasm;
    this.mem = this.ex.memory;
    this.ex._initialize?.();
    this.ex.web_inicia(1280, 600);
  }

  /** A conexão com a mesa abriu: liga o relógio do motor (gera o keepalive). */
  abrir(): void {
    this.aberta = true;
    this.geracao += 1;
    this.parar();
    this.timer = setInterval(() => this.passo(), INTERVALO_PASSO_MS);
  }

  /** Um tique do motor (o timer chama a cada 200 ms; público para teste). */
  passo(): void {
    try {
      this.ex.web_vivo?.();
      this.ex.web_passo?.();
    } catch {
      /* um tique ruim não derruba a conexão */
    }
  }

  receber(quadro: Uint8Array): void {
    try {
      if (quadro.length > this.ex.web_rx_cap()) return;
      this.u8().set(quadro, this.ex.web_rx());
      this.ex.web_recebe(quadro.length);
    } catch {
      /* um quadro que o motor não digere não pode derrubar a conexão: a mesa decide se continua */
    }
  }

  parar(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  fechar(): void {
    this.aberta = false;
    this.parar();
  }

  assinarQuadro(frame: Uint8Array): Uint8Array {
    const dv = this.dv();
    const key0 = dv.getBigUint64(SIPHASH_KEY_OFFSET, true);
    if (key0 === 0n && dv.getBigUint64(SIPHASH_KEY_OFFSET + 8, true) === 0n) {
      return frame;
    }
    const ctr = dv.getUint32(SIPHASH_CTR_OFFSET, true) + 1;
    dv.setUint32(SIPHASH_CTR_OFFSET, ctr, true);
    const msg = new Uint8Array(4 + frame.length);
    new DataView(msg.buffer).setUint32(0, ctr, false);
    msg.set(frame, 4);
    const tag = sipHash24(dv, SIPHASH_KEY_OFFSET, msg);
    const out = new Uint8Array(frame.length + 12);
    out.set(frame);
    new DataView(out.buffer).setUint32(frame.length, ctr, false);
    out.set(tag, frame.length + 4);
    return out;
  }
}
