import { cleanup, render, screen, waitFor } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AchadoMesa, RespostaProcuraMesa } from "../api/tipos";
import { avisos } from "../estado/avisos";
import { ipMesa } from "../estado/mesa";
import { limparEstado, logarComo } from "../testes/util";
import { ModalConectarMesa } from "./sistema/Pequenos";

const achado = (mud: Partial<AchadoMesa> = {}): AchadoMesa => ({ ip: "192.168.1.1", porta: 8088, confirmada: true, conectada: false, configurada: false, tempo_ms: 3, rotulo: "cabo de rede", ...mud });
const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status });

type Chamada = { metodo: string; url: string; corpo: unknown };

function simular(procura: () => Response) {
  const chamadas: Chamada[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      chamadas.push({ metodo: init?.method ?? "GET", url, corpo: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (url === "/api/mesa/procurar") return procura();
      if (url === "/api/mesa/conectar") return json({ sucesso: true, mesa_encontrada: true, ip: "x", porta: 8088, tempo_resposta_ms: 1, modelo: "", firmware: "", mensagem: "ok" });
      return json({}, 404);
    }),
  );
  return chamadas;
}
const resposta = (achados: AchadoMesa[], redes = ["192.168.0.0/24"]): RespostaProcuraMesa => ({ achados, redes, porta: 8088, tempo_s: 2.1 });
const montar = (aoFechar = () => undefined) => render(<ModalConectarMesa aoFechar={aoFechar} />);
const procurar = async (u: ReturnType<typeof userEvent.setup>) => u.click(screen.getByRole("button", { name: "Procurar a mesa na rede" }));

beforeEach(() => {
  limparEstado();
  logarComo("admin");
  avisos.value = [];
  ipMesa.value = "10.9.9.9";
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Procurar a mesa na rede", () => {
  it("achou a mesa: mostra onde está e usa com um toque (grava o endereço)", async () => {
    const chamadas = simular(() => json(resposta([achado()])));
    const fechou = vi.fn();
    const u = userEvent.setup();
    montar(fechou);
    await procurar(u);
    expect(await screen.findByText("192.168.1.1")).toBeTruthy();
    expect(screen.getByText("Mesa AXIOS24S confirmada")).toBeTruthy();
    expect(screen.getByText(/1 aparelho encontrado em 2,1 s/)).toBeTruthy();

    await u.click(screen.getByRole("button", { name: "Usar a mesa 192.168.1.1" }));
    await waitFor(() => expect(fechou).toHaveBeenCalled());
    const conectar = chamadas.find((c) => c.url === "/api/mesa/conectar");
    expect(conectar?.corpo).toMatchObject({ ip: "192.168.1.1", apenas_testar: false });
    expect(ipMesa.value).toBe("192.168.1.1");
  });

  it("não confirmada: só preenche o campo, quem decide é a pessoa", async () => {
    const chamadas = simular(() => json(resposta([achado({ ip: "192.168.0.77", confirmada: false, rotulo: "rede local" })])));
    const u = userEvent.setup();
    montar();
    await procurar(u);
    expect(await screen.findByText(/não deu para confirmar/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Usar a mesa 192.168.0.77" })).toBeNull();
    await u.click(screen.getByRole("button", { name: "Escolher 192.168.0.77" }));
    expect((screen.getByLabelText("Endereço IP da mesa") as HTMLInputElement).value).toBe("192.168.0.77");
    expect(chamadas.some((c) => c.url === "/api/mesa/conectar")).toBe(false); // nada foi trocado
  });

  it("a mesa em uso aparece sem botão de trocar", async () => {
    simular(() => json(resposta([achado({ conectada: true, configurada: true })])));
    const u = userEvent.setup();
    montar();
    await procurar(u);
    expect(await screen.findByText("Mesa em uso agora")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Usar a mesa|Escolher/ })).toBeNull();
  });

  it("não achou nada: explica onde procurou e o que conferir", async () => {
    simular(() => json(resposta([], ["192.168.0.0/24", "172.18.128.0/24"])));
    const u = userEvent.setup();
    montar();
    await procurar(u);
    const msg = (await screen.findByText(/Não achei a mesa/)).textContent ?? "";
    expect(msg).toMatch(/192\.168\.0\.0\/24, 172\.18\.128\.0\/24/);
    expect(msg).toMatch(/AXIOS24S/);
  });

  it("enquanto procura, o botão fica ocupado e não dispara duas buscas", async () => {
    let liberar: (r: Response) => void = () => undefined;
    const chamadas = simular(() => {
      throw new Error("não usado");
    });
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string, init?: RequestInit) => {
        chamadas.push({ metodo: init?.method ?? "GET", url, corpo: undefined });
        return new Promise<Response>((r) => (liberar = r));
      }),
    );
    const u = userEvent.setup();
    montar();
    await procurar(u);
    const botao = await screen.findByRole("button", { name: /Procurando/ });
    expect((botao as HTMLButtonElement).disabled).toBe(true);
    await u.click(botao);
    expect(chamadas.filter((c) => c.url === "/api/mesa/procurar")).toHaveLength(1);
    liberar(json(resposta([])));
    expect(await screen.findByText(/Não achei a mesa/)).toBeTruthy();
  });

  it("erro do servidor (busca já em andamento) vira mensagem em português", async () => {
    simular(() => json({ detail: "Já estou procurando. Espere terminar." }, 409));
    const u = userEvent.setup();
    montar();
    await procurar(u);
    expect(await screen.findByText("Já estou procurando. Espere terminar.")).toBeTruthy();
  });
});
