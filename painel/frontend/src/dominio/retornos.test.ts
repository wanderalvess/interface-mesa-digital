import { describe, expect, it } from "vitest";
import {
  auxPermitidos,
  canaisDoBanco,
  retornoDeitadoPadrao,
  textoGanhoComp,
  textoLigado,
  textoMs,
  textoMuteAux,
  textoSolo,
  textoThreshold,
} from "./retornos";

describe("retornos", () => {
  it("bancos de canais", () => {
    expect(canaisDoBanco("1")).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(canaisDoBanco("2")[0]).toBe(9);
    expect(canaisDoBanco("3").at(-1)).toBe(24);
    expect(canaisDoBanco("todos")).toHaveLength(24);
  });

  it("o músico só enxerga o próprio AUX; admin vê os 8; sem retornos não vê nenhum", () => {
    expect(auxPermitidos({ retornos: [1] }, false)).toEqual([1]);
    expect(auxPermitidos({ retornos: [2, 5] }, false)).toEqual([2, 5]);
    expect(auxPermitidos({ retornos: "*" }, false)).toHaveLength(8);
    expect(auxPermitidos({}, false)).toEqual([]);
    expect(auxPermitidos({}, true)).toHaveLength(8);
  });

  it("fader deitado por padrão para músico ou tela estreita", () => {
    expect(retornoDeitadoPadrao("musico", 1200)).toBe(true);
    expect(retornoDeitadoPadrao("operador", 600)).toBe(true);
    expect(retornoDeitadoPadrao("operador", 1200)).toBe(false);
  });

  it("mute do AUX: 0 = mutado", () => {
    expect(textoMuteAux(0)).toBe("Mutado");
    expect(textoMuteAux(1)).toBe("Mutar");
    expect(textoMuteAux(undefined)).toBe("Mute: —");
  });

  it("solo e liga/desliga", () => {
    expect(textoSolo(1200)).toBe("Solo: ligado");
    expect(textoSolo(0)).toBe("Solo: desligado");
    expect(textoSolo(undefined)).toBe("Solo: —");
    expect(textoLigado(1)).toBe("ligado");
    expect(textoLigado(0)).toBe("desligado");
    expect(textoLigado(undefined)).toBe("—");
  });

  it("textos do compressor do AUX em dB e ms", () => {
    expect(textoMs(100)).toBe("10,0 ms");
    expect(textoGanhoComp(1200)).toBe("0,0 dB");
    expect(textoGanhoComp(1230)).toBe("+3,0 dB");
    expect(textoGanhoComp(1170)).toBe("−3,0 dB");
    expect(textoThreshold(0x8000 | 200)).toBe("−20,0 dB");
    expect(textoThreshold(0)).toBe("0,0 dB");
  });
});
