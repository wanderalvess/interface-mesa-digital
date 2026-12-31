import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../estado/controlador", () => ({ enviar: () => true, conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" }));

import { envioParaDbTexto } from "../dominio/db";
import { idEnvioAux } from "../dominio/ids";
import { lerValor, valorDe } from "../estado/mesa";
import { limparEstado, logarComo, mesaLida } from "../testes/util";
import { Fader } from "./Fader";

beforeEach(() => {
  limparEstado();
  mesaLida();
  logarComo("operador");
});
afterEach(cleanup);

describe("fader de envio (vai só até 0 dB)", () => {
  const montar = (valor: number) => {
    valorDe(idEnvioAux(1, 1)).value = valor;
    render(<Fader id={idEnvioAux(1, 1)} rotulo="Envio" max={1200} mascaraPre texto={envioParaDbTexto} vertical />);
    return screen.getByRole<HTMLInputElement>("slider", { name: "Envio" });
  };

  it("0 dB é o topo do curso, com a marca de 0 dB lá em cima", () => {
    const s = montar(1200);
    expect(s.value).toBe(s.max);
    const marca = s.parentElement!.querySelector<HTMLElement>(".unidade")!;
    expect(marca.style.getPropertyValue("--p")).toBe("1");
  });

  it("arrastado até o fim dá 0,0 dB, sem sobra de curso acima", () => {
    const s = montar(800);
    fireEvent.input(s, { target: { value: s.max } });
    expect(lerValor(idEnvioAux(1, 1))! & 0x7fff).toBe(1200);
    expect(s.getAttribute("aria-valuetext")).toBe("0,0 dB");
    fireEvent.input(s, { target: { value: "900" } }); // logo abaixo do topo já é menos que 0 dB
    expect(lerValor(idEnvioAux(1, 1))! & 0x7fff).toBeLessThan(1200);
  });
});
