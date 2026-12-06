import { render, screen } from "@testing-library/preact";
import { describe, expect, it } from "vitest";
import { EVOLUCAO } from "../dominio/evolucao";
import { Evolucao } from "./Evolucao";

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
});
