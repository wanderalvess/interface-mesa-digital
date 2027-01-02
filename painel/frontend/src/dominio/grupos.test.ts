import { describe, expect, it } from "vitest";
import { alternarNaMascara, canaisDoGrupo, podeUsarDca, podeUsarMuteGroups, textoAtivarMuteGroup, textoSelecionados } from "./grupos";

describe("grupos", () => {
  it("canais nas máscaras: 1..16 na baixa e 17..24 na alta", () => {
    expect(canaisDoGrupo(0b101, 0)).toEqual([1, 3]);
    expect(canaisDoGrupo(0, 0b11)).toEqual([17, 18]);
    expect(canaisDoGrupo(0x8000, 0x80)).toEqual([16, 24]);
    expect(canaisDoGrupo(undefined, undefined)).toEqual([]);
  });

  it("alternar liga e desliga o bit certo", () => {
    expect(alternarNaMascara(1, 0, 0)).toEqual({ baixa: 1, alta: 0 });
    expect(alternarNaMascara(16, 0, 0)).toEqual({ baixa: 0x8000, alta: 0 });
    expect(alternarNaMascara(17, 0, 0)).toEqual({ baixa: 0, alta: 1 });
    expect(alternarNaMascara(24, 0, 0x80)).toEqual({ baixa: 0, alta: 0 });
    expect(alternarNaMascara(3, 0b100, 5)).toEqual({ baixa: 0, alta: 5 });
    expect(alternarNaMascara(99, 1, 1)).toEqual({ baixa: 1, alta: 1 });
  });

  it("plural de selecionados", () => {
    expect(textoSelecionados(0)).toBe("0 selecionados");
    expect(textoSelecionados(1)).toBe("1 selecionado");
    expect(textoSelecionados(2)).toBe("2 selecionados");
  });

  it("DCA pede Master; mute de grupo pede a permissão de grupos de mute", () => {
    expect(podeUsarDca({ master: true }, false)).toBe(true);
    expect(podeUsarDca({ mute_groups: true }, false)).toBe(false);
    expect(podeUsarMuteGroups({ mute_groups: true }, false)).toBe(true);
    expect(podeUsarMuteGroups({ master: true }, false)).toBe(false);
    expect(podeUsarDca({}, true) && podeUsarMuteGroups({}, true)).toBe(true);
  });

  it("a confirmação lista os canais que serão mutados", () => {
    const t = textoAtivarMuteGroup(2, [1, 5], (c) => (c === 1 ? "Voz" : ""));
    expect(t).toBe("Isto muta agora: CH 1 (Voz), CH 5."); // sem nome: só o número, sem repetir
    expect(textoAtivarMuteGroup(2, [], () => "")).toMatch(/não tem canais/);
  });
});
