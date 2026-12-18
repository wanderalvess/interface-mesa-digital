// Copia os arquivos do motor Duonn (WASM oficial da página da mesa) para dentro do app Android.
// Eles ficam só neste PC (software-original/ é ignorado pelo git): sem eles o app não conecta no firmware 1.0.3+.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const aqui = dirname(fileURLToPath(import.meta.url));
const origem = join(aqui, "..", "..", "..", "software-original", "oraculo_wasm");
const destino = join(aqui, "..", "..", "app-android", "www", "duonn");

const faltam = [];
for (let i = 0; i < 14; i++) if (!existsSync(join(origem, `blob${i}.out`))) faltam.push(`blob${i}.out`);
if (faltam.length) {
  console.error(`Faltam arquivos do motor Duonn em ${origem}: ${faltam.join(", ")}`);
  process.exit(1);
}
mkdirSync(destino, { recursive: true });
for (let i = 0; i < 14; i++) copyFileSync(join(origem, `blob${i}.out`), join(destino, `blob${i}.bin`));
console.log(`Motor Duonn copiado para ${destino}`);
