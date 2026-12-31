import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const tentarAgora = vi.hoisted(() => vi.fn());
vi.mock("./controlador", async () => {
  const { signal } = await import("@preact/signals");
  return { estadoWs: signal("aberto"), tentarAgora };
});

import { estadoWs } from "./controlador";
import { ligarRetomada, TEMPO_PARADO_MS } from "./retomada";
import { usuario } from "./sessao";

let visivel: DocumentVisibilityState = "visible";
let desligar: () => void;
const mudar = (v: DocumentVisibilityState) => {
  visivel = v;
  document.dispatchEvent(new Event("visibilitychange"));
};
const fora = (ms: number) => {
  mudar("hidden");
  vi.advanceTimersByTime(ms);
  mudar("visible");
};
const aparelho = (toque: boolean) => vi.stubGlobal("matchMedia", () => ({ matches: toque }));

beforeEach(() => {
  vi.useFakeTimers();
  tentarAgora.mockClear();
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visivel);
  estadoWs.value = "aberto";
  usuario.value = { id: "admin" } as unknown as typeof usuario.value;
  aparelho(true);
  desligar = ligarRetomada();
});
afterEach(() => {
  desligar();
  usuario.value = null;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("volta ao painel depois de bloquear a tela", () => {
  it("celular: refaz a conexão que parece aberta depois de um tempo parado", () => {
    fora(TEMPO_PARADO_MS);
    expect(tentarAgora).toHaveBeenCalledTimes(1);
  });
  it("saída rápida não derruba a conexão", () => {
    fora(TEMPO_PARADO_MS - 1);
    expect(tentarAgora).not.toHaveBeenCalled();
  });
  it("já caída: tenta na hora, sem esperar a próxima tentativa", () => {
    estadoWs.value = "reconectando";
    fora(100);
    expect(tentarAgora).toHaveBeenCalledTimes(1);
  });
  it("computador: trocar de aba não refaz a conexão aberta", () => {
    aparelho(false);
    fora(60_000);
    expect(tentarAgora).not.toHaveBeenCalled();
  });
  it("sem ninguém conectado não faz nada", () => {
    usuario.value = null;
    fora(60_000);
    expect(tentarAgora).not.toHaveBeenCalled();
  });
});
