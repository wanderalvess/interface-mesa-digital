import { cleanup, render, screen, waitFor, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.hoisted(() => vi.fn<(mensagem: unknown) => boolean>(() => true));
vi.mock("../estado/controlador", () => ({ enviar: (mensagem: unknown) => enviarFalso(mensagem), conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" }));

import { BotaoSoloDca } from "../componentes/BotaoSoloDca";
import { ConfirmacaoRaiz } from "../componentes/Confirmacao";
import { ID_MODO_SOLO, idCanal, idDca } from "../dominio/ids";
import { avisos } from "../estado/avisos";
import { reiniciarCanal, visaoMixer } from "../estado/canal";
import { valorDe } from "../estado/mesa";
import { reiniciarSoloDca } from "../estado/soloDca";
import { limparEstado, logarComo, mesaLida } from "../testes/util";
import { Grupos } from "./Grupos";
import { Mixer, reiniciarMixer } from "./Mixer";

const PRE = 0x8000;
const solo = (c: number) => idCanal(c, "solo");
const escritas = () => enviarFalso.mock.calls.map((c) => c[0] as { tipo: string; id: number; valor: number }).filter((m) => m.tipo === "definir").map((m) => [m.id, m.valor]);
const botao = (k: number) => screen.getByRole("button", { name: new RegExp(`^Solo do DCA ${k}`) }) as HTMLButtonElement;
const montar = () =>
  render(
    <>
      <BotaoSoloDca k={1} />
      <BotaoSoloDca k={2} />
      <ConfirmacaoRaiz />
    </>,
  );

beforeEach(() => {
  limparEstado();
  reiniciarSoloDca();
  reiniciarCanal();
  reiniciarMixer();
  enviarFalso.mockClear();
  mesaLida();
  for (let c = 1; c <= 24; c++) valorDe(solo(c)).value = 0;
  for (let k = 1; k <= 4; k++) {
    valorDe(idDca(k, "mask_baixa")).value = 0;
    valorDe(idDca(k, "mask_alta")).value = 0;
  }
  valorDe(idDca(1, "mask_baixa")).value = 0b111; // CH 1 a 3
  valorDe(idDca(1, "mask_alta")).value = 0x0300 | 1; // CH 17, mais o DIGI (que não é canal e fica de fora)
  valorDe(ID_MODO_SOLO).value = 1; // vários juntos
  logarComo("operador");
});
afterEach(cleanup);

describe("Solo do DCA", () => {
  it("liga o solo dos canais do grupo, sem mexer no bit 15 (PRE do fone), e desliga só esses", async () => {
    valorDe(solo(2)).value = PRE; // fone em PRE
    valorDe(solo(9)).value = 1200; // fora do grupo, ligado à mão
    montar();
    const u = userEvent.setup();
    await u.click(botao(1));
    expect(escritas()).toEqual([[solo(1), 1200], [solo(2), PRE | 1200], [solo(3), 1200], [solo(17), 1200]]);
    await waitFor(() => expect(botao(1).getAttribute("aria-pressed")).toBe("true"));

    enviarFalso.mockClear();
    await u.click(botao(1));
    await waitFor(() => expect([1, 2, 3, 17, 9].map((c) => valorDe(solo(c)).value)).toEqual([0, PRE, 0, 0, 1200]));
    await waitFor(() => expect(botao(1).getAttribute("aria-pressed")).toBe("false"));
    expect(screen.queryByRole("dialog")).toBeNull(); // não trocou o modo, então não pergunta nada
  });

  it("canal que já estava em solo continua em solo ao desligar", async () => {
    valorDe(solo(3)).value = 1200;
    montar();
    const u = userEvent.setup();
    await u.click(botao(1));
    expect(escritas().map(([id]) => id)).toEqual([solo(1), solo(2), solo(17)]);
    await u.click(botao(1));
    expect(valorDe(solo(3)).value).toBe(1200);
    expect(valorDe(solo(1)).value).toBe(0);
  });

  it("canal em dois DCA só sai do solo quando os dois desligam", async () => {
    valorDe(idDca(2, "mask_baixa")).value = 0b1100; // CH 3 e 4
    montar();
    const u = userEvent.setup();
    await u.click(botao(1));
    await u.click(botao(2));
    await u.click(botao(1));
    expect([1, 3, 4].map((c) => valorDe(solo(c)).value)).toEqual([0, 1200, 1200]);
    await u.click(botao(2));
    expect([3, 4].map((c) => valorDe(solo(c)).value)).toEqual([0, 0]);
  });

  it("solo limpo por outro caminho apaga o botão e deixa de ser do DCA", async () => {
    montar();
    const u = userEvent.setup();
    await u.click(botao(1));
    for (const c of [1, 2, 3, 17]) valorDe(solo(c)).value = 0; // Limpar solo, ou outro aparelho
    await waitFor(() => expect(botao(1).getAttribute("aria-pressed")).toBe("false"));
    valorDe(solo(1)).value = 1200; // agora ligado à mão
    await u.click(botao(1));
    await u.click(botao(1));
    expect(valorDe(solo(1)).value).toBe(1200);
  });

  it("todos já em solo: avisa em vez de fingir que ligou", async () => {
    for (const c of [1, 2, 3, 17]) valorDe(solo(c)).value = 1200;
    montar();
    await userEvent.setup().click(botao(1));
    expect(escritas()).toEqual([]);
    expect(avisos.value.map((a) => a.texto).join()).toMatch(/já estavam em solo/);
  });

  it("grupo vazio, perfil sem canal do grupo, só leitura e mesa sem leitura: botão desabilitado", () => {
    montar();
    expect(botao(2).disabled).toBe(true);
    expect(botao(2).title).toMatch(/nenhum canal/);
    cleanup();
    logarComo("basico", { master: true, canais: [5] });
    montar();
    expect(botao(1).disabled).toBe(true);
    cleanup();
    logarComo("leitura");
    montar();
    expect(botao(1).disabled).toBe(true);
    cleanup();
    logarComo("operador");
    valorDe(ID_MODO_SOLO).value = undefined;
    montar();
    expect(botao(1).disabled).toBe(true);
  });

  it("perfil com parte dos canais liga só os dele", async () => {
    logarComo("basico", { master: true, canais: [2, 17] });
    montar();
    await userEvent.setup().click(botao(1));
    expect(escritas().map(([id]) => id)).toEqual([solo(2), solo(17)]);
  });
});

describe("Solo do DCA com a mesa em um por vez", () => {
  beforeEach(() => {
    valorDe(ID_MODO_SOLO).value = 0;
  });

  it("pergunta antes; cancelar não grava nada", async () => {
    montar();
    const u = userEvent.setup();
    await u.click(botao(1));
    const dialogo = await screen.findByRole("dialog", { name: "Ouvir vários canais juntos?" });
    expect(within(dialogo).getByText(/4 canais do DCA 1.*mesa inteira/)).toBeTruthy();
    expect(escritas()).toEqual([]);
    await u.click(within(dialogo).getByRole("button", { name: "Cancelar" }));
    expect(escritas()).toEqual([]);
    expect(botao(1).getAttribute("aria-pressed")).toBe("false");
  });

  it("confirmar troca o modo primeiro e depois liga; ao desligar oferece a volta", async () => {
    montar();
    const u = userEvent.setup();
    await u.click(botao(1));
    await u.click(await screen.findByRole("button", { name: "Trocar e ligar o solo" }));
    await waitFor(() => expect(escritas()).toHaveLength(5));
    expect(escritas()[0]).toEqual([ID_MODO_SOLO, 1]);

    await u.click(botao(1));
    const volta = await screen.findByRole("dialog", { name: /Voltar ao solo/ });
    expect(valorDe(ID_MODO_SOLO).value).toBe(1); // sem o sim, não volta
    await u.click(within(volta).getByRole("button", { name: "Voltar" }));
    await waitFor(() => expect(valorDe(ID_MODO_SOLO).value).toBe(0));
  });

  it("deixar vários juntos: não pergunta de novo", async () => {
    montar();
    const u = userEvent.setup();
    await u.click(botao(1));
    await u.click(await screen.findByRole("button", { name: "Trocar e ligar o solo" }));
    await waitFor(() => expect(botao(1).getAttribute("aria-pressed")).toBe("true"));
    await u.click(botao(1));
    await u.click(await screen.findByRole("button", { name: "Deixar vários juntos" }));
    await u.click(botao(1));
    await u.click(botao(1));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(valorDe(ID_MODO_SOLO).value).toBe(1);
  });

  it("grupo de um canal só não precisa trocar o modo", async () => {
    valorDe(idDca(1, "mask_baixa")).value = 0b10;
    valorDe(idDca(1, "mask_alta")).value = 0;
    montar();
    await userEvent.setup().click(botao(1));
    expect(escritas()).toEqual([[solo(2), 1200]]);
  });
});

describe("onde o solo do DCA aparece", () => {
  it("na tela Grupos e nas faixas de DCA do mixer", () => {
    render(<Grupos />);
    expect(screen.getAllByRole("button", { name: /^Solo do DCA/ })).toHaveLength(4);
    cleanup();
    visaoMixer.value = "geral";
    Object.defineProperty(window, "innerWidth", { configurable: true, value: 1400 });
    render(<Mixer />);
    expect(screen.getAllByRole("button", { name: /^Solo do DCA/ })).toHaveLength(4);
  });
});
