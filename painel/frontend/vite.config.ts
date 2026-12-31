import { defineConfig } from "vitest/config";
import preact from "@preact/preset-vite";
import { readFileSync } from "node:fs";

const versaoDoApp = (JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf-8")) as { version: string }).version;

// O FastAPI roda em 8000 (ver INICIAR_PAINEL.bat). No `npm run dev` o proxy leva /api e /ws até lá.
// `npm run dev:teste` aponta para o servidor isolado com simulador
// (painel/scripts/servidor_de_teste.py, porta 8010), sem tocar na mesa real.
export default defineConfig(({ mode }) => {
  const servidor = mode === "teste" ? "http://localhost:8010" : "http://localhost:8000";
  // `--mode app`: versão do aplicativo Android (modo direto, sem o PC), servida de dentro do próprio app.
  const app = mode === "app";
  return {
    base: app ? "./" : "/novo/",
    plugins: [preact()],
    define: { __VERSAO_APP__: JSON.stringify(versaoDoApp) },
    build: {
      // Durante a migração o front novo convive com o antigo: /novo/ (novo) e / (antigo).
      outDir: app ? "../app-android/www" : "../web/novo",
      emptyOutDir: true,
      sourcemap: false,
      target: "es2022",
    },
    server: {
      port: 5173,
      proxy: {
        "/api": servidor,
        "/ws": { target: servidor.replace("http", "ws"), ws: true },
      },
    },
    test: {
      environment: "jsdom",
      setupFiles: ["src/testes/preparo.ts"],
      include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    },
  };
});
