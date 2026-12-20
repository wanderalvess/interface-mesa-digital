import { cleanup, render, screen, waitFor } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.hoisted(() => vi.fn<(mensagem: unknown) => boolean>(() => true));
vi.mock("../estado/controlador", () => ({ enviar: (mensagem: unknown) => enviarFalso(mensagem), conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" }));

import { ConfirmacaoRaiz } from "../componentes/Confirmacao";
import { reiniciarComandos } from "../estado/comandos";
import { ID_GERADOR_LIGA, ID_GERADOR_MODO, IDS_GERADOR_DESTINO } from "../dominio/ids";
import { valorDe } from "../estado/mesa";
import { limparEstado, mesaLida } from "../testes/util";
import { GeradorSinal } from "./GeradorSinal";

beforeEach(() => {
  limparEstado();
  reiniciarComandos();
  enviarFalso.mockClear();
  mesaLida();
  valorDe(ID_GERADOR_LIGA).value = 0;
  valorDe(ID_GERADOR_MODO).value = 0;
  IDS_GERADOR_DESTINO.forEach((id) => (valorDe(id).value = 1200));
});
afterEach(async () => {
  cleanup();
  await new Promise((r) => setTimeout(r, 10)); // o desligar-ao-sair roda depois do desmontar
});

const escritas = () => enviarFalso.mock.calls.map((c) => c[0] as { tipo: string; id: number; valor: number }).filter((m) => m.tipo === "definir");

describe("GeradorSinal", () => {
  it("não deixa ligar sem escolher o tipo de sinal", () => {
    render(<GeradorSinal />);
    expect((screen.getByRole("button", { name: "Ligar o gerador" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("pede confirmação antes de ligar e só então escreve na mesa", async () => {
    const u = userEvent.setup();
    valorDe(ID_GERADOR_MODO).value = 2;
    render(
      <>
        <GeradorSinal />
        <ConfirmacaoRaiz />
      </>,
    );
    await u.click(screen.getByRole("button", { name: "Ligar o gerador" }));
    expect(escritas().some((e) => e.id === ID_GERADOR_LIGA)).toBe(false);
    await u.click(screen.getByRole("button", { name: "Ligar o som" }));
    expect(escritas().some((e) => e.id === ID_GERADOR_LIGA && e.valor === 1)).toBe(true);
  });

  it("ligado: mostra Desligar, trava os destinos e desliga ao sair da tela", async () => {
    const u = userEvent.setup();
    const r = render(<GeradorSinal />);
    await new Promise((x) => setTimeout(x, 20)); // deixa passar o desligar-ao-sair do teste anterior (o Preact atrasa esse efeito)
    valorDe(ID_GERADOR_MODO).value = 3;
    valorDe(ID_GERADOR_LIGA).value = 1;
    enviarFalso.mockClear();
    await waitFor(() => expect((screen.getByRole("checkbox", { name: "AUX 1" }) as HTMLInputElement).disabled).toBe(true));
    await u.click(screen.getByRole("button", { name: "Desligar o som agora" }));
    expect(escritas().some((e) => e.id === ID_GERADOR_LIGA && e.valor === 0)).toBe(true);
    enviarFalso.mockClear();
    valorDe(ID_GERADOR_LIGA).value = 1;
    r.unmount();
    await waitFor(() => expect(escritas().some((e) => e.id === ID_GERADOR_LIGA && e.valor === 0)).toBe(true));
  });
});
