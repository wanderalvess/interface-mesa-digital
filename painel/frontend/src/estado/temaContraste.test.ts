import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TEMAS } from "./tema";

const css = readFileSync("src/estilos/tokens.css", "utf-8");

function tokens(id: string): Record<string, string> {
  const raiz = css.slice(css.indexOf(":root"), css.indexOf("}", css.indexOf(":root")));
  const i = css.indexOf(`[data-tema="${id}"]`);
  const bloco = i < 0 ? "" : css.slice(i, css.indexOf("}", i));
  const out: Record<string, string> = {};
  for (const m of (id === "forge" ? raiz : raiz + bloco).matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{6})/g)) out[m[1]!] = m[2]!;
  return out;
}
const lum = (hex: string): number => {
  const c = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
const razao = (a: string, b: string): number => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
};

describe("contraste dos temas (WCAG AA)", () => {
  for (const t of TEMAS) {
    it(`${t.rotulo}: texto, destaque e botões legíveis`, () => {
      const k = tokens(t.id);
      expect(razao(k["--texto-principal"]!, k["--bg-principal"]!)).toBeGreaterThanOrEqual(7);
      expect(razao(k["--texto-secundario"]!, k["--bg-card"]!)).toBeGreaterThanOrEqual(4.5);
      expect(razao(k["--cor-destaque-fg"]!, k["--bg-card"]!)).toBeGreaterThanOrEqual(4.5);
      expect(razao(k["--on-destaque"]!, k["--cor-destaque"]!)).toBeGreaterThanOrEqual(4.5);
      expect(razao(k["--on-aviso"]!, k["--cor-aviso"]!)).toBeGreaterThanOrEqual(4.5);
    });
  }
});
