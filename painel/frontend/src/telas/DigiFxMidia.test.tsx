import { act, cleanup, fireEvent, render, screen } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.hoisted(() => vi.fn<(mensagem: unknown) => boolean>(() => true));
vi.mock("../estado/controlador", () => ({ enviar: (mensagem: unknown) => enviarFalso(mensagem), conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" }));

import { valorParaPosicao } from "../dominio/fader";
import { ID_MEDIA_MODO, espelhoDigi, idDigiFader, idDigiMute, idDigiProc, idFxEnvioAux, idFxMute } from "../dominio/ids";
import { reiniciarComandos } from "../estado/comandos";
import { estadoLido, valorDe } from "../estado/mesa";
import { comandoDeMidiaExecutado } from "../estado/midia";
import { limparEstado, logarComo, mesaLida } from "../testes/util";
import { DigiFx } from "./DigiFx";
import { Midia } from "./Midia";

beforeEach(() => {
  limparEstado();
  enviarFalso.mockClear();
  mesaLida();
});
afterEach(cleanup);

describe("DIGI e FX", () => {
  it("mute do DIGI é estéreo e invertido: os dois lados vão para 0 ao mutar", async () => {
    logarComo("operador");
    valorDe(idDigiMute(0)).value = 1;
    valorDe(idDigiMute(1)).value = 1;
    render(<DigiFx />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Mute do DIGI" }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idDigiMute(0), valor: 0 });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idDigiMute(1), valor: 0 });
  });

  it("o fader do DIGI move L e R juntos", () => {
    logarComo("operador");
    valorDe(idDigiFader(0)).value = 1000;
    valorDe(idDigiFader(1)).value = 1000;
    render(<DigiFx />);
    fireEvent.input(screen.getByLabelText("Fader do DIGI"), { target: { value: String(valorParaPosicao(1300, 1300)) } });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idDigiFader(0), valor: 1300 });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idDigiFader(1), valor: 1300 });
  });

  it("FX: envio para o AUX em dB (bit PRE ignorado) e mute invertido", async () => {
    logarComo("operador");
    valorDe(idFxEnvioAux(2, 3)).value = 0x8000 | 1200;
    valorDe(idFxMute(2)).value = 0;
    render(<DigiFx />);
    expect(screen.getByLabelText("Envio do FX2 para o AUX 3").getAttribute("aria-valuetext")).toBe("0,0 dB");
    expect(screen.getByRole("button", { name: "Mute do FX2" }).textContent).toBe("Mutado");
  });

  it("antes de a mesa ser lida os controles aparecem travados com traço", () => {
    logarComo("operador");
    estadoLido.value = false;
    render(<DigiFx />);
    expect((screen.getByLabelText("Fader do DIGI") as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByRole("button", { name: "Mute do DIGI" }).textContent).toBe("Mute: —");
  });
});

describe("Mídia", () => {
  it("cada botão do player manda o comando certo", async () => {
    logarComo("operador");
    render(<Midia />);
    const u = userEvent.setup();
    for (const [nome, comando] of [
      ["Reproduzir ou pausar", "play_pause"],
      ["Faixa anterior", "anterior"],
      ["Próxima faixa", "proximo"],
      ["Repetir reprodução", "loop"],
      ["Atualizar lista de arquivos", "refresh"],
      ["Página acima", "nav_pgup"],
      ["Página abaixo", "nav_pgdn"],
    ] as const) {
      await u.click(screen.getByRole("button", { name: nome }));
      expect(enviarFalso).toHaveBeenLastCalledWith({ tipo: "comando_media", comando });
    }
    await u.click(screen.getByRole("button", { name: /Subir/ }));
    expect(enviarFalso).toHaveBeenLastCalledWith({ tipo: "comando_media", comando: "nav_voltar" });
  });

  it("trocar de modo escreve o modo na mesa (0 player, 1 gravador, 2 bluetooth, 3 coax)", async () => {
    logarComo("operador");
    render(<Midia />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("tab", { name: "Gravar" }));
    expect(enviarFalso).toHaveBeenLastCalledWith({ tipo: "definir", id: ID_MEDIA_MODO, valor: 1 });
    reiniciarComandos(); // o teste clica mais rápido que um dedo (a fila segura repetições em 40 ms)
    await u.click(screen.getByRole("tab", { name: "Coaxial" }));
    expect(enviarFalso).toHaveBeenLastCalledWith({ tipo: "definir", id: ID_MEDIA_MODO, valor: 3 });
  });

  it("o botão de tocar acompanha o que a mesa executou", () => {
    logarComo("operador");
    render(<Midia />);
    expect(screen.getByRole("button", { name: "Reproduzir ou pausar" }).textContent).toBe("▶ Tocar");
    act(() => comandoDeMidiaExecutado("play_pause"));
    expect(screen.getByRole("button", { name: "Reproduzir ou pausar" }).textContent).toBe("⏸ Pausar");
  });

  it("gravador: inicia, mostra o estado e para", async () => {
    logarComo("operador");
    render(<Midia />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("tab", { name: "Gravar" }));
    await u.click(screen.getByRole("button", { name: "Iniciar gravação estéreo" }));
    expect(enviarFalso).toHaveBeenLastCalledWith({ tipo: "comando_media", comando: "gravar_iniciar" });
    act(() => comandoDeMidiaExecutado("gravar_iniciar"));
    expect(screen.getByText("Gravando no pendrive…")).toBeTruthy();
    await u.click(screen.getByRole("button", { name: "Parar e salvar gravação" }));
    expect(enviarFalso).toHaveBeenLastCalledWith({ tipo: "comando_media", comando: "gravar_parar" });
  });

  it("som da mídia: o mute é invertido e vale para L e R; aberto de novo grava 1 nos dois", async () => {
    logarComo("operador");
    valorDe(idDigiMute(0)).value = 1;
    valorDe(idDigiMute(1)).value = 1;
    render(<Midia />);
    const botao = screen.getByRole("button", { name: "Mute da mídia (DIGI)" });
    expect(botao.textContent).toBe("Mutar a mídia");
    await userEvent.setup().click(botao);
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idDigiMute(0), valor: 0 });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idDigiMute(1), valor: 0 });
    act(() => {
      valorDe(idDigiMute(0)).value = 0;
      valorDe(idDigiMute(1)).value = 0;
    });
    expect(screen.getByRole("button", { name: "Mute da mídia (DIGI)" }).textContent).toBe("Mídia mutada");
  });

  it("som da mídia: o volume move o DIGI L e R juntos", () => {
    logarComo("operador");
    valorDe(idDigiFader(0)).value = 1000;
    valorDe(idDigiFader(1)).value = 1000;
    render(<Midia />);
    fireEvent.input(screen.getByLabelText("Volume da mídia (DIGI)"), { target: { value: String(valorParaPosicao(1200, 1300)) } });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idDigiFader(0), valor: 1200 });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idDigiFader(1), valor: 1200 });
  });

  it("no gravador o volume da mídia não aparece (a gravação é da saída principal, não do DIGI)", async () => {
    logarComo("operador");
    render(<Midia />);
    expect(screen.getByRole("button", { name: "Mute da mídia (DIGI)" })).toBeTruthy();
    await userEvent.setup().click(screen.getByRole("tab", { name: "Gravar" }));
    expect(screen.queryByRole("button", { name: "Mute da mídia (DIGI)" })).toBeNull();
  });

  it("sem a mesa lida, os botões do player ficam travados", () => {
    logarComo("operador");
    estadoLido.value = false;
    render(<Midia />);
    expect((screen.getByRole("button", { name: "Reproduzir ou pausar" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("Processamento do DIGI (gate, compressor, EQ)", () => {
  it("o botão do compressor grava L e R no mesmo valor", async () => {
    logarComo("operador");
    valorDe(idDigiProc("compressor")).value = 0;
    valorDe(espelhoDigi.get(idDigiProc("compressor"))!).value = 0;
    render(<DigiFx />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "Gate, comp e EQ do DIGI" }));
    await u.click(screen.getByRole("tab", { name: "Compressor" }));
    await u.click(screen.getByRole("switch", { name: "Ligar o compressor do DIGI" }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: 0x062d, valor: 1 });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: 0x066b, valor: 1 });
  });

  it("o bypass do EQ do DIGI: 1 = ativo, clicar grava 0 nos dois lados", async () => {
    logarComo("operador");
    valorDe(idDigiProc("eq_bypass")).value = 1;
    render(<DigiFx />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "Gate, comp e EQ do DIGI" }));
    await u.click(screen.getByRole("tab", { name: "EQ" }));
    await u.click(screen.getByRole("button", { name: "EQ ativo" }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: 0x0634, valor: 0 });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: 0x0672, valor: 0 });
  });

  it("a aba Entrada move atraso e fase do DIGI nos dois lados", async () => {
    logarComo("operador");
    valorDe(idDigiProc("atraso")).value = 5;
    valorDe(idDigiProc("fase")).value = 1;
    render(<DigiFx />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "Gate, comp e EQ do DIGI" }));
    await u.click(screen.getByRole("button", { name: "Aumentar 1 ms" }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: 0x062c, valor: 15 });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: 0x066a, valor: 15 });
    await u.click(screen.getByRole("button", { name: /Fase: normal/ }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: 0x0619, valor: 0 });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: 0x0657, valor: 0 });
  });
});
