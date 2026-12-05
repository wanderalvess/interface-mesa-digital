import { describe, expect, it } from "vitest";
import vetores from "../api/gerado/vetores-protocolo.json";
import {
  calcularCrc,
  decodificarQuadro,
  deHex,
  ehBatimento,
  lerQuadros,
  lerUmQuadro,
  paraHex,
  quadroBatimento,
  quadroLeitura,
  quadroSet,
  validarCrc,
  validarParametro,
} from "./quadros";

type Vetor = { tipo: string; hex: string; id?: number; valor?: number; ids?: number[]; pares?: Array<[number, number]> };
const quadros = vetores.quadros as Vetor[];
const de = (tipo: string) => quadros.filter((q) => q.tipo === tipo);

describe("quadros: mesmos bytes do Python", () => {
  it("escrita", () => {
    for (const q of de("set")) expect(paraHex(quadroSet(q.id!, q.valor!))).toBe(q.hex);
  });
  it("pedido de leitura e batimento", () => {
    for (const q of de("leitura")) expect(paraHex(quadroLeitura(q.ids!))).toBe(q.hex);
    expect(paraHex(quadroBatimento())).toBe(de("batimento")[0]!.hex);
    expect(ehBatimento(decodificarQuadro(quadroBatimento()))).toBe(true);
  });
  it("decodifica mudança e resposta de leitura", () => {
    for (const q of [...de("mudanca"), ...de("resposta_leitura")]) {
      const bruto = deHex(q.hex);
      expect(validarCrc(bruto)).toBe(true);
      expect(decodificarQuadro(bruto).pares).toEqual(q.pares);
    }
  });
  it("CRC de exemplo conhecido (batimento)", () => {
    const b = quadroBatimento();
    expect(calcularCrc(b.subarray(0, 7))).toBe(0x7f13);
  });
});

describe("validação de escrita: mesma decisão do Python", () => {
  it("aceita e recusa os mesmos casos", () => {
    const divergentes: string[] = [];
    for (const [id, valor, ok] of vetores.validacoes as Array<[number, number, number]>) {
      let aceitou = true;
      try {
        validarParametro(id, valor);
      } catch {
        aceitou = false;
      }
      if (aceitou !== (ok === 1)) divergentes.push(`${id}=${valor} python=${ok} ts=${aceitou ? 1 : 0}`);
    }
    expect(divergentes).toEqual([]);
  });
  it("ID desconhecido e valor fora de 16 bits nunca passam", () => {
    expect(() => quadroSet(0x7fff, 0)).toThrow();
    expect(() => validarParametro(0x004c, -1)).toThrow();
    expect(() => validarParametro(0x004c, 70000)).toThrow();
    expect(() => validarParametro(0x004c, 1.5)).toThrow();
  });
});

describe("leitura do fluxo de bytes", () => {
  const a = deHex(de("mudanca")[0]!.hex);
  const b = quadroBatimento();
  it("junta quadros colados e espera o quadro incompleto", () => {
    const junto = Uint8Array.from([...a, ...b]);
    expect(lerQuadros(junto)).toHaveLength(2);
    const r = lerUmQuadro(a.subarray(0, a.length - 3));
    expect(r.quadro).toBeNull();
    expect(r.resto.length).toBe(a.length - 3);
  });
  it("descarta lixo antes do cabeçalho e CRC ruim", () => {
    const ruim = Uint8Array.from(a);
    ruim[ruim.length - 1] = ~ruim[ruim.length - 1]! & 0xff;
    expect(lerQuadros(Uint8Array.from([1, 2, 3, ...a]))).toHaveLength(1);
    expect(lerQuadros(Uint8Array.from([...ruim, ...b]))).toHaveLength(1);
  });
});
