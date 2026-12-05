import { describe, expect, it } from "vitest";
import {
  CANAIS_COM_SOM, PASSOS_POR_COMPASSO, VOZ_DO_CANAL, ganhoDoCanal, ganhoDoFader, ganhoDoMute, passosDaVoz,
  posicaoDoMedidor, rmsDe, vozDoCanal,
} from "./demoSom";

describe("ganho do fader", () => {
  it("1200 é 0 dB e 1300 é +10 dB", () => {
    expect(ganhoDoFader(1200)).toBeCloseTo(1, 5);
    expect(ganhoDoFader(1300)).toBeCloseTo(Math.pow(10, 0.5), 5);
    expect(ganhoDoFader(1000)).toBeCloseTo(0.1, 5);
  });
  it("0, abaixo de −70 dB e sem leitura não fazem som", () => {
    expect(ganhoDoFader(0)).toBe(0);
    expect(ganhoDoFader(300)).toBe(0);
    expect(ganhoDoFader(undefined)).toBe(0);
    expect(ganhoDoFader(Number.NaN)).toBe(0);
  });
  it("não passa de +10 dB", () => {
    expect(ganhoDoFader(5000)).toBeCloseTo(ganhoDoFader(1300), 5);
  });
});

describe("mute e ganho do canal", () => {
  it("mute 0 = mutado, 1 = som, sem leitura toca", () => {
    expect(ganhoDoMute(0)).toBe(0);
    expect(ganhoDoMute(1)).toBe(1);
    expect(ganhoDoMute(undefined)).toBe(1);
  });
  it("fader × mute × mestre", () => {
    expect(ganhoDoCanal(1200, 1, 0.5)).toBeCloseTo(0.5, 5);
    expect(ganhoDoCanal(1200, 0, 1)).toBe(0);
    expect(ganhoDoCanal(0, 1, 1)).toBe(0);
  });
});

describe("medidor", () => {
  it("silêncio é sem sinal e digital cheio chega ao topo", () => {
    expect(posicaoDoMedidor(0)).toBe(0);
    expect(posicaoDoMedidor(1e-6)).toBe(0);
    expect(posicaoDoMedidor(1)).toBe(1);
  });
  it("−20 dBFS fica em −6 dB da escala (posição ≈ 0,545)", () => {
    expect(posicaoDoMedidor(0.1)).toBeCloseTo((-6 + 30) / 44, 3);
  });
  it("cresce com o nível", () => {
    expect(posicaoDoMedidor(0.2)).toBeGreaterThan(posicaoDoMedidor(0.05));
  });
  it("RMS de onda constante e de bloco vazio", () => {
    expect(rmsDe([0.5, -0.5, 0.5, -0.5])).toBeCloseTo(0.5, 6);
    expect(rmsDe([])).toBe(0);
  });
});

describe("música", () => {
  it("há uma voz para cada um dos 16 canais e nenhum depois", () => {
    expect(VOZ_DO_CANAL).toHaveLength(CANAIS_COM_SOM);
    expect(vozDoCanal(1)).toBe("bumbo");
    expect(vozDoCanal(17)).toBeUndefined();
  });
  it("todos os passos cabem no compasso e cada voz soa em algum compasso", () => {
    for (const v of VOZ_DO_CANAL) {
      let total = 0;
      for (let c = 0; c < 4; c++) {
        const p = passosDaVoz(v, c);
        total += p.length;
        expect(p.every((x) => x >= 0 && x < PASSOS_POR_COMPASSO)).toBe(true);
      }
      expect(total).toBeGreaterThan(0);
    }
  });
  it("a caixa bate nos tempos 2 e 4", () => {
    expect(passosDaVoz("caixa", 0)).toEqual([4, 12]);
  });
});
