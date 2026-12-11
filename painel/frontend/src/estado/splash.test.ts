import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TEMAS } from "./tema";

// A tela de carregamento (index.html) pinta antes do app existir, então repete as cores dos temas. Este teste não deixa as duas listas se afastarem.
describe("tela de carregamento", () => {
  const html = readFileSync(join(process.cwd(), "index.html"), "utf-8");
  it("tem as cores de todos os temas", () => {
    for (const t of TEMAS) {
      expect(html, t.id).toContain(`${t.id}: ["${t.fundo}", "${t.destaque}", "${t.card}", "${t.texto}"]`);
    }
  });
  it("não tem mais a cor âmbar fixa", () => {
    expect(html.toLowerCase()).not.toContain("#e09e3a");
  });
});
