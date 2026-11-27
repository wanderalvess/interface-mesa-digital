import { describe, expect, it } from "vitest";
import { INDICE_MODO, MIDIA_INICIAL, aplicarComandoMidia, formatarCronometro, modoDoValor } from "./media";

describe("mídia", () => {
  it("play/pause alterna; loop alterna", () => {
    let e = aplicarComandoMidia(MIDIA_INICIAL, "play_pause");
    expect(e.tocando).toBe(true);
    e = aplicarComandoMidia(e, "play_pause");
    expect(e.tocando).toBe(false);
    expect(aplicarComandoMidia(e, "loop").loop).toBe(true);
  });

  it("gravar inicia e para zerando o cronômetro", () => {
    let e = aplicarComandoMidia({ ...MIDIA_INICIAL, segundos: 9 }, "gravar_iniciar");
    expect(e).toMatchObject({ gravando: true, segundos: 0 });
    e = aplicarComandoMidia({ ...e, segundos: 42 }, "gravar_parar");
    expect(e).toMatchObject({ gravando: false, segundos: 0 });
  });

  it("comando que não muda estado é ignorado", () => {
    expect(aplicarComandoMidia(MIDIA_INICIAL, "proximo")).toBe(MIDIA_INICIAL);
    expect(aplicarComandoMidia(MIDIA_INICIAL, "nav_pgup")).toBe(MIDIA_INICIAL);
  });

  it("cronômetro", () => {
    expect(formatarCronometro(0)).toBe("00:00:00");
    expect(formatarCronometro(65)).toBe("00:01:05");
    expect(formatarCronometro(3725)).toBe("01:02:05");
    expect(formatarCronometro(-3)).toBe("00:00:00");
  });

  it("modo da mesa: índices e volta", () => {
    expect(INDICE_MODO).toEqual({ player: 0, gravador: 1, bluetooth: 2, coax: 3 });
    expect(modoDoValor(2)).toBe("bluetooth");
    expect(modoDoValor(9)).toBeNull();
    expect(modoDoValor(undefined)).toBeNull();
  });
});
