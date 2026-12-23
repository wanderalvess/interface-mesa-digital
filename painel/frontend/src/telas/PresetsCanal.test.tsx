import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AjustesCanal, Preset } from "../api/tipos";
import { ConfirmacaoRaiz } from "../componentes/Confirmacao";
import { avisos } from "../estado/avisos";
import { presetsParaDesfazer } from "../estado/canal";
import { estadoLido } from "../estado/mesa";
import { PresetsCanal } from "./PresetsCanal";

const NEUTRO: AjustesCanal = {
  eq: [100, 400, 1000, 3000, 10000].map((f) => ({ freq_hz: f, ganho_db: 0, q: 1 })),
  gate: { ligado: false, threshold_db: -80 },
  compressor: { ligado: false, threshold_db: 0, ratio: 1, ratio_infinito: false, attack_ms: 10, release_ms: 500, ganho_db: 0 },
  corta_graves_sugerido_hz: null,
};
const VOZ: Preset = {
  id: "fabrica-voz-masculina",
  nome: "Voz masculina",
  categoria: "Voz",
  descricao: "Clareza na voz.",
  fabrica: true,
  ajustes: { ...NEUTRO, eq: NEUTRO.eq.map((b, i) => (i === 3 ? { ...b, freq_hz: 3500, ganho_db: 2 } : b)), corta_graves_sugerido_hz: 100 },
};
const BUMBO: Preset = { id: "fabrica-bumbo", nome: "Bumbo", categoria: "Bateria", descricao: "", fabrica: true, ajustes: { ...NEUTRO, gate: { ligado: true, threshold_db: -40 } } };
const MEU: Preset = { id: "meu-pastor", nome: "Voz do pastor", categoria: "Meus", descricao: "", fabrica: false, ajustes: NEUTRO };

const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status });

function simular(op: { meus?: Preset[]; anterior?: AjustesCanal | null } = {}) {
  const chamadas: Array<{ metodo: string; url: string; corpo: unknown }> = [];
  let meus = op.meus ?? [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const metodo = init?.method ?? "GET";
      const corpo = init?.body ? JSON.parse(String(init.body)) : undefined;
      chamadas.push({ metodo, url, corpo });
      if (url === "/api/presets" && metodo === "GET") return json({ fabrica: [VOZ, BUMBO], meus });
      if (url === "/api/presets" && metodo === "POST") {
        const p = { ...(corpo as Preset), id: "meu-novo", fabrica: false };
        meus = [...meus, p];
        return json({ sucesso: true, preset: p });
      }
      if (url.startsWith("/api/presets/") && metodo === "DELETE") {
        meus = meus.filter((p) => !url.endsWith(p.id));
        return json({ sucesso: true });
      }
      if (url === "/api/canal/3/ajustes" && metodo === "GET") return json({ canal: 3, ajustes: NEUTRO });
      if (url === "/api/canal/3/ajustes" && metodo === "POST") return json({ sucesso: true, escritos: 23, anterior: op.anterior === undefined ? NEUTRO : op.anterior });
      return json({ detail: "não esperado" }, 404);
    }),
  );
  return chamadas;
}

const montar = () =>
  render(
    <>
      <PresetsCanal c={3} />
      <ConfirmacaoRaiz />
    </>,
  );

beforeEach(() => {
  estadoLido.value = true;
  avisos.value = [];
  presetsParaDesfazer.value = {};
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("PresetsCanal", () => {
  it("lista os de fábrica por categoria e explica o preset escolhido", async () => {
    simular();
    montar();
    const lista = (await screen.findByLabelText("Escolher preset")) as HTMLSelectElement;
    expect([...lista.querySelectorAll("optgroup")].map((g) => g.label)).toEqual(["Voz", "Bateria"]);
    expect(lista.value).toBe("fabrica-voz-masculina");
    expect(screen.getByText("EQ: 3,5 kHz +2,0 dB")).toBeTruthy();
    expect(screen.getByText(/Corta-graves: ajuste em 100 Hz na aba HP/)).toBeTruthy();
    // de fábrica não tem exportar nem excluir
    expect(screen.queryByRole("button", { name: "Excluir" })).toBeNull();
  });

  it("aplicar pede confirmação, manda os ajustes e oferece Desfazer com o que era antes", async () => {
    const chamadas = simular({ anterior: BUMBO.ajustes });
    const u = userEvent.setup();
    montar();
    await u.click(await screen.findByRole("button", { name: "Aplicar no CH 3" }));
    expect(chamadas.filter((c) => c.metodo === "POST")).toHaveLength(0); // ainda não confirmou
    await u.click(screen.getByRole("button", { name: "Aplicar" }));
    await waitFor(() => expect(chamadas.some((c) => c.metodo === "POST" && c.url === "/api/canal/3/ajustes")).toBe(true));
    expect(chamadas.find((c) => c.metodo === "POST")?.corpo).toEqual({ ajustes: VOZ.ajustes });

    await u.click(await screen.findByRole("button", { name: "Desfazer" }));
    await waitFor(() => expect(chamadas.filter((c) => c.metodo === "POST")).toHaveLength(2));
    expect(chamadas.filter((c) => c.metodo === "POST")[1]?.corpo).toEqual({ ajustes: BUMBO.ajustes });
    await waitFor(() => expect(screen.queryByRole("button", { name: "Desfazer" })).toBeNull());
  });

  it("o Desfazer continua lá ao sair e voltar para o canal, e não aparece em outro canal", async () => {
    const chamadas = simular({ anterior: BUMBO.ajustes });
    const u = userEvent.setup();
    const { unmount } = montar();
    await u.click(await screen.findByRole("button", { name: "Aplicar no CH 3" }));
    await u.click(screen.getByRole("button", { name: "Aplicar" }));
    await screen.findByRole("button", { name: "Desfazer" });
    unmount();
    const outro = render(<PresetsCanal c={4} />);
    await screen.findByRole("button", { name: "Aplicar no CH 4" });
    expect(screen.queryByRole("button", { name: "Desfazer" })).toBeNull();
    outro.unmount();
    montar();
    await u.click(await screen.findByRole("button", { name: "Desfazer" }));
    await waitFor(() => expect(chamadas.filter((c) => c.metodo === "POST")).toHaveLength(2));
    expect(chamadas.filter((c) => c.metodo === "POST")[1]?.corpo).toEqual({ ajustes: BUMBO.ajustes });
  });

  it("aplicar só o EQ mantém gate e compressor como o canal está agora", async () => {
    const chamadas = simular();
    const u = userEvent.setup();
    montar();
    await u.click(await screen.findByRole("button", { name: "Só o EQ" }));
    await u.click(screen.getByRole("button", { name: "Aplicar no CH 3" }));
    await u.click(screen.getByRole("button", { name: "Aplicar" }));
    await waitFor(() => expect(chamadas.some((c) => c.metodo === "POST" && c.url === "/api/canal/3/ajustes")).toBe(true));
    expect(chamadas.find((c) => c.metodo === "POST")?.corpo).toEqual({ ajustes: { ...NEUTRO, eq: VOZ.ajustes.eq } });
  });

  it("aplicar só gate e compressor troca só essas partes", async () => {
    const chamadas = simular();
    const u = userEvent.setup();
    montar();
    await u.selectOptions(await screen.findByLabelText("Escolher preset"), "fabrica-bumbo");
    await u.click(screen.getByRole("button", { name: "Só gate e compressor" }));
    await u.click(screen.getByRole("button", { name: "Aplicar no CH 3" }));
    await u.click(screen.getByRole("button", { name: "Aplicar" }));
    await waitFor(() => expect(chamadas.some((c) => c.metodo === "POST" && c.url === "/api/canal/3/ajustes")).toBe(true));
    expect(chamadas.find((c) => c.metodo === "POST")?.corpo).toEqual({ ajustes: { ...NEUTRO, gate: BUMBO.ajustes.gate, compressor: BUMBO.ajustes.compressor } });
  });

  it("a busca filtra a lista sem acento e avisa quando nada combina", async () => {
    simular();
    const u = userEvent.setup();
    montar();
    const lista = (await screen.findByLabelText("Escolher preset")) as HTMLSelectElement;
    await u.type(screen.getByLabelText("Buscar preset"), "BATERIA");
    expect([...lista.querySelectorAll("option")].map((o) => o.textContent)).toEqual(["Bumbo"]);
    await u.clear(screen.getByLabelText("Buscar preset"));
    await u.type(screen.getByLabelText("Buscar preset"), "xyz");
    expect(screen.getByText(/Nenhum preset com/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Aplicar no CH 3" })).toBeNull();
  });

  it("buscar troca o preset escolhido junto com a lista: o texto e o Aplicar são do que aparece", async () => {
    const chamadas = simular();
    const u = userEvent.setup();
    montar();
    const lista = (await screen.findByLabelText("Escolher preset")) as HTMLSelectElement;
    expect(screen.getByText("Clareza na voz.")).toBeTruthy();
    await u.type(screen.getByLabelText("Buscar preset"), "bumbo");
    expect(lista.value).toBe("fabrica-bumbo");
    expect(screen.queryByText("Clareza na voz.")).toBeNull();
    expect(screen.getByText(/Gate: corta o que ficar abaixo de/)).toBeTruthy();
    await u.clear(screen.getByLabelText("Buscar preset"));
    expect(lista.value).toBe("fabrica-bumbo");
    await u.click(screen.getByRole("button", { name: "Aplicar no CH 3" }));
    expect(screen.getByText('Aplicar "Bumbo" no CH 3?')).toBeTruthy();
    await u.click(screen.getByRole("button", { name: "Aplicar" }));
    await waitFor(() => expect(chamadas.find((x) => x.metodo === "POST")?.corpo).toMatchObject({ ajustes: { gate: { ligado: true } } }));
  });

  it("cancelar a confirmação não aplica nada", async () => {
    const chamadas = simular();
    const u = userEvent.setup();
    montar();
    await u.click(await screen.findByRole("button", { name: "Aplicar no CH 3" }));
    await u.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(chamadas.filter((c) => c.metodo === "POST")).toHaveLength(0);
  });

  it("sem leitura do canal o servidor não devolve 'anterior': avisa que não dá para desfazer", async () => {
    simular({ anterior: null });
    const u = userEvent.setup();
    montar();
    await u.click(await screen.findByRole("button", { name: "Aplicar no CH 3" }));
    await u.click(screen.getByRole("button", { name: "Aplicar" }));
    expect(await screen.findByText(/Não dá para desfazer/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Desfazer" })).toBeNull();
  });

  it("com a mesa ainda não lida, aplicar e salvar ficam travados", async () => {
    simular();
    estadoLido.value = false;
    montar();
    expect(((await screen.findByRole("button", { name: "Aplicar no CH 3" })) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Salvar o CH 3 como preset" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("salvar o canal como preset lê os ajustes atuais e grava com o nome dado", async () => {
    const chamadas = simular();
    const u = userEvent.setup();
    montar();
    await u.click(await screen.findByRole("button", { name: "Salvar o CH 3 como preset" }));
    await u.type(screen.getByLabelText("Nome do preset"), "Voz do pastor");
    await u.click(screen.getByRole("button", { name: "Salvar preset" }));
    await waitFor(() => expect(chamadas.some((c) => c.metodo === "POST" && c.url === "/api/presets")).toBe(true));
    const post = chamadas.find((c) => c.metodo === "POST" && c.url === "/api/presets");
    expect(post?.corpo).toMatchObject({ nome: "Voz do pastor", categoria: "Meus", ajustes: NEUTRO });
    expect(chamadas.some((c) => c.metodo === "GET" && c.url === "/api/canal/3/ajustes")).toBe(true);
    expect(((await screen.findByLabelText("Escolher preset")) as HTMLSelectElement).value).toBe("meu-novo");
  });

  it("meus presets: exportar baixa um arquivo e excluir pede confirmação", async () => {
    const chamadas = simular({ meus: [MEU] });
    const criarUrl = vi.fn(() => "blob:teste");
    vi.stubGlobal("URL", { ...URL, createObjectURL: criarUrl, revokeObjectURL: vi.fn() });
    const u = userEvent.setup();
    montar();
    fireEvent.change(await screen.findByLabelText("Escolher preset"), { target: { value: "meu-pastor" } });
    await u.click(await screen.findByRole("button", { name: "Exportar" }));
    expect(criarUrl).toHaveBeenCalledOnce();
    await u.click(screen.getByRole("button", { name: "Excluir" }));
    await u.click(screen.getAllByRole("button", { name: "Excluir" }).at(-1)!); // botão do diálogo
    await waitFor(() => expect(chamadas.some((c) => c.metodo === "DELETE" && c.url === "/api/presets/meu-pastor")).toBe(true));
  });

  it("importar arquivo que não é preset mostra o erro e não grava", async () => {
    const chamadas = simular();
    montar();
    const entrada = (await screen.findByLabelText("Arquivo de preset para importar")) as HTMLInputElement;
    const ruim = new File(["isso não é json"], "x.json", { type: "application/json" });
    fireEvent.change(entrada, { target: { files: [ruim] } });
    await waitFor(() => expect(avisos.value.some((a) => /não é um JSON válido/.test(a.texto))).toBe(true));
    expect(chamadas.some((c) => c.metodo === "POST")).toBe(false);
  });

  it("importar arquivo bom grava o preset", async () => {
    const chamadas = simular();
    montar();
    const entrada = (await screen.findByLabelText("Arquivo de preset para importar")) as HTMLInputElement;
    const bom = new File([JSON.stringify({ tipo: "preset-canal-axios24s", versao: 1, nome: "Baixo da Ana", categoria: "Instrumentos", ajustes: NEUTRO })], "b.json");
    fireEvent.change(entrada, { target: { files: [bom] } });
    await waitFor(() => expect(chamadas.some((c) => c.metodo === "POST" && c.url === "/api/presets")).toBe(true));
    expect(chamadas.find((c) => c.metodo === "POST")?.corpo).toMatchObject({ nome: "Baixo da Ana", categoria: "Instrumentos" });
  });
});
