import { beforeEach, describe, expect, it } from "vitest";
import { modoDireto } from "./modoDireto";
import { carregarVisualCanais, salvarVisualDoCanal, visualCanais } from "./visualCanais";

describe("visual dos canais no app direto", () => {
  beforeEach(() => {
    localStorage.clear();
    visualCanais.value = {};
    modoDireto.value = true;
  });

  it("guarda no aparelho, sem chamar o servidor, e volta ao abrir", async () => {
    await salvarVisualDoCanal(3, { icone: "violao", cor: "#3da9fc" });
    expect(visualCanais.value["3"]).toEqual({ icone: "violao", cor: "#3da9fc" });
    visualCanais.value = {};
    await carregarVisualCanais();
    expect(visualCanais.value["3"]?.icone).toBe("violao");
  });

  it("ignora conteúdo guardado que não é um mapa", async () => {
    localStorage.setItem("visual_canais_app_direto", "[1,2]");
    await carregarVisualCanais();
    expect(visualCanais.value).toEqual({});
  });
});
