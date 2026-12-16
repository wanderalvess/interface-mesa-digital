import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AchadoMesa } from "../api/tipos";
import { json, limparEstado, logarComo, simularRest } from "../testes/util";
import { avisos } from "./avisos";
import { ESPERA_PRIMEIRA_PROCURA_MS, INTERVALO_PROCURAS_MS, escolherSugestao, iniciarProcuraAutomatica, procurandoSozinho, sugestaoMesa } from "./conexaoMesa";
import { estadoWs } from "./controlador";
import { ipMesa, mesaConectada } from "./mesa";

const A = (ip: string, extra: Partial<AchadoMesa> = {}): AchadoMesa => ({ ip, porta: 8088, confirmada: true, conectada: false, configurada: false, tempo_ms: 3, rotulo: "x", ...extra });
const busca = (achados: AchadoMesa[]) => json({ achados, redes: ["192.168.1.0/24"], tempo_s: 1, tentados: 5 });

describe("escolherSugestao", () => {
  it("prefere uma mesa confirmada em outro endereço", () => {
    const s = escolherSugestao([A("192.168.1.1", { configurada: true }), A("172.14.45.1")], "192.168.1.1");
    expect(s?.tipo).toBe("outro_endereco");
    expect(s?.achado.ip).toBe("172.14.45.1");
  });
  it("mesa que responde só no endereço salvo: está ocupada (outro controle)", () => {
    const s = escolherSugestao([A("192.168.1.1", { configurada: true })], "192.168.1.1");
    expect(s?.tipo).toBe("ocupada");
  });
  it("ignora o que não foi confirmado como mesa e o que já está em uso", () => {
    expect(escolherSugestao([A("10.0.0.5", { confirmada: false }), A("172.14.45.1", { conectada: true })], "192.168.1.1")).toBeNull();
    expect(escolherSugestao([], "192.168.1.1")).toBeNull();
  });
  it("mesa de outro modelo (ex.: AXIOS32) nunca vira sugestão de um toque", () => {
    expect(escolherSugestao([A("172.14.30.1", { modelo: "AXIOS32" })], "192.168.1.1")).toBeNull();
    const s = escolherSugestao([A("172.14.30.1", { modelo: "AXIOS32" }), A("172.14.45.1", { modelo: "AXIOS24S" })], "192.168.1.1");
    expect(s?.achado.ip).toBe("172.14.45.1");
  });
});

describe("procura automática", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: false });
    limparEstado();
    estadoWs.value = "aberto";
    mesaConectada.value = false;
    ipMesa.value = "192.168.1.1";
    sugestaoMesa.value = null;
    procurandoSozinho.value = false;
    avisos.value = [];
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("depois de alguns segundos sem a mesa, procura sozinho e sugere a que achou (e avisa num balão)", async () => {
    const chamadas = simularRest({ "POST /api/mesa/procurar": () => busca([A("172.14.45.1")]) });
    logarComo("admin");
    const parar = iniciarProcuraAutomatica();
    await vi.advanceTimersByTimeAsync(ESPERA_PRIMEIRA_PROCURA_MS - 100);
    expect(chamadas.length).toBe(0); // ainda não: dá tempo de a mesa voltar sozinha
    await vi.advanceTimersByTimeAsync(300);
    expect(chamadas.filter((c) => c.url === "/api/mesa/procurar")).toHaveLength(1);
    expect(sugestaoMesa.value?.achado.ip).toBe("172.14.45.1");
    expect(avisos.value.some((a) => a.texto.includes("172.14.45.1"))).toBe(true);
    // nunca troca o endereço sozinho
    expect(ipMesa.value).toBe("192.168.1.1");
    expect(chamadas.some((c) => c.url === "/api/mesa/conectar")).toBe(false);
    parar();
  });

  it("se não achar, tenta de novo depois de um intervalo (sem ficar martelando a rede)", async () => {
    const chamadas = simularRest({ "POST /api/mesa/procurar": () => busca([]) });
    logarComo("admin");
    const parar = iniciarProcuraAutomatica();
    await vi.advanceTimersByTimeAsync(ESPERA_PRIMEIRA_PROCURA_MS + 100);
    expect(chamadas).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(INTERVALO_PROCURAS_MS - 1000);
    expect(chamadas).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(2000);
    expect(chamadas).toHaveLength(2);
    parar();
  });

  it("só o administrador procura (a rota é dele)", async () => {
    const chamadas = simularRest({ "POST /api/mesa/procurar": () => busca([A("172.14.45.1")]) });
    logarComo("operador");
    const parar = iniciarProcuraAutomatica();
    await vi.advanceTimersByTimeAsync(ESPERA_PRIMEIRA_PROCURA_MS * 3);
    expect(chamadas).toHaveLength(0);
    parar();
  });

  it("se a mesa volta antes da procura, cancela e limpa a sugestão", async () => {
    const chamadas = simularRest({ "POST /api/mesa/procurar": () => busca([A("172.14.45.1")]) });
    logarComo("admin");
    const parar = iniciarProcuraAutomatica();
    await vi.advanceTimersByTimeAsync(3000);
    mesaConectada.value = true;
    await vi.advanceTimersByTimeAsync(ESPERA_PRIMEIRA_PROCURA_MS * 2);
    expect(chamadas).toHaveLength(0);
    expect(sugestaoMesa.value).toBeNull();
    parar();
  });
});
