import { cleanup, render, screen, waitFor, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.hoisted(() => vi.fn<(mensagem: unknown) => boolean>(() => true));
vi.mock("../../estado/controlador", () => ({ enviar: (mensagem: unknown) => enviarFalso(mensagem), conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" }));

import { ConfirmacaoRaiz } from "../../componentes/Confirmacao";
import { idRecIn, idRecOut } from "../../dominio/ids";
import { reiniciarComandos } from "../../estado/comandos";
import { valorDe } from "../../estado/mesa";
import { limparEstado, logarComo, mesaLida } from "../../testes/util";
import { ModalUsbRec } from "./UsbRec";

function fabrica() {
  for (let n = 1; n <= 16; n++) {
    valorDe(idRecIn(n)).value = n;
    valorDe(idRecOut(n)).value = n;
  }
}
const montar = () =>
  render(
    <>
      <ModalUsbRec aoFechar={() => {}} />
      <ConfirmacaoRaiz />
    </>,
  );
const escritas = () => enviarFalso.mock.calls.map((c) => c[0] as { tipo: string; id: number; valor: number }).filter((m) => m.tipo === "definir");
const liberar = async () => {
  await userEvent.type(screen.getByLabelText(/digite SIM/), "SIM");
  await userEvent.click(screen.getByRole("button", { name: "Liberar a troca" }));
};

beforeEach(() => {
  limparEstado();
  reiniciarComandos();
  enviarFalso.mockClear();
  mesaLida();
  fabrica();
});
afterEach(() => cleanup());

describe("USB de gravação: tela", () => {
  it("abre só para olhar: células travadas e nada enviado", () => {
    logarComo("admin");
    montar();
    expect(screen.getByText(/Tudo como veio de fábrica/)).toBeTruthy();
    const celula = screen.getByRole("button", { name: "REC1 grava L" }) as HTMLButtonElement;
    expect(celula.disabled).toBe(true);
    expect((screen.getByRole("button", { name: "REC1 grava CH1" }) as HTMLButtonElement).getAttribute("aria-pressed")).toBe("true");
    expect(escritas()).toHaveLength(0);
  });

  it("o botão de liberar só acende com SIM", async () => {
    logarComo("admin");
    montar();
    const botao = screen.getByRole("button", { name: "Liberar a troca" }) as HTMLButtonElement;
    expect(botao.disabled).toBe(true);
    await userEvent.type(screen.getByLabelText(/digite SIM/), "sim");
    expect(botao.disabled).toBe(false);
  });

  it("quem não é administrador não consegue liberar", () => {
    logarComo("operador");
    montar();
    expect((screen.getByRole("button", { name: "Liberar a troca" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("marcar não grava; só Aplicar envia as 16 trilhas na ordem", async () => {
    logarComo("admin");
    montar();
    await liberar();
    await userEvent.click(screen.getByRole("button", { name: "REC16 grava L" }));
    expect(escritas()).toHaveLength(0);
    expect(screen.getByRole("status").textContent).toMatch(/1 mudança ainda não enviada/);
    await userEvent.click(screen.getByRole("button", { name: "Aplicar" }));
    expect(escritas()).toHaveLength(0);
    const caixa = await screen.findByRole("dialog", { name: /Aplicar na USB/ });
    await userEvent.click(within(caixa).getByRole("button", { name: "Aplicar" }));
    await waitFor(() => expect(escritas()).toHaveLength(16));
    expect(escritas().map((e) => e.id)).toEqual(Array.from({ length: 16 }, (_, i) => idRecIn(i + 1)));
    expect(escritas()[15]).toEqual({ tipo: "definir", id: idRecIn(16), valor: 25 });
  });

  it("o atalho do mix marca REC1 = L e REC2 = R, ainda sem gravar", async () => {
    logarComo("admin");
    montar();
    await liberar();
    await userEvent.click(screen.getByRole("button", { name: /Gravar o mix/ }));
    expect(screen.getByRole("button", { name: "REC1 grava L" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "REC2 grava R" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("status").textContent).toMatch(/2 mudanças/);
    expect(escritas()).toHaveLength(0);
    await userEvent.click(screen.getByRole("button", { name: "Descartar mudanças" }));
    expect(screen.getByRole("button", { name: "REC1 grava CH1" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("voltar ao padrão confirma e grava a identidade nas 16", async () => {
    logarComo("admin");
    valorDe(idRecIn(1)).value = 25;
    valorDe(idRecIn(2)).value = 26;
    montar();
    await liberar();
    await userEvent.click(screen.getByRole("button", { name: "Voltar ao padrão de fábrica" }));
    expect(escritas()).toHaveLength(0);
    const caixa = await screen.findByRole("dialog", { name: /Voltar a USB/ });
    await userEvent.click(within(caixa).getByRole("button", { name: "Voltar ao padrão" }));
    await waitFor(() => expect(escritas()).toHaveLength(16));
    expect(escritas().slice(0, 2)).toEqual([
      { tipo: "definir", id: idRecIn(1), valor: 1 },
      { tipo: "definir", id: idRecIn(2), valor: 2 },
    ]);
  });

  it("REC OUT: troca o canal de destino e grava nos IDs de REC OUT", async () => {
    logarComo("admin");
    montar();
    await userEvent.click(screen.getByRole("tab", { name: /computador toca/ }));
    await liberar();
    expect(screen.queryByRole("button", { name: /Gravar o mix/ })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Retorno REC16 entra no CH24" }));
    await userEvent.click(screen.getByRole("button", { name: "Aplicar" }));
    const caixa = await screen.findByRole("dialog", { name: /Aplicar na USB/ });
    await userEvent.click(within(caixa).getByRole("button", { name: "Aplicar" }));
    await waitFor(() => expect(escritas()).toHaveLength(16), { timeout: 4000 });
    expect(escritas()[15]).toEqual({ tipo: "definir", id: idRecOut(16), valor: 24 });
    expect(escritas()[0]!.id).toBe(idRecOut(1));
  });
});
