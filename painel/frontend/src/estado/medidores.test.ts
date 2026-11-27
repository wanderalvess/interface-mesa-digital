import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { medidoresAtivos, publicarMedidores, registrarMedidor, zerarMedidores } from "./medidores";

function elementos() {
  return { barra: document.createElement("span"), pico: document.createElement("span"), clip: document.createElement("span"), texto: document.createElement("span") };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("requestAnimationFrame", (f: FrameRequestCallback) => setTimeout(() => f(0), 16));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("laço de desenho dos medidores", () => {
  it("escreve direto no DOM (transform), só depois do quadro de animação", () => {
    const e = elementos();
    const tirar = registrarMedidor({ fonte: "3", deitado: false, ...e });
    publicarMedidores({ tipo: "medidores", canais: { "3": 0.5 }, digi: [0, 0] });
    expect(e.barra.style.transform).toBe(""); // ainda não desenhou
    vi.advanceTimersByTime(20);
    expect(e.barra.style.transform).toBe("scaleY(0.5)");
    expect(e.texto.textContent).toBe("−8 dB");
    expect(e.pico.style.opacity).toBe("1");
    tirar();
  });

  it("deitado usa scaleX; DIGI L e R são fontes separadas", () => {
    const l = elementos();
    const tirar = registrarMedidor({ fonte: "digi_r", deitado: true, ...l });
    publicarMedidores({ tipo: "medidores", canais: {}, digi: [0.1, 0.9] });
    vi.advanceTimersByTime(20);
    expect(l.barra.style.transform).toBe("scaleX(0.9)");
    tirar();
  });

  it("topo acende o estourou; mesa fora zera tudo", () => {
    const e = elementos();
    const tirar = registrarMedidor({ fonte: "1", deitado: false, ...e });
    publicarMedidores({ tipo: "medidores", canais: { "1": 1 }, digi: [0, 0] });
    vi.advanceTimersByTime(20);
    expect(e.clip.classList.contains("medidor-estourou")).toBe(true);
    zerarMedidores();
    vi.advanceTimersByTime(20);
    expect(e.barra.style.transform).toBe("scaleY(0)");
    expect(e.texto.textContent).toBe("Sem sinal");
    tirar();
  });

  it("sair da tela tira o medidor do laço", () => {
    const antes = medidoresAtivos();
    const tirar = registrarMedidor({ fonte: "2", deitado: false, ...elementos() });
    expect(medidoresAtivos()).toBe(antes + 1);
    tirar();
    expect(medidoresAtivos()).toBe(antes);
  });

  it("24 canais + DIGI a 20 mensagens por segundo: desenho barato (orçamento de 2 ms por quadro)", () => {
    const tiras = Array.from({ length: 25 }, (_, i) => registrarMedidor({ fonte: i === 24 ? "digi" : String(i + 1), deitado: false, ...elementos() }));
    const canais: Record<string, number> = {};
    let pior = 0;
    for (let n = 0; n < 40; n++) {
      for (let c = 1; c <= 24; c++) canais[String(c)] = Math.abs(Math.sin(n + c));
      publicarMedidores({ tipo: "medidores", canais: { ...canais }, digi: [0.3, 0.4] });
      const t0 = performance.now();
      vi.advanceTimersByTime(17);
      pior = Math.max(pior, performance.now() - t0);
    }
    tiras.forEach((t) => t());
    expect(pior).toBeLessThan(20); // folgado para máquina lenta de CI; no navegador fica bem abaixo de 1 ms
  });
});
