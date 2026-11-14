// Harness do Modo emergencia: carrega o <script> de painel/web/emergencia.html num contexto SEM DOM
// (a interface nao inicia) e avalia expressoes JS.
// Uso: node emergencia_harness.js <emergencia.html> < expressoes.json   (lista de strings)
const fs = require("fs");
const vm = require("vm");
const html = fs.readFileSync(process.argv[2], "utf8");
const m = /<script>([\s\S]*?)<\/script>/.exec(html);
if (!m) throw new Error("script nao encontrado");
const ctx = vm.createContext({});
vm.runInContext(m[1], ctx);
const hex = (u) => Array.from(u).map((b) => b.toString(16).padStart(2, "0")).join("");
const exprs = JSON.parse(fs.readFileSync(0, "utf8"));
const saida = exprs.map((e) => {
  try {
    let r = vm.runInContext(e, ctx);
    if (Object.prototype.toString.call(r) === "[object Uint8Array]") r = hex(r);
    return { ok: r === undefined ? null : r };
  } catch (err) {
    return { erro: String(err.message || err) };
  }
});
process.stdout.write(JSON.stringify(saida));
