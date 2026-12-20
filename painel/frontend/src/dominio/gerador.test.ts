import { describe, expect, it } from "vitest";
import { frequenciaDaPosicao, podeLigarGerador, posicaoDaFrequencia, textoFrequenciaGerador, textoVolumeGerador } from "./gerador";

describe("gerador de sinal", () => {
  it("volume 800 vale −40 dB e 0 vale −∞", () => {
    expect(textoVolumeGerador(800)).toBe("−40,0 dB");
    expect(textoVolumeGerador(0)).toBe("−∞ dB");
  });
  it("frequência em Hz abaixo de 1 kHz e em kHz acima", () => {
    expect(textoFrequenciaGerador(440)).toBe("440 Hz");
    expect(textoFrequenciaGerador(1000)).toBe("1,00 kHz");
  });
  it("posição e frequência são inversas nos extremos e no meio", () => {
    expect(frequenciaDaPosicao(0, 20, 20000)).toBe(20);
    expect(frequenciaDaPosicao(1000, 20, 20000)).toBe(20000);
    expect(posicaoDaFrequencia(1000, 20, 20000)).toBeGreaterThan(500);
    expect(frequenciaDaPosicao(posicaoDaFrequencia(1000, 20, 20000), 20, 20000)).toBeGreaterThan(950);
  });
  it("só liga com modo e destino", () => {
    expect(podeLigarGerador(0, [1200])).toBe(false);
    expect(podeLigarGerador(2, [0, 0])).toBe(false);
    expect(podeLigarGerador(2, [0, 1200])).toBe(true);
    expect(podeLigarGerador(undefined, [undefined])).toBe(false);
  });
});
