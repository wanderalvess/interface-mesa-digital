import { describe, expect, it } from "vitest";
import { bandaMaisProxima, bandasReforcadas, CORTE_MAX_BANDAS, CORTE_PISO, CORTE_TOTAL_MAX, ganhoDoGeqEm, ganhosComCortes, GEQ_HZ, sugerirCortes } from "./cortesMicrofonia";
import { GEQ_BANDAS, GEQ_FREQS } from "./eq";
import { DEMO_BANDA, DEMO_FREQ, MicrofoniaSimulada } from "./microfoniaDemo";
import { DetectorMicrofonia } from "./rta";

const zerado = (): number[] => Array.from({ length: GEQ_BANDAS }, () => 500);
const com = (mudar: Record<number, number>): number[] => zerado().map((v, i) => mudar[i + 1] ?? v);
const tom = (freq: number, db = -20) => ({ freq, db });

describe("banda do GEQ mais próxima", () => {
  it("as frequências em número são as mesmas dos rótulos", () => {
    const deRotulo = (t: string) => (t.endsWith("k") ? Math.round(parseFloat(t.replace(",", ".")) * 1000) : Number(t));
    expect(GEQ_FREQS.map(deRotulo)).toEqual([...GEQ_HZ]);
  });

  it("escolhe em escala logarítmica, não em Hz", () => {
    expect(bandaMaisProxima(2480)).toBe(11);
    expect(bandaMaisProxima(100)).toBe(4);
    // Entre 1000 e 1600 o meio é 1265 (raiz do produto), e não 1300.
    expect(bandaMaisProxima(1260)).toBe(9);
    expect(bandaMaisProxima(1280)).toBe(10);
  });

  it("fora da faixa do GEQ (ou valor inválido) não tem banda", () => {
    expect(bandaMaisProxima(25)).toBe(1);
    expect(bandaMaisProxima(12000)).toBe(15);
    for (const f of [0, 24, 12001, 18000, -5, NaN]) expect(bandaMaisProxima(f)).toBeNull();
  });
});

describe("sugestão de cortes", () => {
  it("corta 3 dB a partir do valor atual, também quando a banda está aumentada", () => {
    expect(sugerirCortes([tom(2480)], zerado()).cortes).toEqual([{ banda: 11, freq: 2480, de: 500, para: 470 }]);
    expect(sugerirCortes([tom(2480)], com({ 11: 560 })).cortes[0]).toMatchObject({ de: 560, para: 530 });
    expect(sugerirCortes([tom(2480)], com({ 11: 473 })).cortes[0]).toMatchObject({ de: 473, para: 443 });
  });

  it("sem tom ou com tom fora da faixa não sugere nada", () => {
    expect(sugerirCortes([], zerado())).toEqual({ cortes: [], semCorte: [] });
    expect(sugerirCortes([tom(15000)], zerado())).toEqual({ cortes: [], semCorte: [{ freq: 15000, banda: null, motivo: "fora_da_faixa" }] });
  });

  it("dois tons na mesma banda dão um corte só, pelo mais forte", () => {
    const r = sugerirCortes([tom(2400, -30), tom(2600, -10)], zerado());
    expect(r.cortes).toEqual([{ banda: 11, freq: 2600, de: 500, para: 470 }]);
    expect(r.semCorte).toEqual([]);
  });

  it("limita a quantidade de bandas e fica com as dos tons mais fortes", () => {
    const r = sugerirCortes([tom(250, -40), tom(630, -10), tom(1600, -20), tom(4000, -30)], zerado());
    expect(r.cortes.map((c) => c.banda)).toEqual([8, 10, 12]);
    expect(r.cortes).toHaveLength(CORTE_MAX_BANDAS);
    expect(r.semCorte).toEqual([{ freq: 250, banda: 6, motivo: "muitas_bandas" }]);
  });

  it("respeita o piso da banda e nunca sobe uma banda que já passou dele", () => {
    expect(sugerirCortes([tom(1000)], com({ 9: 425 })).cortes[0]).toMatchObject({ de: 425, para: CORTE_PISO });
    for (const v of [415, CORTE_PISO, 390, 380]) {
      expect(sugerirCortes([tom(1000)], com({ 9: v }))).toEqual({ cortes: [], semCorte: [{ freq: 1000, banda: 9, motivo: "banda_no_limite" }] });
    }
  });

  it("respeita o total de cortes do equalizador inteiro", () => {
    // 22 dB já cortados: só cabem mais 2 dB.
    const quase = com({ 1: 390, 2: 390 });
    expect(sugerirCortes([tom(1000)], quase).cortes[0]).toMatchObject({ de: 500, para: 480 });
    const cheio = com({ 1: 380, 2: 380 });
    expect(sugerirCortes([tom(1000)], cheio).semCorte).toEqual([{ freq: 1000, banda: 9, motivo: "total_no_limite" }]);
    // Baixar uma banda aumentada até 0 dB não gasta o total.
    expect(sugerirCortes([tom(1000)], com({ 1: 380, 2: 380, 9: 560 })).cortes[0]).toMatchObject({ de: 560, para: 530 });
  });

  it("sem leitura ou com valor fora de ±12 dB não sugere", () => {
    const semLer: Array<number | undefined> = zerado();
    semLer[8] = undefined;
    expect(sugerirCortes([tom(1000)], semLer).semCorte[0]!.motivo).toBe("sem_leitura");
    expect(sugerirCortes([tom(1000)], com({ 9: 700 })).semCorte[0]!.motivo).toBe("valor_estranho");
  });

  it("em qualquer combinação: nunca reforça, nunca passa de 3 dB por banda nem do total", () => {
    let semente = 7;
    const sorteio = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
    for (let n = 0; n < 500; n++) {
      const ganhos = zerado().map(() => 380 + Math.floor(sorteio() * 241));
      const tons = Array.from({ length: 5 }, () => tom(20 * 1000 ** sorteio(), -60 * sorteio()));
      const { cortes } = sugerirCortes(tons, ganhos);
      const soma = (g: Array<number | undefined>) => g.reduce<number>((s, v) => s + Math.max(0, 500 - v!), 0);
      expect(cortes.length).toBeLessThanOrEqual(CORTE_MAX_BANDAS);
      for (const c of cortes) {
        expect(c.de).toBe(ganhos[c.banda - 1]);
        expect(c.de - c.para).toBeGreaterThanOrEqual(10);
        expect(c.de - c.para).toBeLessThanOrEqual(30);
        expect(c.para).toBeGreaterThanOrEqual(CORTE_PISO);
        expect(Number.isInteger(c.para)).toBe(true);
      }
      expect(soma(ganhosComCortes(ganhos, cortes))).toBeLessThanOrEqual(Math.max(CORTE_TOTAL_MAX, soma(ganhos)));
    }
  });
});

describe("curva da prévia", () => {
  it("reta com tudo em 0 dB e para baixo na banda cortada", () => {
    expect(ganhoDoGeqEm(2500, zerado())).toBe(0);
    expect(ganhoDoGeqEm(2500, com({ 11: 470 }))).toBeCloseTo(-3, 5);
    expect(Math.abs(ganhoDoGeqEm(100, com({ 11: 470 })))).toBeLessThan(0.1);
  });

  it("aponta as bandas aumentadas", () => {
    expect(bandasReforcadas(com({ 3: 501, 7: 499, 15: 620 }))).toEqual([3, 15]);
  });
});

describe("microfonia simulada (demonstração)", () => {
  it("o detector de verdade avisa, o corte sugerido cai na banda certa e o apito some; desfazer traz de volta", () => {
    const sim = new MicrofoniaSimulada(0);
    const det = new DetectorMicrofonia();
    const rodar = (efeito: number, vezes: number) => {
      let a: ReturnType<DetectorMicrofonia["atualizar"]> = [];
      for (let i = 0; i < vezes; i++) a = det.atualizar(sim.bloco(efeito));
      return a;
    };
    const avisos = rodar(0, 8);
    expect(avisos).toHaveLength(1);
    expect(Math.abs(avisos[0]!.freq - DEMO_FREQ)).toBeLessThan(5);
    expect(avisos[0]!.subindo).toBe(true);
    const { cortes } = sugerirCortes(avisos, zerado());
    expect(cortes.map((c) => c.banda)).toEqual([DEMO_BANDA]);
    expect(rodar((cortes[0]!.para - 500) / 10, 14)).toEqual([]);
    expect(rodar(0, 14)).toHaveLength(1);
  }, 60000);
});
