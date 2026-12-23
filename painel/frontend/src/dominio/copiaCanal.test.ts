import { describe, expect, it } from "vitest";
import { idCanal, idEqCanal } from "./ids";
import { idsDaParte, PARTES_COPIA, planejarCopia } from "./copiaCanal";
import type { PodeNoCanal } from "./mixer";

const tudo: PodeNoCanal = { ver: true, volume: true, preamp: true, ajustes: true, eq: true, dinamica: true, verEq: true, verDinamica: true, master: false, muteGroups: false, aux: () => false };
const lerTudo = (id: number) => id % 1000;

describe("planejarCopia", () => {
  it("copiar o EQ de 1 para 2 e 3 escreve só ids de EQ de 2 e 3", () => {
    const e = planejarCopia(1, [2, 3], ["eq"], lerTudo, () => tudo);
    const permitidos = new Set([2, 3].flatMap((c) => idsDaParte("eq", c)));
    expect(e).toHaveLength(2 * 15);
    expect(e.every((x) => permitidos.has(x.id))).toBe(true);
    expect(e.find((x) => x.id === idEqCanal(2, "ganho", 1))?.valor).toBe(lerTudo(idEqCanal(1, "ganho", 1)));
  });

  it("ignora o próprio canal de origem", () => {
    expect(planejarCopia(1, [1], ["eq"], lerTudo, () => tudo)).toEqual([]);
  });

  it("não escreve parte sem permissão no destino", () => {
    const semEq: PodeNoCanal = { ...tudo, eq: false };
    const e = planejarCopia(1, [2], ["eq", "gate"], lerTudo, () => semEq);
    expect(e.map((x) => x.id)).toEqual(idsDaParte("gate", 2));
  });

  it("não copia o que a mesa ainda não informou e guarda o valor anterior", () => {
    const ler = (id: number) => (id === idCanal(1, "gate") ? 1 : id === idCanal(2, "gate") ? 0 : undefined);
    const e = planejarCopia(1, [2], ["gate"], ler, () => tudo);
    expect(e).toEqual([{ id: idCanal(2, "gate"), valor: 1, anterior: 0 }]);
  });

  it("ganho e pan começam desmarcados; 48 V e corta-graves não existem entre as partes", () => {
    expect(PARTES_COPIA.filter((p) => p.padrao).map((p) => p.id)).toEqual(["eq", "gate", "compressor"]);
    const todos = PARTES_COPIA.flatMap((p) => idsDaParte(p.id, 1));
    expect(todos).not.toContain(idCanal(1, "48v"));
    expect(todos).not.toContain(idCanal(1, "hp_freq"));
  });
});
