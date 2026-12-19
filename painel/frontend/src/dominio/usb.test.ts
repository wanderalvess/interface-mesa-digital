import { describe, expect, it } from "vitest";
import { idRecIn, idRecOut } from "./ids";
import { atalhoMix, diferentesDaFabrica, ehMix, nomeFonte, padraoUsb, pendentes, planejarAplicar, planejarPadrao, rascunhoDe, trocar, valorUsbValido } from "./usb";

const fabrica = () => {
  const m = new Map<number, number>();
  for (let n = 1; n <= 16; n++) {
    m.set(idRecIn(n), n);
    m.set(idRecOut(n), n);
  }
  return m;
};
const leitor = (m: Map<number, number>) => (id: number) => m.get(id);

describe("USB: IDs e limites", () => {
  it("REC IN e REC OUT são as 16 posições consecutivas do mapa", () => {
    expect(idRecIn(1)).toBe(0x0adf);
    expect(idRecIn(16)).toBe(0x0aee);
    expect(idRecOut(1)).toBe(0x0aef);
    expect(idRecOut(16)).toBe(0x0afe);
  });
  it("REC IN aceita 1..26 (inclui L e R); REC OUT só 1..24; zero nunca", () => {
    expect(valorUsbValido("in", 26)).toBe(true);
    expect(valorUsbValido("in", 27)).toBe(false);
    expect(valorUsbValido("in", 0)).toBe(false);
    expect(valorUsbValido("out", 24)).toBe(true);
    expect(valorUsbValido("out", 25)).toBe(false);
  });
  it("nomes das fontes", () => {
    expect([nomeFonte(3), nomeFonte(25), nomeFonte(26)]).toEqual(["CH3", "L", "R"]);
  });
});

describe("USB: rascunho e pendências", () => {
  it("sem mudança não há pendência nem escrita", () => {
    const l = leitor(fabrica());
    expect(pendentes("in", rascunhoDe("in", l), l)).toEqual([]);
    expect(planejarAplicar("in", rascunhoDe("in", l), l)).toEqual([]);
  });
  it("trocar uma trilha marca só ela como pendente e não altera o original", () => {
    const l = leitor(fabrica());
    const base = rascunhoDe("in", l);
    const novo = trocar("in", base, 5, 25);
    expect(base[4]).toBe(5);
    expect(pendentes("in", novo, l)).toEqual([5]);
  });
  it("valor inválido é ignorado", () => {
    const base = padraoUsb();
    expect(trocar("in", base, 1, 27)).toBe(base);
    expect(trocar("out", base, 1, 25)).toBe(base);
    expect(trocar("in", base, 17, 3)).toBe(base);
  });
  it("aplicar grava as 16 trilhas, na ordem, quando algo mudou", () => {
    const l = leitor(fabrica());
    const plano = planejarAplicar("in", trocar("in", padraoUsb(), 16, 25), l);
    expect(plano).toHaveLength(16);
    expect(plano.map(([id]) => id)).toEqual(Array.from({ length: 16 }, (_, i) => idRecIn(i + 1)));
    expect(plano[15]).toEqual([idRecIn(16), 25]);
    expect(plano[0]).toEqual([idRecIn(1), 1]);
  });
  it("REC OUT usa os IDs de REC OUT", () => {
    const l = leitor(fabrica());
    const plano = planejarAplicar("out", trocar("out", padraoUsb(), 16, 24), l);
    expect(plano[15]).toEqual([idRecOut(16), 24]);
  });
  it("rascunho inválido não gera escrita", () => {
    const l = leitor(fabrica());
    expect(planejarAplicar("out", trocar("in", padraoUsb(), 1, 26).map((v, i) => (i === 0 ? 26 : v)), l)).toEqual([]);
  });
});

describe("USB: atalho do mix e padrão", () => {
  it("o atalho põe REC1 = L e REC2 = R e deixa o resto", () => {
    const mix = atalhoMix(padraoUsb());
    expect(mix.slice(0, 3)).toEqual([25, 26, 3]);
    expect(ehMix(mix)).toBe(true);
    expect(ehMix(padraoUsb())).toBe(false);
    expect(diferentesDaFabrica(mix)).toEqual([1, 2]);
  });
  it("o padrão volta à identidade nas 16 e só escreve se a mesa estiver diferente", () => {
    const m = fabrica();
    expect(planejarPadrao("in", leitor(m))).toEqual([]);
    m.set(idRecIn(1), 25);
    m.set(idRecIn(2), 26);
    const plano = planejarPadrao("in", leitor(m));
    expect(plano).toHaveLength(16);
    expect(plano.slice(0, 2)).toEqual([[idRecIn(1), 1], [idRecIn(2), 2]]);
  });
  it("sem leitura da mesa o rascunho parte da fábrica", () => {
    expect(rascunhoDe("in", () => undefined)).toEqual(padraoUsb());
  });
});
