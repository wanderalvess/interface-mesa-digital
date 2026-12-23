import { describe, expect, it } from "vitest";
import { atalhoDaTecla, proximoCanal, type Tecla } from "./atalhos";

const tecla = (key: string, extra: Partial<Tecla> = {}): Tecla => ({ key, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, altGr: false, ...extra });

describe("atalhoDaTecla", () => {
  it("reconhece cada atalho", () => {
    expect(atalhoDaTecla(tecla("1"))).toEqual({ tipo: "tela", posicao: 1 });
    expect(atalhoDaTecla(tecla("ArrowRight"))).toEqual({ tipo: "canal", passo: 1 });
    expect(atalhoDaTecla(tecla("ArrowLeft", { shiftKey: true }))).toEqual({ tipo: "banco", passo: -1 });
    expect(atalhoDaTecla(tecla("m"))).toEqual({ tipo: "mute" });
    expect(atalhoDaTecla(tecla("M"))).toEqual({ tipo: "mute" }); // Caps Lock
    expect(atalhoDaTecla(tecla("?", { shiftKey: true }))).toEqual({ tipo: "ajuda" });
    expect(atalhoDaTecla(tecla("?", { ctrlKey: true, altKey: true, altGr: true }))).toEqual({ tipo: "ajuda" }); // AltGr + W no ABNT2
  });

  it("deixa para o navegador tudo que tem Ctrl, Alt ou Windows, e as teclas sem função", () => {
    for (const mod of ["ctrlKey", "altKey", "metaKey"] as const) for (const k of ["1", "m", "ArrowLeft", "?"]) expect(atalhoDaTecla(tecla(k, { [mod]: true }))).toBeNull();
    for (const k of ["0", "a", " ", "Enter", "Escape", "Tab", "ArrowUp", "ArrowDown", "F5"]) expect(atalhoDaTecla(tecla(k))).toBeNull();
    expect(atalhoDaTecla(tecla("M", { shiftKey: true }))).toBeNull();
  });
});

describe("proximoCanal", () => {
  const lista = [1, 2, 5, 9];
  it("anda pelos canais liberados e para nas pontas", () => {
    expect(proximoCanal(lista, [1, 2], 2, 1)).toBe(5);
    expect(proximoCanal(lista, lista, 9, 1)).toBe(9);
    expect(proximoCanal(lista, lista, 1, -1)).toBe(1);
  });
  it("escolhido fora da tela: começa pelos que estão à vista", () => {
    expect(proximoCanal(lista, [5, 9], 1, 1)).toBe(5);
    expect(proximoCanal(lista, [5, 9], 1, -1)).toBe(9);
  });
  it("sem canal à vista volta para o escolhido; sem canal liberado não há para onde ir", () => {
    expect(proximoCanal(lista, [], 5, 1)).toBe(5);
    expect(proximoCanal([], [], 5, 1)).toBeUndefined();
  });
});
