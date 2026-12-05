import { describe, expect, it } from "vitest";
import { noPiso, noTeto, passoDeVolume, PASSO_SIMPLES, PISO_SIMPLES, TETO_SIMPLES } from "./simples";

describe("passoDeVolume", () => {
  it("sobe e desce 2 dB", () => {
    expect(passoDeVolume(1200, 1)).toBe(1200 + PASSO_SIMPLES);
    expect(passoDeVolume(1200, -1)).toBe(1200 - PASSO_SIMPLES);
  });
  it("não passa do teto", () => {
    expect(passoDeVolume(1250, 1)).toBe(TETO_SIMPLES);
    expect(passoDeVolume(TETO_SIMPLES, 1)).toBe(TETO_SIMPLES);
  });
  it("se já está acima do teto, + não mexe", () => {
    expect(passoDeVolume(1300, 1)).toBe(1300);
    expect(passoDeVolume(1300, -1)).toBe(1280);
  });
  it("não desce abaixo de −70 dB nem vai a −∞", () => {
    expect(passoDeVolume(510, -1)).toBe(PISO_SIMPLES);
    expect(passoDeVolume(PISO_SIMPLES, -1)).toBe(PISO_SIMPLES);
    expect(passoDeVolume(0, -1)).toBe(0);
  });
  it("de −∞ o + volta ao piso", () => {
    expect(passoDeVolume(0, 1)).toBe(PISO_SIMPLES);
  });
  it("noTeto e noPiso", () => {
    expect(noTeto(TETO_SIMPLES)).toBe(true);
    expect(noTeto(1200)).toBe(false);
    expect(noTeto(undefined)).toBe(false);
    expect(noPiso(500)).toBe(true);
    expect(noPiso(0)).toBe(true);
  });
});
