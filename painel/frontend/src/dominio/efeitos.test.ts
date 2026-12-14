import { describe, expect, it } from "vitest";
import { hzDaBandaFx, indiceDoTipo, nomeDoEfeito, paramsDoEfeito, temTap, textoFiltroFx, textoHzFx, valorDaBandaFx, valorDoTap } from "./efeitos";

describe("efeitos dos retornos FX", () => {
  it("nomes: FX1 tipo 9 = DELAY 2; FX2 tipo 17 = REVERB HALL; bancos diferentes a partir do 10", () => {
    expect(nomeDoEfeito(1, 9)).toBe("DELAY 2");
    expect(nomeDoEfeito(2, 17)).toBe("REVERB HALL");
    expect(nomeDoEfeito(1, 13)).toBe("CHORUS");
    expect(nomeDoEfeito(2, 29)).toBe("FLANGE");
    expect(nomeDoEfeito(1, undefined)).toBe("—");
    expect(indiceDoTipo(2, 17)).toBe(1);
  });

  it("DELAY 2 do FX1: 30 = 150 ms (× 5) e repetição 0..100", () => {
    const p = paramsDoEfeito(1, 9)!;
    expect(p[0].texto(30)).toBe("150 ms");
    expect(p[0].max).toBe(135);
    expect(p[1].max).toBe(100);
  });

  it("reverbs: pré-atraso em ms e duração em décimos de segundo (78 = 7,8 s)", () => {
    const p = paramsDoEfeito(2, 17)!;
    expect(p[0].texto(30)).toBe("30 ms");
    expect(p[1].texto(78)).toBe("7,8 s");
  });

  it("TAP vale para ecos (FX1 6..10, FX2 6..9) e converte o intervalo em passos de 5 ms com teto 135", () => {
    expect(temTap(1, 9)).toBe(true);
    expect(temTap(1, 10)).toBe(true);
    expect(temTap(2, 17 + 9)).toBe(false);
    expect(temTap(2, 17 + 8)).toBe(true);
    expect(temTap(1, 1)).toBe(false);
    expect(valorDoTap(665)).toBe(133);
    expect(valorDoTap(900)).toBe(135);
    expect(valorDoTap(0)).toBe(0);
  });
});

describe("frequência das bandas do PEQ do FX", () => {
  it("33568 = 80 Hz (bit 15 + décimos de Hz); 400, 2500 e 12000 são Hz inteiros", () => {
    expect(hzDaBandaFx(33568)).toBe(80);
    expect(hzDaBandaFx(400)).toBe(400);
    expect(hzDaBandaFx(12000)).toBe(12000);
    expect(valorDaBandaFx(80)).toBe(33568);
    expect(valorDaBandaFx(400)).toBe(400);
    expect(textoHzFx(80)).toBe("80 Hz");
    expect(textoHzFx(19.6)).toBe("19,6 Hz");
    expect(textoHzFx(12000)).toBe("12 kHz");
  });
});

describe("filtros HP e LP do FX (só leitura)", () => {
  it("valores de fábrica aparecem como desligado", () => {
    expect(textoFiltroFx(32964, true)).toBe("desligado");
    expect(textoFiltroFx(20600, false)).toBe("desligado");
    expect(textoFiltroFx(100, true)).toBe("100 Hz");
    expect(textoFiltroFx(8000, false)).toBe("8 kHz");
    expect(textoFiltroFx(undefined, true)).toBe("—");
  });
});
