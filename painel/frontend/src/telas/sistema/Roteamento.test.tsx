import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.hoisted(() => vi.fn<(mensagem: unknown) => boolean>(() => true));
vi.mock("../../estado/controlador", () => ({ enviar: (mensagem: unknown) => enviarFalso(mensagem), conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" }));

import { ConfirmacaoRaiz } from "../../componentes/Confirmacao";
import { idRoteEntrada, idRoteSaida } from "../../dominio/ids";
import { reiniciarComandos } from "../../estado/comandos";
import { estadoLido, valorDe } from "../../estado/mesa";
import { limparEstado, logarComo, mesaLida } from "../../testes/util";
import { ModalRoteamento } from "./Roteamento";

function fabrica() {
  for (let c = 1; c <= 24; c++) valorDe(idRoteEntrada(c)).value = c;
  for (let a = 1; a <= 8; a++) valorDe(idRoteSaida(a)).value = a;
}
const montar = () =>
  render(
    <>
      <ModalRoteamento aoFechar={() => {}} />
      <ConfirmacaoRaiz />
    </>,
  );
const escritas = () => enviarFalso.mock.calls.map((c) => c[0] as { tipo: string; id: number; valor: number }).filter((m) => m.tipo === "definir");

beforeEach(() => {
  limparEstado();
  reiniciarComandos();
  enviarFalso.mockClear();
  mesaLida();
  fabrica();
});
afterEach(() => cleanup());

describe("Roteamento: tela", () => {
  it("abre só para olhar: sem escolhas e sem escrever nada", () => {
    logarComo("admin");
    montar();
    expect(screen.getByText(/Tudo como veio de fábrica/)).toBeTruthy();
    expect(screen.getByText("Conector 1")).toBeTruthy();
    expect(screen.queryAllByRole("combobox")).toHaveLength(0);
    expect(escritas()).toHaveLength(0);
  });

  it("o botão de liberar só acende com a palavra SIM", async () => {
    logarComo("admin");
    montar();
    const liberar = screen.getByRole("button", { name: "Liberar a troca" }) as HTMLButtonElement;
    expect(liberar.disabled).toBe(true);
    await userEvent.type(screen.getByLabelText(/digite SIM/), "sim");
    expect(liberar.disabled).toBe(false);
  });

  it("depois de liberar, trocar CH1 para o conector 2 grava CH1=2 e zera o CH2", async () => {
    logarComo("admin");
    montar();
    await userEvent.type(screen.getByLabelText(/digite SIM/), "SIM");
    await userEvent.click(screen.getByRole("button", { name: "Liberar a troca" }));
    const seletor = screen.getAllByRole("combobox")[0] as HTMLSelectElement;
    fireEvent.change(seletor, { target: { value: "2" } });
    await waitFor(() => expect(escritas()).toHaveLength(2));
    expect(escritas()).toEqual([
      { tipo: "definir", id: idRoteEntrada(1), valor: 2 },
      { tipo: "definir", id: idRoteEntrada(2), valor: 0 },
    ]);
    await waitFor(() => expect(screen.getAllByText("Diferente da fábrica")).toHaveLength(2));
  });

  it("saídas: AUX1 na saída física 2 grava física2=1 e zera a física 1", async () => {
    logarComo("admin");
    montar();
    await userEvent.click(screen.getByRole("tab", { name: /Saídas/ }));
    await userEvent.type(screen.getByLabelText(/digite SIM/), "SIM");
    await userEvent.click(screen.getByRole("button", { name: "Liberar a troca" }));
    fireEvent.change(screen.getAllByRole("combobox")[1] as HTMLSelectElement, { target: { value: "1" } });
    await waitFor(() => expect(escritas()).toHaveLength(2));
    expect(escritas()).toEqual([
      { tipo: "definir", id: idRoteSaida(2), valor: 1 },
      { tipo: "definir", id: idRoteSaida(1), valor: 0 },
    ]);
  });

  it("voltar ao padrão pede confirmação e só escreve o que está diferente", async () => {
    logarComo("admin");
    valorDe(idRoteEntrada(1)).value = 2;
    valorDe(idRoteEntrada(2)).value = 1;
    montar();
    await userEvent.type(screen.getByLabelText(/digite SIM/), "SIM");
    await userEvent.click(screen.getByRole("button", { name: "Liberar a troca" }));
    await userEvent.click(screen.getByRole("button", { name: "Voltar ao padrão de fábrica" }));
    expect(escritas()).toHaveLength(0); // ainda esperando o "sim" da confirmação
    const caixa = await screen.findByRole("dialog", { name: /Voltar o roteamento/ });
    await userEvent.click(within(caixa).getByRole("button", { name: "Voltar ao padrão" }));
    await waitFor(() => expect(escritas()).toHaveLength(2));
    expect(escritas()).toEqual([
      { tipo: "definir", id: idRoteEntrada(1), valor: 1 },
      { tipo: "definir", id: idRoteEntrada(2), valor: 2 },
    ]);
  });

  it("quem não é administrador não consegue liberar", () => {
    logarComo("operador");
    montar();
    expect((screen.getByLabelText(/digite SIM/) as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Liberar a troca" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/Só o administrador troca/)).toBeTruthy();
  });

  it("mesa ainda não lida: avisa e não deixa liberar", () => {
    logarComo("admin");
    estadoLido.value = false;
    montar();
    expect(screen.getByText(/ainda não foi lida/)).toBeTruthy();
    expect((screen.getByLabelText(/digite SIM/) as HTMLInputElement).disabled).toBe(true);
  });
});
