import { cleanup, render, screen } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { idCanal, idEnvioAux } from "../dominio/ids";
import { valorDe } from "../estado/mesa";
import { limparEstado, logarComo, mesaLida } from "../testes/util";
import { Fader } from "./Fader";

beforeEach(() => {
  limparEstado();
  mesaLida();
  logarComo("operador");
});
afterEach(cleanup);

const bloco = (nome: string) => screen.getByRole("slider", { name: nome }).closest(".fader-bloco") as HTMLElement;

describe("trilho do envio", () => {
  it("para na marca de 0 dB quando a escala vai além do máximo", () => {
    valorDe(idEnvioAux(1, 1)).value = 1200;
    render(<Fader id={idEnvioAux(1, 1)} rotulo="Envio" max={1200} escala={1300} texto={String} />);
    expect(bloco("Envio").classList.contains("fader-com-teto")).toBe(true);
    expect(screen.getByRole("slider", { name: "Envio" }).style.getPropertyValue("--teto")).toBe("0.81");
  });

  it("fader comum, que vai até +10 dB, continua com o trilho inteiro", () => {
    valorDe(idCanal(1, "fader")).value = 1200;
    render(<Fader id={idCanal(1, "fader")} rotulo="Volume" max={1300} texto={String} />);
    expect(bloco("Volume").classList.contains("fader-com-teto")).toBe(false);
  });
});
