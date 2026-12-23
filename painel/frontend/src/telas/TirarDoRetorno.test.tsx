import { cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.hoisted(() => vi.fn<(m: unknown) => boolean>(() => true));
vi.mock("../estado/controlador", () => ({ renomearAux: async () => {}, enviar: enviarFalso, conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" }));
vi.mock("./MonitorPessoal", () => ({ MonitorPessoal: () => null }));

import { ID_LINK_MAIN, idAux, idDigiEnvioAux, idEnvioAux } from "../dominio/ids";
import { avisos } from "../estado/avisos";
import { reiniciarExplicacaoTirar } from "../componentes/BotaoTirarEnvio";
import { recarregarEnviosFora } from "../estado/envioFora";
import { seguindo } from "../estado/espelho";
import { valorDe } from "../estado/mesa";
import { limparEstado, logarComo, mesaLida } from "../testes/util";
import { MeuRetorno } from "./MeuRetorno";
import { Retornos, reiniciarTelaRetornos } from "./Retornos";

const botao = (nome: string) => screen.getByRole("button", { name: nome }) as HTMLButtonElement;

beforeEach(() => {
  localStorage.clear();
  limparEstado();
  recarregarEnviosFora();
  reiniciarExplicacaoTirar();
  reiniciarTelaRetornos();
  seguindo.value = null;
  mesaLida();
  for (let c = 1; c <= 24; c++) for (let k = 1; k <= 8; k++) valorDe(idEnvioAux(c, k)).value = 0;
  valorDe(idAux(1, "mute")).value = 1;
  enviarFalso.mockClear();
});
afterEach(cleanup);

describe("Tirar um canal do retorno: tela Retornos", () => {
  it("tira só daquele AUX, avisa que a igreja não muda, e repõe no nível mostrado", () => {
    logarComo("operador");
    valorDe(idEnvioAux(3, 1)).value = 1080;
    valorDe(idEnvioAux(3, 2)).value = 900;
    render(<Retornos />);
    fireEvent.click(botao("Tirar CH 3 só do AUX 1"));
    expect(valorDe(idEnvioAux(3, 1)).value).toBe(0);
    expect(valorDe(idEnvioAux(3, 2)).value).toBe(900);
    expect(enviarFalso).toHaveBeenCalledTimes(1);
    expect(avisos.value.at(-1)?.texto).toBe("CH 3 saiu só do AUX 1. O som da igreja não muda.");
    const repor = botao("Repor CH 3 no AUX 1 em −12,0 dB");
    expect(repor.textContent).toBe("Repor−12,0");
    fireEvent.click(repor);
    expect(valorDe(idEnvioAux(3, 1)).value).toBe(1080);
  });

  it("envio no mínimo sem nível guardado: botão desabilitado, sem dizer que foi tirado", () => {
    logarComo("operador");
    render(<Retornos />);
    const b = botao("CH 5 já está no mínimo no AUX 1");
    expect(b.disabled).toBe(true);
    expect(b.textContent).toBe("Tirar");
  });

  it("com o par linkado tira dos dois AUX; o DIGI vai com L e R", () => {
    logarComo("admin");
    valorDe(ID_LINK_MAIN).value = 1;
    const digi = [1, 2].flatMap((k) => [idDigiEnvioAux(0, k), idDigiEnvioAux(1, k)]);
    for (const id of [idEnvioAux(3, 1), idEnvioAux(3, 2), ...digi]) valorDe(id).value = 1000;
    render(<Retornos />);
    fireEvent.click(botao("Tirar CH 3 só do AUX 1 & 2"));
    fireEvent.click(botao("Tirar DIGI só do AUX 1 & 2"));
    for (const id of [idEnvioAux(3, 1), idEnvioAux(3, 2), ...digi]) expect(valorDe(id).value).toBe(0);
  });

  it("quem não pode mexer nos dois lados do par, ou está só seguindo outro aparelho, não tira", () => {
    logarComo("musico", { retornos: [1, 3] });
    valorDe(idEnvioAux(3, 1)).value = 1000;
    const r = render(<Retornos />);
    expect(botao("Tirar CH 3 só do AUX 1").disabled).toBe(false);
    r.unmount();
    valorDe(ID_LINK_MAIN).value = 1;
    const r2 = render(<Retornos />);
    expect(botao("Tirar CH 3 só do AUX 1 & 2").disabled).toBe(true);
    r2.unmount();
    logarComo("operador");
    seguindo.value = { id: "x", usuario: "Outro" };
    render(<Retornos />);
    expect(botao("Tirar CH 3 só do AUX 1 & 2").disabled).toBe(true);
  });

  it("AUX em modo subgrupo: não promete que o som da igreja não muda", () => {
    logarComo("operador");
    valorDe(idAux(1, "modo_saida")).value = 0x2000;
    valorDe(idEnvioAux(3, 1)).value = 1000;
    render(<Retornos />);
    fireEvent.click(botao("Tirar CH 3 só do AUX 1"));
    expect(avisos.value.at(-1)?.texto).toBe("CH 3 saiu só do AUX 1.");
  });
});

describe("Tirar um instrumento: tela Meu retorno", () => {
  it("o músico tira e repõe; sair da tela e voltar não perde o nível", () => {
    logarComo("musico");
    valorDe(idEnvioAux(3, 1)).value = 1080;
    const r = render(<MeuRetorno />);
    fireEvent.click(botao("Tirar CH 3 só do seu retorno"));
    expect(avisos.value.at(-1)?.texto).toBe("CH 3 saiu só do seu retorno. O som da igreja não muda.");
    r.unmount();
    render(<MeuRetorno />);
    fireEvent.click(botao("Repor CH 3 no seu retorno em −12,0 dB"));
    expect(valorDe(idEnvioAux(3, 1)).value).toBe(1080);
  });

  it("par linkado e músico com um lado só: não oferece o botão e diz a quem pedir", () => {
    logarComo("musico");
    valorDe(ID_LINK_MAIN).value = 1;
    valorDe(idEnvioAux(3, 1)).value = 1000;
    render(<MeuRetorno />);
    expect(screen.queryByRole("button", { name: /^Tirar / })).toBeNull();
    expect(screen.getByText(/dos dois lados, peça ao operador/)).toBeTruthy();
  });
});
