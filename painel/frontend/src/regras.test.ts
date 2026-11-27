// Regras do projeto que valem para todo o código do front novo (porta dos testes Python que
// liam o texto do app.js antigo): nada de %, nada de confirm nativo, nada de ID digitado à mão.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const RAIZ = join(import.meta.dirname);

function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) return nome === "gerado" ? [] : arquivos(caminho);
    return /\.(ts|tsx)$/.test(nome) && !/\.test\.tsx?$/.test(nome) && !caminho.includes(`${join(RAIZ, "testes")}`) ? [caminho] : [];
  });
}

const FONTES = arquivos(RAIZ).map((c) => ({ nome: relative(RAIZ, c).replaceAll("\\", "/"), texto: readFileSync(c, "utf-8") }));

describe("regras do projeto no código do front", () => {
  it("encontrou o código para varrer", () => {
    expect(FONTES.length).toBeGreaterThan(30);
  });

  it("nível nunca em porcentagem (só medidas de tela, como altura e variáveis CSS)", () => {
    const PERMITIDO = /height|width|\btop\b|bottom|\bleft\b|\bright\b|--[\w-]+|\.style|setProperty|calc\(/i;
    const NIVEL = /fader|envio|retorno|aux|send|nivel/i;
    const PCT = /\}%|%<\/span>|%<\/|\+\s*["'`]%["'`]/;
    const achados: string[] = [];
    for (const f of FONTES)
      f.texto.split("\n").forEach((linha, i) => {
        if (NIVEL.test(linha) && PCT.test(linha) && !PERMITIDO.test(linha)) achados.push(`${f.nome}:${i + 1}: ${linha.trim().slice(0, 120)}`);
      });
    expect(achados).toEqual([]);
  });

  it("sem window.confirm, alert nem prompt nativos", () => {
    const achados = FONTES.filter((f) => /(^|[^\w.])(window\.)?(confirm|alert|prompt)\(/m.test(f.texto)).map((f) => f.nome);
    expect(achados).toEqual([]);
  });

  it("IDs de parâmetros da mesa só vêm de dominio/ids.ts (nada de constantes 0x... nas telas)", () => {
    const achados = FONTES.filter((f) => f.nome.startsWith("telas/") || f.nome.startsWith("componentes/") || f.nome.startsWith("estado/"))
      .filter((f) => /\b0x[0-9a-f]{3,4}\b/i.test(f.texto.replace(/0x[78]fff|0x8000/gi, "")))
      .map((f) => f.nome);
    expect(achados).toEqual([]);
  });

  it("o texto do voluntário continua explicando que ele só mexe em volume e mute", async () => {
    const { TEXTO_PERFIL } = await import("./dominio/perfis");
    expect(TEXTO_PERFIL.basico![1]).toContain("Só sobe e desce o volume e muta os canais.");
  });
});
