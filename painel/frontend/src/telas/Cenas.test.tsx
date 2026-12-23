import { cleanup, render, screen, waitFor, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConfirmacaoRaiz } from "../componentes/Confirmacao";
import { avisos } from "../estado/avisos";
import { cenaAtiva, cenas, estadoLido, mesaConectada } from "../estado/mesa";
import { json, limparEstado, logarComo, mesaLida, simularRest } from "../testes/util";
import { Cenas } from "./Cenas";

const LISTA = [
  { nome: "Culto", meta: "Salva hoje" },
  { nome: "Ensaio", meta: "" },
];

function montar() {
  return render(
    <>
      <Cenas />
      <ConfirmacaoRaiz />
    </>,
  );
}

const rotas = (extra: Record<string, (c: unknown) => Response> = {}) => ({
  "GET /api/cenas": () => json({ cena_ativa: "Culto", cenas: LISTA }),
  "GET /api/macros": () => json({ macros: [], desfazer: null }),
  ...extra,
});

beforeEach(() => {
  limparEstado();
  mesaLida();
  cenas.value = LISTA;
  cenaAtiva.value = "Culto";
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Cenas: o que cada perfil vê", () => {
  it("quem só carrega vê Carregar, mas não salvar, renomear nem excluir", () => {
    simularRest(rotas());
    logarComo("basico", { cenas_carregar: true });
    montar();
    expect(screen.getByRole("button", { name: "Carregar" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Salvar posição atual/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Renomear" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Excluir cena/ })).toBeNull();
  });

  it("quem só salva vê salvar, renomear e excluir, mas não carregar", () => {
    simularRest(rotas());
    logarComo("basico", { cenas_salvar: true });
    montar();
    expect(screen.queryByRole("button", { name: "Carregar" })).toBeNull();
    expect(screen.getByRole("button", { name: /Salvar posição atual/ })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Renomear" }).length).toBe(2);
    expect(screen.getByRole("button", { name: "Excluir cena Ensaio" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Excluir cena Culto" })).toBeNull(); // a cena em uso não se exclui
  });

  it("a cena em uso aparece marcada", () => {
    simularRest(rotas());
    logarComo("operador");
    montar();
    expect(screen.getByText("Em uso")).toBeTruthy();
  });

  it("a cena em uso pode ser carregada de novo, avisando que desfaz as mudanças", async () => {
    simularRest(rotas());
    logarComo("operador");
    montar();
    await userEvent.setup().click(screen.getByRole("button", { name: "Carregar de novo" }));
    expect(screen.getByRole("dialog").textContent).toMatch(/desde que a cena foi salva será desfeito/);
  });
});

describe("Cenas: carregar", () => {
  it("com a mesa desconectada, avisa e não abre o diálogo", async () => {
    simularRest(rotas());
    logarComo("operador");
    mesaConectada.value = false;
    montar();
    await userEvent.setup().click(screen.getByRole("button", { name: "Carregar" }));
    expect(avisos.value[0]?.texto).toMatch(/mesa desconectada/);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("mesa ainda sem leitura completa: avisa para aguardar", async () => {
    simularRest(rotas());
    logarComo("operador");
    estadoLido.value = false;
    montar();
    await userEvent.setup().click(screen.getByRole("button", { name: "Carregar" }));
    expect(avisos.value[0]?.texto).toMatch(/lida por completo/);
  });

  it("pergunta antes e carrega a cena escolhida", async () => {
    const chamadas = simularRest(rotas({ "POST /api/cenas/Ensaio/carregar": () => json({ sucesso: true }) }));
    logarComo("operador");
    montar();
    const u = userEvent.setup();
    cenaAtiva.value = "Culto";
    await u.click(screen.getByRole("button", { name: "Carregar" }));
    const dialogo = await screen.findByRole("dialog", { name: "Carregar: Ensaio?" });
    await u.click(within(dialogo).getByRole("button", { name: "Carregar cena" }));
    await waitFor(() => expect(chamadas.find((c) => c.metodo === "POST")?.corpo).toEqual({ confirmar_48v: false }));
    await waitFor(() => expect(cenaAtiva.value).toBe("Ensaio"));
    await waitFor(() => expect(avisos.value.map((a) => a.texto)).toEqual(['Cena "Ensaio" carregada.'])); // o "Carregando…" sai no fim
  });

  it("cena que liga o 48 V só carrega depois de marcar que são condensador", async () => {
    let tentativa = 0;
    const chamadas = simularRest(
      rotas({
        "POST /api/cenas/Ensaio/carregar": () => {
          tentativa++;
          return tentativa === 1 ? json({ detalhe: "liga 48 V", canais_48v_ligar: [3, 5] }, 409) : json({ sucesso: true });
        },
      }),
    );
    logarComo("operador");
    montar();
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "Carregar" }));
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Carregar cena" }));

    const aviso = await screen.findByRole("dialog", { name: "Confirmar 48 V?" });
    expect(within(aviso).getByText(/canais 3, 5/)).toBeTruthy();
    const botao = within(aviso).getByRole("button", { name: "Carregar mesmo assim" }) as HTMLButtonElement;
    expect(botao.disabled).toBe(true);
    await u.click(within(aviso).getByLabelText("Confirmo que são condensador"));
    expect(botao.disabled).toBe(false);
    await u.click(botao);
    await waitFor(() => expect(chamadas.filter((c) => c.metodo === "POST").map((c) => c.corpo)).toEqual([{ confirmar_48v: false }, { confirmar_48v: true }]));
  });

  it("erro do servidor aparece em português", async () => {
    simularRest(rotas({ "POST /api/cenas/Ensaio/carregar": () => json({ detail: "Cena 'Ensaio' não encontrada." }, 404) }));
    logarComo("operador");
    montar();
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "Carregar" }));
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Carregar cena" }));
    await waitFor(() => expect(avisos.value.some((a) => a.tipo === "erro" && /não encontrada/.test(a.texto))).toBe(true));
  });
});

describe("Cenas: salvar, renomear e excluir", () => {
  it("salvar nova cena manda o nome digitado", async () => {
    const chamadas = simularRest(rotas({ "POST /api/cenas": () => json({ sucesso: true }) }));
    logarComo("operador");
    montar();
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: /Salvar posição atual/ }));
    const dialogo = await screen.findByRole("dialog", { name: "Salvar nova cena" });
    const salvar = within(dialogo).getByRole("button", { name: "Salvar cena" }) as HTMLButtonElement;
    expect(salvar.disabled).toBe(true); // sem nome
    await u.type(within(dialogo).getByLabelText("Nome da cena"), "  Páscoa ");
    await u.click(salvar);
    await waitFor(() => expect(chamadas.find((c) => c.metodo === "POST")?.corpo).toEqual({ nome: "Páscoa" }));
  });

  it("renomear manda o nome novo", async () => {
    const chamadas = simularRest(rotas({ "POST /api/cenas/Ensaio/renomear": () => json({ sucesso: true }) }));
    logarComo("operador");
    montar();
    const u = userEvent.setup();
    await u.click(screen.getAllByRole("button", { name: "Renomear" })[1]!);
    const dialogo = await screen.findByRole("dialog", { name: "Renomear cena" });
    const campo = within(dialogo).getByLabelText("Nome da cena");
    await u.clear(campo);
    await u.type(campo, "Ensaio geral");
    await u.click(within(dialogo).getByRole("button", { name: "Salvar nome" }));
    await waitFor(() => expect(chamadas.find((c) => c.metodo === "POST")?.corpo).toEqual({ novo_nome: "Ensaio geral" }));
  });

  it("excluir pede confirmação própria (nunca window.confirm)", async () => {
    const confirmNativo = vi.fn(() => true);
    const chamadas = simularRest(rotas({ "DELETE /api/cenas/Ensaio": () => json({ sucesso: true }) }));
    vi.stubGlobal("confirm", confirmNativo);
    logarComo("operador");
    montar();
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "Excluir cena Ensaio" }));
    const dialogo = await screen.findByRole("dialog", { name: "Excluir cena?" });
    expect(chamadas.some((c) => c.metodo === "DELETE")).toBe(false);
    await u.click(within(dialogo).getByRole("button", { name: "Excluir" }));
    await waitFor(() => expect(chamadas.some((c) => c.metodo === "DELETE" && c.url === "/api/cenas/Ensaio")).toBe(true));
    expect(confirmNativo).not.toHaveBeenCalled();
  });
});

describe("Cenas: canais protegidos", () => {
  it("o administrador liga o cadeado e a lista vai para o servidor", async () => {
    const chamadas = simularRest(
      rotas({
        "GET /api/cenas/protecao": () => json({ canais: [2] }),
        "PUT /api/cenas/protecao": (c) => json({ canais: (c as { canais: number[] }).canais }),
      }),
    );
    logarComo("admin");
    montar();
    const u = userEvent.setup();
    const botao = await screen.findByRole("button", { name: /Canal 1 .*livre/ });
    await u.click(botao);
    await waitFor(() => expect(chamadas.find((c) => c.metodo === "PUT")?.corpo).toEqual({ canais: [1, 2] }));
    await screen.findByRole("button", { name: /Canal 1 .*protegido/ });
  });

  it("quem não é administrador só vê, e a confirmação avisa dos canais protegidos", async () => {
    simularRest(rotas({ "GET /api/cenas/protecao": () => json({ canais: [2, 5] }) }));
    logarComo("operador");
    montar();
    const u = userEvent.setup();
    const preso = await screen.findByRole("button", { name: /Canal 2 .*protegido/ });
    expect((preso as HTMLButtonElement).disabled).toBe(true);
    await u.click(screen.getByRole("button", { name: "Carregar" }));
    const dialogo = await screen.findByRole("dialog", { name: "Carregar: Ensaio?" });
    expect(within(dialogo).getByText(/2 canais protegidos ficam como estão/)).toBeTruthy();
  });
});
