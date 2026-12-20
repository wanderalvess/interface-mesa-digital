#!/usr/bin/env node
// Sidecar: proxy WebSocket com handshake e keepalive do firmware 1.0.3+.
// Conecta na mesa, roda o WASM oficial para o handshake (0xA1→0xA2) e keepalive (0xA7),
// e abre um servidor WS local para o painel Python enviar/receber quadros normais.
//
// Uso: node sidecar_handshake.mjs <ip_mesa> <porta_mesa> [porta_local=0 (livre)]
//
// Vida curta, UMA conexão com a mesa: o painel Python sobe um sidecar por conexão e, quando a mesa fecha, o sidecar
// repassa o código de fechamento ao Python e sai (quem faz a espera/backoff é o Python; o sidecar nunca reconecta).
// Também sai sozinho se o stdin fechar (Python morreu). O estado sai em linhas no stdout:
//   FIRMWARE novo|antigo  logo antes do PRONTO: a mesa pediu o handshake (firmware 1.0.3 ou mais novo) ou não (anterior)
//   PRONTO <porta>        handshake feito: o Python já pode conectar em ws://127.0.0.1:<porta>/
//   FECHOU <codigo>       a mesa fechou a conexão (antes ou depois do PRONTO)
//   ERRO <motivo>         sem-conexao | sem-confirmacao | blobs | python-nao-veio
// Os blobs do WASM ficam em software-original/oraculo_wasm/ (código do fabricante, fora do git).
import fs from 'fs';
import http from 'http';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import pkg from './node_modules/ws/index.js';
const { WebSocket, WebSocketServer } = pkg;

const __d = dirname(fileURLToPath(import.meta.url));
const blobDir = join(__d, '..', 'software-original', 'oraculo_wasm');
const P = (f) => join(blobDir, f);

const IP_MESA = process.argv[2] || '192.168.1.1';
const PORTA_MESA = parseInt(process.argv[3] || '8088');
const PORTA_LOCAL = parseInt(process.argv[4] || '0');

// Tipos de handshake/keepalive que o WASM gerencia (não repassa para o Python)
const TIPOS_HANDSHAKE = new Set([0xA1, 0xA2, 0xA3, 0xA7, 0xA9]);

// Offset da chave SipHash-2-4 e do contador na memória do WASM (derivados pelo handshake Ed25519)
const SIPHASH_KEY_OFFSET = 0x1072280;
const SIPHASH_CTR_OFFSET = 0x1072290;

// SipHash-2-4: chave 16 bytes → tag 8 bytes (LE)
function sipHash24(key16, msg) {
  const k0 = key16.readBigUInt64LE(0);
  const k1 = key16.readBigUInt64LE(8);
  let v0 = k0 ^ 0x736f6d6570736575n;
  let v1 = k1 ^ 0x646f72616e646f6dn;
  let v2 = k0 ^ 0x6c7967656e657261n;
  let v3 = k1 ^ 0x7465646279746573n;
  const len = msg.length;
  const blocks = Math.floor(len / 8);
  const rotl = (x, b) => ((x << b) | (x >> (64n - b))) & 0xFFFFFFFFFFFFFFFFn;
  const sipRound = () => {
    v0 = (v0 + v1) & 0xFFFFFFFFFFFFFFFFn; v1 = rotl(v1, 13n); v1 ^= v0; v0 = rotl(v0, 32n);
    v2 = (v2 + v3) & 0xFFFFFFFFFFFFFFFFn; v3 = rotl(v3, 16n); v3 ^= v2;
    v0 = (v0 + v3) & 0xFFFFFFFFFFFFFFFFn; v3 = rotl(v3, 21n); v3 ^= v0;
    v2 = (v2 + v1) & 0xFFFFFFFFFFFFFFFFn; v1 = rotl(v1, 17n); v1 ^= v2; v2 = rotl(v2, 32n);
  };
  for (let i = 0; i < blocks; i++) {
    const m = msg.readBigUInt64LE(i * 8);
    v3 ^= m; sipRound(); sipRound(); v0 ^= m;
  }
  let last = BigInt(len & 0xff) << 56n;
  const rem = len % 8; const offset = blocks * 8;
  for (let i = rem - 1; i >= 0; i--) last |= BigInt(msg[offset + i]) << BigInt(i * 8);
  v3 ^= last; sipRound(); sipRound(); v0 ^= last;
  v2 ^= 0xffn; sipRound(); sipRound(); sipRound(); sipRound();
  const result = v0 ^ v1 ^ v2 ^ v3;
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64LE(result);
  return buf;
}

let chaveSipHash = null;

function lerChaveSipHash() {
  if (!mem) return null;
  const bytes = new Uint8Array(mem.buffer);
  const key = Buffer.from(bytes.slice(SIPHASH_KEY_OFFSET, SIPHASH_KEY_OFFSET + 16));
  if (key.every(b => b === 0)) return null;
  return key;
}

function lerContador() {
  if (!mem) return 0;
  return new DataView(mem.buffer).getUint32(SIPHASH_CTR_OFFSET, true);
}

function gravarContador(val) {
  if (!mem) return;
  new DataView(mem.buffer).setUint32(SIPHASH_CTR_OFFSET, val, true);
}

function assinarQuadro(frame) {
  if (!chaveSipHash) return frame;
  const ctr = lerContador() + 1;
  gravarContador(ctr);
  const ctrBuf = Buffer.alloc(4);
  ctrBuf.writeUInt32BE(ctr);
  const msg = Buffer.concat([ctrBuf, frame]);
  const tag = sipHash24(chaveSipHash, msg);
  return Buffer.concat([frame, ctrBuf, tag]);
}

function log(msg) { process.stderr.write(`[sidecar] ${msg}\n`); }
function linha(msg) { process.stdout.write(msg + '\n'); }
let saindo = false;
function sair(codigo) {
  if (saindo) return;
  saindo = true;
  try { if (timer) clearInterval(timer); } catch (e) {}
  try { if (wsMesa) wsMesa.close(); } catch (e) {}
  setTimeout(() => process.exit(codigo), 1500).unref();
  process.stdout.write('', () => process.exit(codigo));
}
function codigoValido(c) { return c >= 1000 && c <= 4999 && ![1004, 1005, 1006, 1015].includes(c); }

// ============================================================================
// WASM: motor do firmware oficial rodando headless
// ============================================================================
if (!fs.existsSync(P('blob13.out'))) {
  log('ERRO: blobs do WASM não encontrados em ' + blobDir);
  linha('ERRO blobs');
  process.stdout.write('', () => process.exit(2));
  await new Promise(() => {});
}
const vfsNames = [
  "font/AlibabaPuHuiTi-2-55-Regular_6k.ttf",
  "res/common/img_slider_normal.png", "res/media/img_bluetooth.png",
  "res/media/img_coaxial.png", "res/media/img_disc_body.png",
  "res/media/img_disc_mask.png", "res/media/img_disc_tonearm.png",
  "res/media/img_optical.png", "res/media/png_icon_next_song.png",
  "res/media/png_icon_pause.png", "res/media/png_icon_play.png",
  "res/media/png_icon_prev_song.png", "res/logo.png"
];
const vfs = {};
vfsNames.forEach((n, i) => { vfs[n] = new Uint8Array(fs.readFileSync(P('blob' + i + '.out'))); });

let mem = null, ex = null;
const u8 = () => new Uint8Array(mem.buffer);
const dv = () => new DataView(mem.buffer);
const dec = new TextDecoder();
const str = (p, n) => dec.decode(u8().subarray(p, p + n));
const abertos = new Map();
let proxFd = 4;
const ENOENT = 44, EBADF = 8, ENOSYS = 52;

let ger = 0, mesaAberta = false, wsMesa = null;

// O motor da Duonn manda quadros próprios assim que conecta (ex.: pega a trava do player, ID 0x0CE5 no mapa do 1.0.3).
// Numa mesa anterior ao 1.0.3 esse número é outro ajuste. Por isso o motor só fala com a mesa DEPOIS que ela pede o
// handshake (0xA1): até lá o que ele manda fica na fila; com o desafio, a fila sai na ordem; sem desafio (firmware
// antigo), a fila é jogada fora e o motor fica calado (o Python fala sozinho, como antes do 1.0.3).
let filaMotor = [];
let motorLiberado = false;
let motorCalado = false;

function enviaParaMesa(b) {
  if (motorCalado) return;
  if (!motorLiberado) { filaMotor.push(b); return; }
  if (wsMesa && wsMesa.readyState === 1) {
    wsMesa.send(b);
  }
}

function liberarMotor() {
  if (motorLiberado || motorCalado) return;
  motorLiberado = true;
  const fila = filaMotor;
  filaMotor = [];
  for (const b of fila) enviaParaMesa(b);
}

function calarMotor() {
  if (motorCalado) return;
  motorCalado = true;
  if (filaMotor.length) log(`Firmware antigo: ${filaMotor.length} quadro(s) do motor descartados (não vão para a mesa)`);
  filaMotor = [];
  if (timer) { clearInterval(timer); timer = null; }
}

const env = {
  js_envia: (p, n) => enviaParaMesa(Buffer.from(u8().slice(p, p + n))),
  js_agora: () => performance.now(),
  js_sujo: () => {}, js_tela_cheia: () => {},
  js_pronto: () => mesaAberta ? 1 : 0,
  js_geracao: () => ger,
  js_recarrega: () => {}, js_idioma_le: () => 0, js_idioma_grava: () => {},
  js_texto_abre: () => {}, js_texto_le: () => 0, js_baixa: () => {},
  js_escolhe: () => {}, js_texto_fecha: () => {},
};
const wasi = {
  args_sizes_get: (a, b) => { dv().setUint32(a, 0, true); dv().setUint32(b, 0, true); return 0; },
  args_get: () => 0,
  environ_sizes_get: (a, b) => { dv().setUint32(a, 0, true); dv().setUint32(b, 0, true); return 0; },
  environ_get: () => 0,
  clock_time_get: (i, p, q) => { dv().setBigUint64(q, BigInt(Math.round(performance.now() * 1e6)), true); return 0; },
  clock_res_get: (i, p) => { dv().setBigUint64(p, 1000n, true); return 0; },
  random_get: (p, n) => { for (let i = 0; i < n; i++) u8()[p + i] = (Math.random() * 256) | 0; return 0; },
  proc_exit: () => { throw new Error("exit"); },
  sched_yield: () => 0,
  fd_prestat_get: (fd, p) => { if (fd !== 3) return EBADF; dv().setUint8(p, 0); dv().setUint32(p + 4, 1, true); return 0; },
  fd_prestat_dir_name: (fd, p, n) => { if (fd !== 3) return EBADF; u8()[p] = 46; return 0; },
  fd_fdstat_get: (fd, p) => { const d = dv(); d.setUint8(p, fd === 3 ? 3 : fd < 3 ? 2 : 4); d.setUint16(p + 2, 0, true); d.setBigUint64(p + 8, 0xffffffffn, true); d.setBigUint64(p + 16, 0xffffffffn, true); return 0; },
  fd_fdstat_set_flags: () => 0,
  path_open: (a, b, p, n, o, r, i, f, pfd) => { let nm = str(p, n).replace(/^\.\//, ""); if (!(nm in vfs)) return ENOENT; const fd = proxFd++; abertos.set(fd, { d: vfs[nm], pos: 0 }); dv().setUint32(pfd, fd, true); return 0; },
  fd_close: (fd) => { abertos.delete(fd); return 0; },
  fd_readdir: () => ENOSYS, fd_pread: () => ENOSYS,
  fd_read: (fd, iov, k, pn) => { const f = abertos.get(fd); if (!f) return EBADF; let tot = 0; const d = dv(); for (let i = 0; i < k; i++) { const b = d.getUint32(iov + 8 * i, true), l = d.getUint32(iov + 8 * i + 4, true); const pa = f.d.subarray(f.pos, f.pos + l); u8().set(pa, b); f.pos += pa.length; tot += pa.length; if (pa.length < l) break; } d.setUint32(pn, tot, true); return 0; },
  fd_seek: (fd, off, wh, pr) => { const f = abertos.get(fd); if (!f) return EBADF; const o2 = Number(off); f.pos = wh === 0 ? o2 : wh === 1 ? f.pos + o2 : f.d.length + o2; if (f.pos < 0) f.pos = 0; dv().setBigUint64(pr, BigInt(f.pos), true); return 0; },
  fd_tell: (fd, pr) => { const f = abertos.get(fd); if (!f) return EBADF; dv().setBigUint64(pr, BigInt(f.pos), true); return 0; },
  fd_filestat_get: (fd, p) => { const f = abertos.get(fd); if (!f) return EBADF; const d = dv(); for (let i = 0; i < 64; i += 4) d.setUint32(p + i, 0, true); d.setUint8(p + 16, 4); d.setBigUint64(p + 32, BigInt(f.d.length), true); return 0; },
  path_filestat_get: (a, b, p, n, ps) => { const nm = str(p, n).replace(/^\.\//, ""); if (!(nm in vfs)) return ENOENT; const d = dv(); for (let i = 0; i < 64; i += 4) d.setUint32(ps + i, 0, true); d.setUint8(ps + 16, 4); d.setBigUint64(ps + 32, BigInt(vfs[nm].length), true); return 0; },
  fd_write: (fd, iov, k, pn) => { let tot = 0; const d = dv(); for (let i = 0; i < k; i++) { const b = d.getUint32(iov + 8 * i, true), l = d.getUint32(iov + 8 * i + 4, true); tot += l; } d.setUint32(pn, tot, true); return 0; },
};

const modulo = await WebAssembly.compile(fs.readFileSync(P('blob13.out')));
const imp = { env, wasi_snapshot_preview1: {} };
for (const i of WebAssembly.Module.imports(modulo)) {
  const t = i.module === "env" ? env : wasi;
  if (i.kind === "function") imp[i.module][i.name] = t[i.name] || (() => ENOSYS);
}
const inst = await WebAssembly.instantiate(modulo, imp);
ex = inst.exports; mem = ex.memory;
if (ex._initialize) ex._initialize();
ex.web_inicia(1280, 600);

function recebeNoWasm(b) {
  const cap = ex.web_rx_cap();
  if (b.length > cap) return;
  u8().set(b, ex.web_rx());
  ex.web_recebe(b.length);
}

// ============================================================================
// Servidor WS local (para o Python conectar) — só sobe DEPOIS do handshake com a mesa
// ============================================================================
let clientePython = null;
let timer = null;
let prontoEmitido = false;
let desafioVisto = false;
let timerHandshake = null;

function armar(ms, acao) {
  if (timerHandshake) clearTimeout(timerHandshake);
  timerHandshake = setTimeout(acao, ms);
}

function subirProxy() {
  const httpServer = http.createServer();
  const wss = new WebSocketServer({ server: httpServer });
  wss.on('connection', (ws) => {
    if (clientePython) { ws.close(1013, 'Já tem um cliente conectado'); return; }
    clientePython = ws;
    if (timerPython) clearTimeout(timerPython);
    log('Python conectou');
    ws.on('message', (data) => {
      if (wsMesa && wsMesa.readyState === 1) {
        const frame = Buffer.from(data);
        const assinado = assinarQuadro(frame);
        wsMesa.send(assinado);
      }
    });
    ws.on('close', () => { log('Python desconectou; encerrando'); clientePython = null; sair(0); });
    ws.on('error', () => {});
  });
  httpServer.listen(PORTA_LOCAL, '127.0.0.1', () => {
    linha(`PRONTO ${httpServer.address().port}`);
    timerPython = setTimeout(() => { linha('ERRO python-nao-veio'); sair(5); }, 20000);
  });
  httpServer.on('error', (e) => { log(`Erro no servidor local: ${e.message}`); linha('ERRO porta-local'); sair(6); });
}
let timerPython = null;

function marcarPronta() {
  if (prontoEmitido || saindo) return;
  prontoEmitido = true;
  if (!desafioVisto) calarMotor();
  if (timerHandshake) clearTimeout(timerHandshake);
  // Espera 1 tick (200ms) para o WASM derivar a chave de sessão
  setTimeout(() => {
    linha(`FIRMWARE ${desafioVisto ? 'novo' : 'antigo'}`);
    chaveSipHash = lerChaveSipHash();
    if (chaveSipHash) {
      log(`Chave SipHash extraída (${chaveSipHash.toString('hex').substring(0, 8)}...)`);
    } else {
      log('Chave SipHash não encontrada (firmware antigo ou handshake incompleto)');
    }
    subirProxy();
  }, 300);
}

// ============================================================================
// Conexão (única) com a mesa
// ============================================================================
log(`Conectando a ws://${IP_MESA}:${PORTA_MESA}/...`);
wsMesa = new WebSocket(`ws://${IP_MESA}:${PORTA_MESA}/`, {
  origin: process.env.ORIGEM_WS || `http://${IP_MESA}`,
  handshakeTimeout: 5000,
});
wsMesa.binaryType = 'arraybuffer';

wsMesa.on('open', () => {
  mesaAberta = true;
  ger++;
  log('Conexão com a mesa aberta');
  // Tick do WASM a cada 200ms (gera o keepalive 0xA7)
  timer = setInterval(() => {
    try { if (ex.web_vivo) ex.web_vivo(); if (ex.web_passo) ex.web_passo(); } catch (e) {}
  }, 200);
  // Mesa antiga não manda desafio: se nada vier, segue como firmware antigo.
  armar(4000, () => { if (!desafioVisto) marcarPronta(); });
});

wsMesa.on('message', (data) => {
  const b = new Uint8Array(data);
  if (b.length < 3) return;
  const tipo = b[2];
  if (tipo === 0xA1 && !motorCalado) desafioVisto = true;
  recebeNoWasm(b);
  if (desafioVisto) liberarMotor();
  if (TIPOS_HANDSHAKE.has(tipo)) {
    if (tipo === 0xA1) {
      armar(8000, () => { linha('ERRO sem-confirmacao'); sair(4); });
    } else if (tipo === 0xA3) {
      marcarPronta();
    }
    return;
  }
  if (!desafioVisto) marcarPronta();
  if (clientePython && clientePython.readyState === 1) clientePython.send(data);
});

wsMesa.on('close', (code) => {
  log(`Mesa fechou: código ${code}`);
  mesaAberta = false;
  linha(`FECHOU ${code}`);
  if (clientePython) { try { clientePython.close(codigoValido(code) ? code : 1011); } catch (e) {} }
  sair(0);
});

wsMesa.on('error', (e) => {
  log(`Erro na mesa: ${e.message}`);
  if (!mesaAberta) { linha('ERRO sem-conexao'); sair(3); }
});

// Python morreu (stdin fechou) ou pediu para encerrar: não deixa processo órfão.
process.stdin.on('end', () => sair(0));
process.stdin.on('close', () => sair(0));
process.stdin.on('error', () => sair(0));
process.stdin.resume();
process.on('SIGTERM', () => sair(0));
process.on('SIGINT', () => sair(0));
