#!/usr/bin/env node
// Oráculo de handshake para o firmware Duonn 1.0.3+
// Roda o WASM oficial da Duonn headless para calcular a resposta 0xA2 ao desafio 0xA1 da mesa.
// Uso: node oraculo_handshake.mjs <hex_do_desafio_0xA1>
// Saída: a resposta 0xA2 em hex na stdout (uma linha, prefixada com "RESP ")
// Os blobs do WASM ficam em software-original/oraculo_wasm/ (código do fabricante, fora do git).
import fs from 'fs';
import {fileURLToPath} from 'url';
import {dirname,join} from 'path';

const __d = dirname(fileURLToPath(import.meta.url));
const blobDir = join(__d, '..', 'software-original', 'oraculo_wasm');
const P = (f) => join(blobDir, f);

if (!fs.existsSync(P('blob13.out'))) {
  process.stderr.write('ERRO: blobs do WASM nao encontrados em ' + blobDir + '\n');
  process.exit(2);
}

const vfsNames = [
  "font/AlibabaPuHuiTi-2-55-Regular_6k.ttf",
  "res/common/img_slider_normal.png",
  "res/media/img_bluetooth.png", "res/media/img_coaxial.png",
  "res/media/img_disc_body.png", "res/media/img_disc_mask.png",
  "res/media/img_disc_tonearm.png", "res/media/img_optical.png",
  "res/media/png_icon_next_song.png", "res/media/png_icon_pause.png",
  "res/media/png_icon_play.png", "res/media/png_icon_prev_song.png",
  "res/logo.png"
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

let enviados = [];
const env = {
  js_envia: (p, n) => { enviados.push(Buffer.from(u8().slice(p, p + n)).toString('hex')); },
  js_agora: () => performance.now(),
  js_sujo: () => {}, js_tela_cheia: () => {},
  js_pronto: () => 1, js_geracao: () => 1,
  js_recarrega: () => {}, js_idioma_le: () => 0, js_idioma_grava: () => {},
  js_texto_abre: () => {}, js_texto_le: () => 0, js_baixa: () => {}, js_escolhe: () => {}, js_texto_fecha: () => {},
};
const wasi = {
  args_sizes_get: (a, b) => { dv().setUint32(a, 0, true); dv().setUint32(b, 0, true); return 0; },
  args_get: () => 0,
  environ_sizes_get: (a, b) => { dv().setUint32(a, 0, true); dv().setUint32(b, 0, true); return 0; },
  environ_get: () => 0,
  clock_time_get: (id, p, q) => { dv().setBigUint64(q, BigInt(Math.round(performance.now() * 1e6)), true); return 0; },
  clock_res_get: (id, p) => { dv().setBigUint64(p, 1000n, true); return 0; },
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

function recebe(hex) {
  const b = Uint8Array.from(Buffer.from(hex, 'hex'));
  const cap = ex.web_rx_cap();
  if (b.length > cap) return;
  u8().set(b, ex.web_rx());
  ex.web_recebe(b.length);
}

const desafio = process.argv[2];
if (!desafio) { process.stderr.write('Uso: node oraculo_handshake.mjs <hex_0xA1>\n'); process.exit(1); }
enviados = [];
recebe(desafio);
for (let i = 0; i < 3; i++) { if (ex.web_vivo) ex.web_vivo(); if (ex.web_passo) try { ex.web_passo(); } catch (e) {} }
console.log("RESP " + (enviados[0] || ""));
