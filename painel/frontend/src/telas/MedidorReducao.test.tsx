import { act, cleanup, fireEvent, render, screen } from "@testing-library/preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.hoisted(() => vi.fn<(mensagem: unknown) => boolean>(() => true));
vi.mock("../estado/controlador", () => ({ canal48v: vi.fn(), enviar: (mensagem: unknown) => enviarFalso(mensagem), conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" }));

import { canalSelecionado, reiniciarCanal, secaoCanal } from "../estado/canal";
import { seguindo } from "../estado/espelho";
import { RENOVAR_REDUCAO_MS, SEM_RESPOSTA_REDUCAO_MS, VALIDADE_REDUCAO_MS, aoReceberReducao, medindoReducao, reducao } from "../estado/reducaoGanho";
import { limparEstado, logarComo, mesaLida, simularRest } from "../testes/util";
import { Canal } from "./Canal";

const pedidos = () => enviarFalso.mock.calls.map(([m]) => m as { tipo: string; canal?: number }).filter((m) => m.tipo.startsWith("gr_mesa"));
const medidor = (nome: "gate" | "compressor") => screen.getByRole("meter", { name: `Quanto o ${nome} está baixando o som` });
const tocar = (nome: string) => act(() => void fireEvent.click(screen.getByRole("button", { name: nome })));
const passar = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

beforeEach(() => {
  vi.useFakeTimers();
  limparEstado();
  reiniciarCanal();
  simularRest({});
  enviarFalso.mockClear();
  reducao.value = null;
  medindoReducao.value = false;
  seguindo.value = null;
  mesaLida();
  logarComo("operador");
  secaoCanal.value = "dinamica";
});
afterEach(() => {
  act(() => void cleanup()); // no act, para o "parar" da limpeza não cair no teste seguinte
  vi.useRealTimers();
  vi.unstubAllGlobals();
  seguindo.value = null;
});

describe("Medidor de redução do gate e do compressor", () => {
  it("abrir a aba não manda nada à mesa e diz que não há leitura", async () => {
    render(<Canal />);
    await passar(5000);
    expect(pedidos()).toEqual([]);
    expect(medidor("gate").getAttribute("aria-valuetext")).toBe("Sem leitura");
    expect(medidor("compressor").getAttribute("aria-valuetext")).toBe("Sem leitura");
  });

  it("ligar pede o canal, renova a cada 2 s e mostra os dois valores", async () => {
    render(<Canal />);
    tocar("Medir o gate");
    await passar(RENOVAR_REDUCAO_MS * 2 + 50);
    expect(pedidos()).toEqual([1, 1, 1].map((canal) => ({ tipo: "gr_mesa", canal })));
    act(() => aoReceberReducao({ tipo: "gr_mesa", canal: 1, gate: 84, comp: 6 }));
    expect(medidor("gate").getAttribute("aria-valuetext")).toBe("−84 dB");
    expect(medidor("compressor").getAttribute("aria-valuetext")).toBe("−6 dB");
    act(() => aoReceberReducao({ tipo: "gr_mesa", canal: 2, gate: 0, comp: 9 })); // outro canal não vale
    expect(medidor("compressor").getAttribute("aria-valuetext")).toBe("Sem leitura");
  });

  it("leitura velha some; sem resposta, a tela avisa", async () => {
    render(<Canal />);
    tocar("Medir o compressor");
    act(() => aoReceberReducao({ tipo: "gr_mesa", canal: 1, gate: 0, comp: 6 }));
    await passar(VALIDADE_REDUCAO_MS + 600);
    expect(medidor("compressor").getAttribute("aria-valuetext")).toBe("Sem leitura");
    await passar(SEM_RESPOSTA_REDUCAO_MS + 100);
    expect(screen.getAllByText("A mesa não respondeu ao medidor.").length).toBe(2);
  });

  it("outro aparelho medindo outro canal: explica em vez de mostrar valor", async () => {
    render(<Canal />);
    tocar("Medir o gate");
    act(() => aoReceberReducao({ tipo: "gr_mesa", canal: null, gate: null, comp: null, ocupado: 5 }));
    expect(screen.getAllByText(/A mesa está medindo o CH 5 em outro aparelho/).length).toBe(2);
    expect(medidor("gate").getAttribute("aria-valuetext")).toBe("Sem leitura");
  });

  it("trocar de canal para um e pede o outro; sair da aba para, desliga e não religa ao voltar", async () => {
    render(<Canal />);
    tocar("Medir o gate");
    await act(async () => void (canalSelecionado.value = 3));
    expect(pedidos()).toEqual([{ tipo: "gr_mesa", canal: 1 }, { tipo: "gr_mesa_parar" }, { tipo: "gr_mesa", canal: 3 }]);
    await act(async () => void (secaoCanal.value = "eq"));
    expect(pedidos().at(-1)).toEqual({ tipo: "gr_mesa_parar" });
    const n = pedidos().length;
    await act(async () => void (secaoCanal.value = "dinamica"));
    await passar(5000);
    expect(pedidos()).toHaveLength(n);
    expect(medindoReducao.value).toBe(false);
  });

  it("fechar a tela do canal para o medidor", async () => {
    const { unmount } = render(<Canal />);
    tocar("Medir o gate");
    await act(async () => unmount());
    expect(pedidos().at(-1)).toEqual({ tipo: "gr_mesa_parar" });
    expect(medindoReducao.value).toBe(false);
  });

  it("quem está seguindo outro aparelho não tem o botão nem pede nada", async () => {
    seguindo.value = { id: "x", nome: "Líder" } as unknown as typeof seguindo.value;
    medindoReducao.value = true;
    render(<Canal />);
    await passar(3000);
    expect(screen.queryByRole("button", { name: /Medir|Parar de medir/ })).toBeNull();
    expect(pedidos()).toEqual([]);
  });
});
