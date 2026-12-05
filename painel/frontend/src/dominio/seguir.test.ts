import { describe, expect, it } from "vitest";
import { rotuloOperador, seguiveis, telaParaSeguir } from "./seguir";

describe("seguir outro aparelho", () => {
  it("telas pessoais não são arrastadas junto", () => {
    expect(telaParaSeguir("retornos")).toBe("retornos");
    expect(telaParaSeguir("sistema")).toBeNull();
    expect(telaParaSeguir("meu_retorno")).toBeNull();
    expect(telaParaSeguir("medicao")).toBeNull();
    expect(telaParaSeguir("qualquer")).toBeNull();
  });
  it("a lista não inclui o próprio aparelho", () => {
    const l = [
      { id: "a", usuario: "Ana", papel: "operador", tela: "mixer", canal: 1 },
      { id: "b", usuario: "", papel: "basico", tela: "mixer", canal: 2 },
    ];
    expect(seguiveis(l, "a").map((o) => o.id)).toEqual(["b"]);
    expect(rotuloOperador(l[1]!)).toBe("Aparelho sem nome");
  });
});
