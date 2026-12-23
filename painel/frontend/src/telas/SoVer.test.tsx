import { act, cleanup, render, screen } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ids from "../api/gerado/ids-protocolo.json";

const enviarFalso = vi.hoisted(() => vi.fn<(mensagem: unknown) => boolean>(() => true));
vi.mock("../estado/controlador", () => ({ canal48v: vi.fn(), enviar: (mensagem: unknown) => enviarFalso(mensagem), conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" }));

import { IDS_GEQ_INSERT_CANAL } from "../dominio/ids";
import { reiniciarCanal, secaoCanal } from "../estado/canal";
import { valorDe } from "../estado/mesa";
import { medindoReducao } from "../estado/reducaoGanho";
import { podeAbrir } from "../estado/roteador";
import { limparEstado, logarComo, mesaLida, simularRest } from "../testes/util";
import { Canal } from "./Canal";
import { EqCanal } from "./EqCanal";

/** Controles que mudam a mesa (faixas, seletores, interruptores e botões de ligar) dentro de `raiz`. */
const controles = (raiz: Element) => [...raiz.querySelectorAll<HTMLInputElement>("input, select, [role=switch], button[aria-pressed]")];

beforeEach(() => {
  limparEstado();
  reiniciarCanal();
  simularRest({});
  enviarFalso.mockClear();
  mesaLida();
  for (const lista of Object.values(ids.canal as Record<string, number[]>)) valorDe(lista[0]!).value = 1;
  IDS_GEQ_INSERT_CANAL.forEach((id) => (valorDe(id).value = 0));
  logarComo("basico");
});
afterEach(() => {
  act(() => void cleanup());
  medindoReducao.value = false;
  vi.unstubAllGlobals();
});

describe("Voluntário vê o EQ, o gate e o compressor sem mexer", () => {
  it("Dinâmica: tudo apagado, com a frase, sem medidor, neutro nem presets, e nada vai à mesa", async () => {
    medindoReducao.value = true; // mesmo ligado por outro caminho, este perfil não pode medir
    const { container } = render(<Canal />);
    await act(async () => void (secaoCanal.value = "dinamica"));
    const secao = container.querySelector(".secao-dinamica")!;
    expect(secao.textContent).toContain("Só para ver: seu perfil não muda o gate nem o compressor.");
    expect(controles(secao).length).toBeGreaterThan(10);
    expect(controles(secao).filter((x) => !x.disabled)).toEqual([]);
    for (const x of ["Voltar ao neutro", "Medir", "Preset"]) expect(secao.textContent).not.toContain(x);
    secao.querySelectorAll<HTMLElement>("[role=switch]").forEach((x) => x.click());
    expect(enviarFalso).not.toHaveBeenCalled();
  });

  it("Resumo: os interruptores do gate e do compressor ficam apagados", () => {
    const { container } = render(<Canal />);
    const chaves = [...container.querySelectorAll<HTMLButtonElement>(".secao-resumo [role=switch]")];
    expect(chaves).toHaveLength(2);
    expect(chaves.every((x) => x.disabled)).toBe(true);
  });

  it("EQ completo: abre, com a frase; faixas, bypass, RTA, zerar e GEQ apagados", () => {
    expect(podeAbrir("eq_canal")).toBe(true);
    const { container } = render(<EqCanal />);
    expect(container.textContent).toContain("Só para ver: seu perfil não muda o EQ.");
    expect(controles(container).filter((x) => !x.disabled)).toEqual([]);
    for (const nome of ["RTA da mesa", "Zerar ganhos"]) expect((screen.getByRole("button", { name: nome }) as HTMLButtonElement).disabled).toBe(true);
    expect(enviarFalso).not.toHaveBeenCalled();
  });

  it("perfil com EQ e sem dinâmica: mexe no EQ e só vê o resto", async () => {
    logarComo("basico", { equalizador: true });
    const { container } = render(<Canal />);
    expect([...container.querySelectorAll<HTMLButtonElement>("[role=switch]")].every((x) => x.disabled)).toBe(true);
    cleanup();
    const eq = render(<EqCanal />).container;
    expect(eq.textContent).not.toContain("Só para ver");
    expect((screen.getByLabelText("Ganho da banda") as HTMLInputElement).disabled).toBe(false);
  });

  it("operador continua com tudo solto", () => {
    logarComo("operador");
    const { container } = render(<Canal />);
    expect(container.textContent).not.toContain("Só para ver");
    expect([...container.querySelectorAll<HTMLButtonElement>("[role=switch]")].every((x) => !x.disabled)).toBe(true);
  });
});
