import { describe, expect, it } from "vitest";
import { CapturaMicrofone, restricoesDeMedicao, TAMANHO_BLOCO } from "./microfone";

describe("restrições do microfone para medir", () => {
  it("desliga o processamento que mudaria o nível e o sinal", () => {
    const r = restricoesDeMedicao();
    expect(r.echoCancellation).toBe(false);
    expect(r.noiseSuppression).toBe(false);
    expect(r.autoGainControl).toBe(false);
    expect(r.channelCount).toBe(1);
    expect(r.sampleRate).toBe(48000);
  });

  it("escolhe o dispositivo exato quando a pessoa escolheu um", () => {
    expect(restricoesDeMedicao("abc").deviceId).toEqual({ exact: "abc" });
    expect(restricoesDeMedicao().deviceId).toBeUndefined();
  });

  it("o bloco é uma potência de 2, como exige o cálculo", () => {
    expect(TAMANHO_BLOCO & (TAMANHO_BLOCO - 1)).toBe(0);
  });
});

describe("captura sem microfone", () => {
  it("começa desligada e avisa se o aparelho não tem microfone", async () => {
    const c = new CapturaMicrofone();
    expect(c.ativa).toBe(false);
    expect(() => c.ler()).toThrow("O microfone não está ligado.");
    await expect(c.iniciar()).rejects.toThrow("não deixa o painel usar o microfone");
  });
});
