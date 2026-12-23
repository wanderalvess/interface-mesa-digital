import { cleanup, render, screen, waitFor, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmacaoRaiz } from "../componentes/Confirmacao";
import { idCanal } from "../dominio/ids";
import { assistenteAberto, CHAVE_ASSISTENTE, esquecerRespostas, relerRespostas } from "../estado/assistenteCena";
import { mesaConectada } from "../estado/mesa";
import { json, limparEstado, logarComo, mesaLida, simularRest } from "../testes/util";
import { Cenas } from "./Cenas";

const rotas = (extra: Record<string, (c: unknown) => Response> = {}) => ({
  "GET /api/cenas": () => json({ cena_ativa: "", cenas: [] }),
  "GET /api/macros": () => json({ macros: [], desfazer: null }),
  "GET /api/cenas/protecao": () => json({ canais: [] }),
  ...extra,
});
const montar = () =>
  render(
    <>
      <Cenas />
      <ConfirmacaoRaiz />
    </>,
  );

beforeEach(() => {
  localStorage.clear();
  limparEstado();
  mesaLida();
  esquecerRespostas();
  assistenteAberto.value = false;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function ateOResumo(u: ReturnType<typeof userEvent.setup>) {
  await u.click(screen.getByRole("button", { name: "Montar cena com ajuda" }));
  await u.click(screen.getByRole("button", { name: "Só palavra" }));
  for (let i = 0; i < 4; i++) await u.click(screen.getByRole("button", { name: "Avançar" }));
}

describe("Assistente de cena", () => {
  it("quem não pode salvar cena não vê o botão", () => {
    simularRest(rotas());
    logarComo("basico", { cenas_carregar: true });
    montar();
    expect(screen.queryByRole("button", { name: "Montar cena com ajuda" })).toBeNull();
  });

  it("salva pela importação de cena, tudo mudo, sem carregar nada na mesa", async () => {
    const chamadas = simularRest(rotas({ "POST /api/cenas/importar": () => json({ nome: "Culto", ajustes: 1, descartados: 0 }) }));
    logarComo("operador");
    montar();
    const u = userEvent.setup();
    await ateOResumo(u);
    const salvar = screen.getByRole("button", { name: "Salvar cena" }) as HTMLButtonElement;
    expect(salvar.disabled).toBe(true); // sem nome
    expect(screen.queryByText(/nomes, ícones e cores nos canais/)).toBeNull(); // só para o administrador
    await u.type(screen.getByLabelText("Nome da cena"), "Culto");
    await u.click(salvar);
    await waitFor(() => expect(chamadas.some((c) => c.metodo === "POST")).toBe(true));
    const posts = chamadas.filter((c) => c.metodo !== "GET");
    expect(posts.map((c) => c.url)).toEqual(["/api/cenas/importar"]);
    const corpo = posts[0]!.corpo as { nome: string; valores: Record<string, number>; nomes_canais: object; substituir: boolean };
    expect(corpo).toMatchObject({ nome: "Culto", nomes_canais: {}, substituir: false });
    for (let c = 1; c <= 24; c++) expect(corpo.valores[String(idCanal(c, "mute"))]).toBe(0);
    await waitFor(() => expect(screen.getByRole("button", { name: "Montar cena com ajuda" })).toBeTruthy());
    expect(localStorage.getItem(CHAVE_ASSISTENTE)).toBeNull();
  });

  it("nome que já existe pergunta antes de substituir", async () => {
    let vez = 0;
    const chamadas = simularRest(rotas({ "POST /api/cenas/importar": () => (++vez === 1 ? json({ detail: "Já existe" }, 409) : json({ nome: "Culto", ajustes: 1, descartados: 0 })) }));
    logarComo("operador");
    montar();
    const u = userEvent.setup();
    await ateOResumo(u);
    await u.type(screen.getByLabelText("Nome da cena"), "Culto");
    await u.click(screen.getByRole("button", { name: "Salvar cena" }));
    await u.click(within(await screen.findByRole("dialog", { name: /Substituir a cena/ })).getByRole("button", { name: "Substituir" }));
    await waitFor(() => expect(chamadas.filter((c) => c.metodo === "POST").map((c) => (c.corpo as { substituir: boolean }).substituir)).toEqual([false, true]));
  });

  it("as respostas ficam no aparelho ao sair e o botão vira Continuar", async () => {
    simularRest(rotas());
    logarComo("operador");
    montar();
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "Montar cena com ajuda" }));
    await u.click(screen.getByRole("button", { name: "Pôr Baixo" }));
    await u.click(screen.getByRole("button", { name: "Avançar" }));
    await u.selectOptions(screen.getByLabelText("Canal de Baixo"), "9");
    await u.click(screen.getByRole("button", { name: "Fechar" }));
    relerRespostas(); // como se o app tivesse sido fechado e aberto
    await u.click(screen.getByRole("button", { name: "Continuar a cena que comecei" }));
    expect((screen.getByLabelText("Canal de Baixo") as HTMLSelectElement).value).toBe("9");
  });

  it("sem a mesa, monta tudo mas não salva", async () => {
    simularRest(rotas());
    logarComo("operador");
    mesaConectada.value = false;
    montar();
    const u = userEvent.setup();
    await ateOResumo(u);
    await u.type(screen.getByLabelText("Nome da cena"), "Culto");
    expect((screen.getByRole("button", { name: "Salvar cena" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/mesa desconectada/)).toBeTruthy();
  });

  it("o administrador confirma antes de trocar nomes, ícones e cores", async () => {
    const chamadas = simularRest(rotas({ "POST /api/cenas/importar": () => json({ nome: "Culto", ajustes: 1, descartados: 0 }) }));
    logarComo("admin");
    montar();
    const u = userEvent.setup();
    await ateOResumo(u);
    await u.type(screen.getByLabelText("Nome da cena"), "Culto");
    await u.click(screen.getByRole("checkbox", { name: /nomes, ícones e cores/ }));
    await u.click(screen.getByRole("button", { name: "Salvar cena" }));
    await u.click(within(await screen.findByRole("dialog", { name: /Trocar nomes/ })).getByRole("button", { name: "Cancelar" }));
    expect(chamadas.some((c) => c.metodo !== "GET")).toBe(false); // cancelar não salva nada
  });
});
