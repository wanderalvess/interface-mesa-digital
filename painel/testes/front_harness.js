// Harness: extrai funcoes puras de app.js e avalia em vm.
// Uso: node front_harness.js <app.js> < casos.json
// casos: [{"fn": "nome", "args": [...]}] -> imprime JSON com os resultados.
const fs = require("fs");
const vm = require("vm");

function extrairFuncao(src, nome) {
  const ini = src.search(new RegExp("^function\\s+" + nome + "\\s*\\(", "m"));
  if (ini < 0) throw new Error("funcao nao encontrada: " + nome);
  const i = src.indexOf("{", src.indexOf(")", ini));
  let nivel = 0;
  for (let j = i; j < src.length; j++) {
    if (src[j] === "{") nivel++;
    else if (src[j] === "}" && --nivel === 0) return src.slice(ini, j + 1);
  }
  throw new Error("chaves desbalanceadas: " + nome);
}

const src = fs.readFileSync(process.argv[2], "utf8");
const casos = JSON.parse(fs.readFileSync(0, "utf8"));
// Funcoes de apoio que as outras chamam (extraidas junto quando existem)
const APOIO = ["perfilSomenteLeitura", "perfilPodeVer"];
const nomes = [...new Set([...casos.map((c) => c.fn), ...APOIO.filter((n) => src.includes("function " + n + "("))])];
const ctx = vm.createContext({});
vm.runInContext(nomes.map((n) => extrairFuncao(src, n)).join("\n"), ctx);
const saida = casos.map((c) => ctx[c.fn](...c.args));
process.stdout.write(JSON.stringify(saida));
