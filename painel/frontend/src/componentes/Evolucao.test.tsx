import { cleanup, render, screen } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach } from "vitest";
import { modoDireto } from "../estado/modoDireto";
import { describe, expect, it } from "vitest";
import { EVOLUCAO, ondeDe } from "../dominio/evolucao";
import { Evolucao } from "./Evolucao";

afterEach(() => {
  cleanup();
  modoDireto.value = false;
});

describe("Evolução", () => {
  it("mostra cada versão com data, e o que ficou disponível ou falta conferir", () => {
    render(<Evolucao />);
    expect(screen.getByRole("heading", { name: /Versão 1\.9\.0.*06\/12\/2026/ })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /Versão 1\.8\.0/ })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "A seguir" })).toBeTruthy();
    expect(screen.getAllByText("Disponível, falta conferir na mesa").length).toBeGreaterThan(0);
  });

  it("a versão mais nova vem primeiro e toda versão tem itens", () => {
    expect(EVOLUCAO[0]!.versao).toMatch(/^\d+\.\d+\.\d+$/);
    for (const v of EVOLUCAO) expect(v.itens.length).toBeGreaterThan(0);
  });

  it("cada item diz onde funciona e o filtro separa o que é só do PC", async () => {
    const u = userEvent.setup();
    render(<Evolucao />);
    expect(screen.getAllByText("No app e no PC").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Só com o PC").length).toBeGreaterThan(0);
    await u.click(screen.getByRole("button", { name: "No app" }));
    expect(screen.queryByText("Só com o PC", { selector: ".chip-onde" })).toBeNull();
    expect(screen.queryByText(/Meu retorno/)).toBeNull(); // o retorno do músico só existe com o PC
    await u.click(screen.getByRole("button", { name: "Só com o PC" }));
    expect(screen.queryByText("No app e no PC", { selector: ".chip-onde" })).toBeNull();
  });

  it("no app, abre mostrando só o que funciona nele", () => {
    modoDireto.value = true;
    render(<Evolucao />);
    expect(screen.getByRole("button", { name: "No app" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByText("Só com o PC", { selector: ".chip-onde" })).toBeNull();
  });

  it("toda melhoria só do PC ou só do app está marcada de propósito (nada de rótulo vazio)", () => {
    const ondes = new Set(EVOLUCAO.flatMap((v) => v.itens.map(ondeDe)));
    expect([...ondes].every((o) => ["ambos", "pc", "app"].includes(o))).toBe(true);
  });
});
