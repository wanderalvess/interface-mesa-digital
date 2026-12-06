import { describe, expect, it } from "vitest";
import { CENTROS_TERCO, DetectorMicrofonia, espectroTercoOitava, tonsDestacados } from "./rta";

const FS = 48000;
const N = 16384;

/** Senoides de amplitude conhecida, iguais às usadas para gerar as referências no Python. */
function tons(comps: Array<[amp: number, freq: number]>, n = N): Float64Array {
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let v = 0;
    for (const [a, f] of comps) v += a * Math.sin((2 * Math.PI * f * i) / FS);
    x[i] = v;
  }
  return x;
}

// Referências geradas com painel/servidor/medicao.py (espectro_terco_oitava) para 0,5·sen(1 kHz) + 0,1·sen(250 Hz).
const REF_DB = [
  -136.9, -135.7, -135.4, -133.9, -132.0, -129.6, -125.5, -120.4, -109.3, -87.3, -20.0, -90.3, -118.4, -134.7, -127.6,
  -103.1, -6.0, -105.6, -133.0, -139.3, -139.9, -140.0, -140.0, -140.0, -140.0, -140.0, -140.0, -140.0, -140.0, -140.0,
];

describe("espectro de 1/3 de oitava (igual ao servidor Python)", () => {
  it("tem uma banda por centro e bate com a referência em cada faixa", () => {
    const r = espectroTercoOitava(tons([[0.5, 1000], [0.1, 250]]), FS);
    expect(r.centros).toEqual(CENTROS_TERCO);
    expect(r.db).toHaveLength(REF_DB.length);
    r.db.forEach((v, i) => expect(Math.abs((v as number) - (REF_DB[i] ?? NaN))).toBeLessThanOrEqual(0.11));
  });

  it("uma senoide de amplitude 0,5 cai em −6 dB na banda de 1 kHz", () => {
    const r = espectroTercoOitava(tons([[0.5, 1000]]), FS);
    const i = CENTROS_TERCO.indexOf(1000);
    expect(r.db[i]).toBeGreaterThan(-6.5);
    expect(r.db[i]).toBeLessThan(-5.5);
  });

  it("recusa bloco curto ou fora de potência de 2", () => {
    expect(() => espectroTercoOitava(new Float64Array(512), FS)).toThrow();
    expect(() => espectroTercoOitava(new Float64Array(1500), FS)).toThrow();
  });
});

describe("tons destacados (microfonia)", () => {
  it("acha um tom forte e ignora um fraco, com a frequência certa", () => {
    const achados = tonsDestacados(tons([[0.3, 2000], [0.001, 700]]), FS);
    expect(achados.map((t) => Math.round(t.freq))).toEqual([700, 2001]);
    expect(achados[1]?.db).toBeCloseTo(-11.08, 0);
    expect(achados[0]?.db).toBeCloseTo(-60.02, 0);
  });
});

describe("detector de microfonia acompanha o tom ao longo das leituras", () => {
  it("um tom que fica estável só avisa depois de 12 leituras", () => {
    const d = new DetectorMicrofonia();
    const contagens: number[] = [];
    for (let k = 0; k < 12; k++) contagens.push(d.atualizar(tons([[0.3, 2000]]), FS).length);
    expect(contagens).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
  });

  it("uma falha curta (alto-falante oscila) não zera a contagem", () => {
    const d = new DetectorMicrofonia();
    for (let k = 0; k < 3; k++) d.atualizar(tons([[0.1, 800]]), FS);
    d.atualizar(tons([]), FS); // silêncio nesta leitura
    let ultimo: ReturnType<DetectorMicrofonia["atualizar"]> = [];
    for (let k = 0; k < 9; k++) ultimo = d.atualizar(tons([[0.1, 800]]), FS); // 3 + 9 = 12 presentes
    expect(ultimo).toHaveLength(1);
    expect(ultimo[0]?.banda_eq).toBe(800);
    expect(ultimo[0]?.subindo).toBe(false);
  });

  it("um tom que some por mais de 3 leituras cai e começa a contar de novo", () => {
    const d = new DetectorMicrofonia();
    for (let k = 0; k < 4; k++) d.atualizar(tons([[0.1 * 2 ** k, 800]]), FS);
    for (let k = 0; k < 4; k++) d.atualizar(tons([]), FS);
    expect(d.atualizar(tons([[0.8, 800]]), FS)).toEqual([]);
  });

  it("um tom que sobe avisa logo, com a banda do EQ", () => {
    const d = new DetectorMicrofonia();
    const contagens: number[] = [];
    let ultimo: ReturnType<DetectorMicrofonia["atualizar"]> = [];
    for (let k = 0; k < 8; k++) {
      ultimo = d.atualizar(tons([[0.05 * 1.5 ** k, 2000]]), FS);
      contagens.push(ultimo.length);
    }
    expect(contagens).toEqual([0, 0, 0, 0, 1, 1, 1, 1]);
    expect(ultimo[0]?.subindo).toBe(true);
    expect(ultimo[0]?.banda_eq).toBe(2000);
  });
});
