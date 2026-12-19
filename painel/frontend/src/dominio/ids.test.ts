import { describe, expect, it } from "vitest";
import {
  ID_MEDIA_MODO,
  idAux,
  idCanal,
  idDca,
  idDigiFader,
  idDigiMute,
  idEnvioAux,
  idFxEnvioAux,
  idFxFader,
  idFxMute,
  idMuteGroup,
} from "./ids";

// Valores confirmados na mesa real (PROTOCOLO.md / protocolo.py). Se o servidor mudar, o
// teste Python de arquivos gerados avisa e estes valores precisam ser conferidos.
describe("ids do protocolo", () => {
  it("canais: fader, mute e envio de AUX (passo 62 por canal)", () => {
    expect(idCanal(1, "fader")).toBe(0x004c);
    expect(idCanal(1, "mute")).toBe(0x004a);
    expect(idCanal(24, "fader")).toBe(0x05de);
    expect(idEnvioAux(1, 1)).toBe(0x004d);
    expect(idEnvioAux(1, 2)).toBe(0x004e);
    expect(idEnvioAux(2, 1)).toBe(0x004d + 62);
    expect(idCanal(1, "main_l")).toBe(0x0055);
    expect(idCanal(1, "fx1")).toBe(0x0059);
  });

  it("AUX: fader geral 0x068C com passo 0x6D; mute +2; solo +12", () => {
    expect(idAux(1, "master_fader")).toBe(0x068c);
    expect(idAux(2, "master_fader")).toBe(0x068c + 0x6d);
    expect(idAux(1, "mute")).toBe(0x068c + 2);
    expect(idAux(1, "solo")).toBe(0x068c + 12);
    expect(idAux(1, "comp_on")).toBe(0x068c + 6);
  });

  it("DCA e grupos de mute", () => {
    expect(idDca(1, "liga")).toBe(0x0bcb);
    expect(idDca(1, "fader")).toBe(0x0bcc);
    expect(idDca(1, "mask_baixa")).toBe(0x0bcf);
    expect(idDca(1, "mask_alta")).toBe(0x0bd0);
    expect(idDca(2, "fader")).toBe(0x0bcc + 9);
    expect(idMuteGroup(1, "ativar")).toBe(0x0bf1);
    expect(idMuteGroup(1, "mask_baixa")).toBe(0x0bf2);
    expect(idMuteGroup(1, "mask_alta")).toBe(0x0bf3);
    expect(idMuteGroup(3, "ativar")).toBe(0x0bf1 + 10);
  });

  it("DIGI e FX", () => {
    expect(idDigiFader(0)).toBe(0x061c);
    expect(idDigiFader(1)).toBe(0x065a);
    expect(idDigiMute(0)).toBe(0x061a);
    expect(idDigiMute(1)).toBe(0x0658);
    expect(idFxFader(1)).toBe(0x0b53);
    expect(idFxMute(1)).toBe(0x0b54);
    expect(idFxEnvioAux(1, 1)).toBe(0x0b55);
    expect(idFxFader(2)).toBe(0x0b53 + 0x2d);
    expect(idFxEnvioAux(2, 8)).toBe(0x0b53 + 0x2d + 9);
  });

  it("mídia e erros", () => {
    expect(ID_MEDIA_MODO).toBe(0x0ce6); // 0x0c76 no firmware 1.0.2; o bloco da mídia andou +0x70 no 1.0.3
    expect(() => idCanal(25, "fader")).toThrow();
    expect(() => idDca(5, "fader")).toThrow();
  });
});
