import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.hoisted(() => vi.fn<(mensagem: unknown) => boolean>(() => true));
vi.mock("../estado/controlador", () => ({ enviar: (mensagem: unknown) => enviarFalso(mensagem), conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão",
  // com o servidor do PC (o caso deste teste) o controlador repassa para a rota REST
  zerarEqMaster: async (lado?: "lr" | "l" | "r") => { await (await import("../api/rest")).api.zerarEqMaster(lado); },
}));

import { ConfirmacaoRaiz } from "../componentes/Confirmacao";
import { IDS_GEQ_MASTER_ON, ID_LINK_MAIN, idCanal, idEqCanal, idEqMaster, idEqMasterBanda, idGeqMaster } from "../dominio/ids";
import { reiniciarCanal } from "../estado/canal";
import { valorDe } from "../estado/mesa";
import { json, limparEstado, logarComo, mesaLida, simularRest } from "../testes/util";
import { EqCanal } from "./EqCanal";
import { EqSaida } from "./EqSaida";
import { Medicao } from "./Medicao";

beforeEach(() => {
  limparEstado();
  reiniciarCanal();
  enviarFalso.mockClear();
  mesaLida();
  logarComo("operador");
  for (const lado of ["l", "r"] as const) {
    valorDe(idEqMaster(lado, "bypass")).value = 1;
    for (let b = 1; b <= 7; b++) valorDe(idEqMasterBanda(lado, "ganho", b)).value = 500;
    for (let b = 1; b <= 15; b++) valorDe(idGeqMaster(lado, b)).value = 500;
  }
  IDS_GEQ_MASTER_ON.forEach((id) => (valorDe(id).value = 1));
  for (let b = 1; b <= 5; b++) {
    valorDe(idEqCanal(1, "freq", b)).value = [100, 400, 1000, 3000, 10000][b - 1]!;
    valorDe(idEqCanal(1, "ganho", b)).value = 500;
    valorDe(idEqCanal(1, "q", b)).value = 100;
  }
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const comConfirmacao = (el: preact.JSX.Element) =>
  render(
    <>
      {el}
      <ConfirmacaoRaiz />
    </>,
  );

describe("EQ da saída", () => {
  it("bypass escreve L e R (1 = EQ ativo, 0 = desligado)", async () => {
    comConfirmacao(<EqSaida />);
    await userEvent.setup().click(screen.getByRole("button", { name: "EQ ativo" }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idEqMaster("l", "bypass"), valor: 0 });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idEqMaster("r", "bypass"), valor: 0 });
  });

  it("ganho da banda vai para L e R e aparece em dB", () => {
    comConfirmacao(<EqSaida />);
    fireEvent.input(screen.getByLabelText(/Ganho da banda \(L e R\)/), { target: { value: "530" } });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idEqMasterBanda("l", "ganho", 3), valor: 530 });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idEqMasterBanda("r", "ganho", 3), valor: 530 });
    expect(screen.getByText("+3,0 dB")).toBeTruthy();
  });

  it("mostra as frequências lidas da mesa: banda 1 = 33398 é 63 Hz e HP/LP de fábrica aparecem desligados", async () => {
    valorDe(idEqMasterBanda("l", "freq", 1)).value = 33398;
    valorDe(idEqMaster("l", "hp")).value = 32964;
    valorDe(idEqMaster("l", "lp")).value = 20600;
    comConfirmacao(<EqSaida />);
    await userEvent.setup().click(screen.getByRole("tab", { name: "Banda 1" }));
    expect(screen.getAllByText("63 Hz").length).toBeGreaterThan(0);
    expect(screen.queryByText("630 Hz")).toBeNull();
    expect(screen.getAllByLabelText(/Corta-graves: desligado/).length).toBeGreaterThan(0);
    expect(screen.getAllByLabelText(/Corta-agudos: desligado/).length).toBeGreaterThan(0);
    await userEvent.setup().click(screen.getByRole("tab", { name: "Banda 3" })); // a banda ativa é um sinal do módulo: volta ao padrão
  });

  it("filtros do Master: liga o HP em 100 Hz e muda o tipo, só no lado escolhido (L); em L+R ficam travados", async () => {
    valorDe(idEqMaster("l", "hp")).value = 32964;
    valorDe(idEqMaster("l", "hp_modo")).value = 20;
    comConfirmacao(<EqSaida />);
    const u = userEvent.setup();
    expect((screen.getByRole("button", { name: "Corta-graves: desligado" }) as HTMLButtonElement).disabled).toBe(true); // L+R: travado
    await u.click(screen.getByRole("button", { name: "L" }));
    await u.click(screen.getByRole("button", { name: "Corta-graves: desligado" }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idEqMaster("l", "hp"), valor: 100 });
    fireEvent.change(screen.getByLabelText(/Tipo do corta-graves/), { target: { value: "1" } });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idEqMaster("l", "hp_modo"), valor: 22 });
    expect(enviarFalso).not.toHaveBeenCalledWith(expect.objectContaining({ id: idEqMaster("r", "hp") }));
    await u.click(screen.getByRole("button", { name: "L + R" })); // devolve o padrão para os outros testes
  });

  it("EQ do canal: o botão de bypass grava 0/1 no ID do canal (CH1 = 0x0064) e mostra o estado", async () => {
    valorDe(idCanal(1, "eq_bypass")).value = 1;
    comConfirmacao(<EqCanal />);
    const u = userEvent.setup();
    expect(idCanal(1, "eq_bypass")).toBe(0x0064);
    await u.click(screen.getByRole("button", { name: "EQ ativo" }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: 0x0064, valor: 0 });
    valorDe(idCanal(1, "eq_bypass")).value = 0;
    await u.click(await screen.findByRole("button", { name: "EQ desligado (bypass)" }));
    // Dois cliques seguidos no mesmo ID: o segundo envio espera o intervalo de 40 ms (comandos.ts).
    await waitFor(() => expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: 0x0064, valor: 1 }));
  });

  it("seletor de lado: escolhendo R, ganho, bypass e GEQ só mexem no R", async () => {
    comConfirmacao(<EqSaida />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "R" }));
    fireEvent.input(screen.getByLabelText(/Ganho da banda \(R\)/), { target: { value: "540" } });
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idEqMasterBanda("r", "ganho", 3), valor: 540 });
    expect(enviarFalso).not.toHaveBeenCalledWith({ tipo: "definir", id: idEqMasterBanda("l", "ganho", 3), valor: 540 });
    (["l", "r"] as const).forEach((l) => (valorDe(idGeqMaster(l, 9)).value = 500)); // a mesa já informou a banda
    for (let i = 0; i < 4; i++) fireEvent.keyDown(screen.getByLabelText("GEQ 1k Hz"), { key: "ArrowUp" }); // 4 × 0,5 dB = +2 dB (520)
    await waitFor(() => expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idGeqMaster("r", 9), valor: 520 }));
    expect(enviarFalso).not.toHaveBeenCalledWith({ tipo: "definir", id: idGeqMaster("l", 9), valor: 520 });
    await u.click(screen.getByRole("button", { name: "EQ ativo" }));
    expect(enviarFalso).not.toHaveBeenCalledWith({ tipo: "definir", id: idEqMaster("l", "bypass"), valor: 0 });
    await u.click(screen.getByRole("button", { name: "L + R" })); // devolve o padrão para os outros testes
  });

  it("zerar ganhos pede confirmação de perigo e usa a rota do servidor", async () => {
    const chamadas = simularRest({ "POST /api/eq/master/zerar-ganhos": () => json({ sucesso: true }) });
    comConfirmacao(<EqSaida />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "Zerar ganhos" }));
    const d = await screen.findByRole("dialog", { name: "Zerar ganhos do EQ?" });
    expect(chamadas).toHaveLength(0);
    await u.click(within(d).getByRole("button", { name: "Zerar ganhos" }));
    await waitFor(() => expect(chamadas.map((c) => c.url)).toEqual(["/api/eq/master/zerar-ganhos"]));
  });

  it("zerar com só o R escolhido pergunta e zera só o R", async () => {
    const chamadas = simularRest({ "POST /api/eq/master/zerar-ganhos": () => json({ sucesso: true }), "POST /api/eq/master/zerar-ganhos?lado=r": () => json({ sucesso: true }) });
    comConfirmacao(<EqSaida />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "R" }));
    await u.click(screen.getByRole("button", { name: "Zerar ganhos" }));
    const d = await screen.findByRole("dialog", { name: "Zerar ganhos do EQ?" });
    expect(d.textContent).toContain("saída principal (R)");
    await u.click(within(d).getByRole("button", { name: "Zerar ganhos" }));
    await waitFor(() => expect(chamadas.map((c) => c.url)).toEqual(["/api/eq/master/zerar-ganhos?lado=r"]));
    await u.click(screen.getByRole("button", { name: "L + R" }));
  });

  it("com o LINK L&R ligado na mesa, a tela diz que o ganho vale para os dois lados e grava nos dois", async () => {
    valorDe(ID_LINK_MAIN).value = 16;
    comConfirmacao(<EqSaida />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "R" }));
    fireEvent.input(screen.getByLabelText(/Ganho da banda \(L e R\)/), { target: { value: "545" } });
    for (const l of ["l", "r"] as const) await waitFor(() => expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idEqMasterBanda(l, "ganho", 3), valor: 545 }));
    expect(screen.getByText(/LINK L&R está ligado na mesa/)).toBeTruthy();
    valorDe(ID_LINK_MAIN).value = 0;
    await u.click(screen.getByRole("button", { name: "L + R" }));
  });

  it("GEQ: 15 bandas que escrevem L e R; liga/desliga os dois lados", async () => {
    comConfirmacao(<EqSaida />);
    expect(screen.getAllByLabelText(/^GEQ .* Hz$/)).toHaveLength(15);
    (["l", "r"] as const).forEach((l) => (valorDe(idGeqMaster(l, 9)).value = 500)); // a mesa já informou a banda
    for (let i = 0; i < 4; i++) fireEvent.keyDown(screen.getByLabelText("GEQ 1k Hz"), { key: "ArrowUp" }); // 4 × 0,5 dB = +2 dB (520)
    await waitFor(() => expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idGeqMaster("l", 9), valor: 520 }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idGeqMaster("r", 9), valor: 520 });
    await userEvent.setup().click(screen.getByRole("button", { name: "GEQ: ligado" }));
    IDS_GEQ_MASTER_ON.forEach((id) => expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id, valor: 0 }));
  });
});

describe("EQ do canal", () => {
  it("mudar a frequência escreve o valor no formato da mesa (sem manter o bit 15 de antes)", () => {
    valorDe(idEqCanal(1, "freq", 3)).value = 0x8000 | 800; // 80 Hz
    comConfirmacao(<EqCanal />);
    fireEvent.input(screen.getByLabelText(/^Frequência/), { target: { value: "1000" } });
    const chamada = enviarFalso.mock.calls.map((c) => c[0] as { id: number; valor: number }).find((m) => m.id === idEqCanal(1, "freq", 3));
    expect(chamada!.valor).toBe(20000);
  });

  it("zerar ganhos pergunta antes e manda o comando do canal", async () => {
    comConfirmacao(<EqCanal />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "Zerar ganhos" }));
    expect(enviarFalso).not.toHaveBeenCalledWith({ tipo: "eq_canal_zerar_ganhos", canal: 1 });
    await u.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Zerar ganhos" }));
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "eq_canal_zerar_ganhos", canal: 1 });
  });

  it("Presets abre os presets do canal sem sair do EQ", async () => {
    simularRest({ "GET /api/presets": () => json({ fabrica: [{ id: "fabrica-voz-masculina", nome: "Voz masculina", categoria: "Voz", descricao: "", fabrica: true, ajustes: { eq: [], gate: {}, compressor: {}, corta_graves_sugerido_hz: null } }], meus: [] }) });
    comConfirmacao(<EqCanal />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "Presets" }));
    const janela = await screen.findByRole("dialog", { name: /^Presets do CH 1/ });
    await waitFor(() => expect(within(janela).getByRole("button", { name: "Aplicar no CH 1" })).toBeTruthy());
    await u.click(within(janela).getByRole("button", { name: "Fechar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: "EQ ativo" })).toBeTruthy();
  });

  it("quem não tem EQ vê a curva, mas não mexe", () => {
    logarComo("basico");
    comConfirmacao(<EqCanal />);
    expect((screen.getByLabelText("Ganho da banda") as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: "Zerar ganhos" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole("button", { name: "Presets" })).toBeNull();
  });
});

describe("Medição", () => {
  const DISP = { disponivel: true, entradas: [{ id: 3, nome: "Mic USB", api: "MME" }], saidas: [{ id: 5, nome: "Mesa USB", api: "MME" }] };

  it("teste real só toca com a confirmação de volume", async () => {
    const chamadas = simularRest({ "GET /api/medicao/dispositivos": () => json(DISP), "POST /api/medicao/sweep": () => json({}) });
    logarComo("admin");
    render(<Medicao />);
    const medir = (await screen.findByRole("button", { name: "Medir a sala" })) as HTMLButtonElement;
    expect(medir.disabled).toBe(true);
    await userEvent.setup().click(screen.getByLabelText(/Abaixei o volume/));
    expect(medir.disabled).toBe(false);
    expect(chamadas.some((c) => c.url === "/api/medicao/sweep")).toBe(false);
  });

  it("modo simulado mede sem confirmação e mostra o resultado", async () => {
    const RES = {
      simulado: true,
      diagnostico: [{ nivel: "atencao", texto: "Reverberação alta." }],
      resposta: { freq: [100, 1000], db: [0, -3] },
      envelope_db: [0, -20, -40],
      envelope_ms: 100,
      rt60: { bandas: [{ freq: 500, rt60: 1.84 }], rt60_medio: 1.9, c50_db: -2, c80_db: 1 },
      snr_db: 40,
      chegada_ms: 12.5,
    };
    const chamadas = simularRest({ "GET /api/medicao/dispositivos": () => json(DISP), "POST /api/medicao/sweep": () => json(RES) });
    logarComo("admin");
    render(<Medicao />);
    const u = userEvent.setup();
    await u.click(await screen.findByLabelText(/Modo simulado/));
    await u.click(screen.getByRole("button", { name: "Medir a sala" }));
    expect(await screen.findByText("Reverberação alta.")).toBeTruthy();
    expect(screen.getByText("1,84 s")).toBeTruthy();
    expect(chamadas.find((c) => c.url === "/api/medicao/sweep")?.corpo).toMatchObject({ simulado: true, nivel_db: -30, confirmar_volume: false });
  });

  it("RTA mostra o aviso de possível microfonia", async () => {
    simularRest({
      "GET /api/medicao/dispositivos": () => json(DISP),
      "POST /api/medicao/rta/iniciar": () => json({ ok: true }),
      "GET /api/medicao/rta": () => json({ centros: [100], db: [-40], pico_dbfs: -12, microfonia: [{ freq: 2490, db: -20, subindo: true, banda_eq: 2500 }] }),
      "POST /api/medicao/rta/parar": () => json({ ok: true }),
    });
    logarComo("admin");
    render(<Medicao />);
    await userEvent.setup().click(await screen.findByRole("button", { name: "Ligar RTA" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/microfonia perto de 2,49 kHz.*subindo.*2,5 kHz/);
  });

  it("guardando duas caixas, mostra quanto atrasar", async () => {
    const RES = {
      simulado: true,
      diagnostico: [],
      resposta: { freq: [100, 1000], db: [0, -3] },
      envelope_db: [0, -20],
      envelope_ms: 100,
      rt60: { bandas: [], rt60_medio: null, c50_db: 0, c80_db: 0 },
      snr_db: 40,
      chegada_ms: 12.5,
    };
    const chamadas = simularRest({
      "GET /api/medicao/dispositivos": () => json(DISP),
      "POST /api/medicao/sweep": () => json(RES),
      "POST /api/medicao/alinhamento": () => json({ diferenca_ms: 8, distancia_m: 2.7, atrasar: "Frente", texto: "Coloque 8,0 ms de atraso em Frente." }),
    });
    logarComo("admin");
    render(<Medicao />);
    const u = userEvent.setup();
    await u.click(await screen.findByLabelText(/Modo simulado/));
    await u.click(screen.getByRole("button", { name: "Medir a sala" }));
    await u.type(await screen.findByLabelText("Nome da caixa"), "Frente");
    await u.click(screen.getByRole("button", { name: "Guardar esta medição" }));
    expect(chamadas.some((c) => c.url === "/api/medicao/alinhamento")).toBe(false);
    await u.type(screen.getByLabelText("Nome da caixa"), "Fundo");
    await u.click(screen.getByRole("button", { name: "Guardar esta medição" }));
    expect(await screen.findByText("Coloque 8,0 ms de atraso em Frente.")).toBeTruthy();
    expect(chamadas.find((c) => c.url === "/api/medicao/alinhamento")?.corpo).toMatchObject({ nome_a: "Frente", nome_b: "Fundo" });
  });

  it("RTA liga com a entrada escolhida e desliga", async () => {
    const chamadas = simularRest({
      "GET /api/medicao/dispositivos": () => json(DISP),
      "POST /api/medicao/rta/iniciar": () => json({ ok: true }),
      "GET /api/medicao/rta": () => json({ centros: [100], db: [-40], pico_dbfs: -12 }),
      "POST /api/medicao/rta/parar": () => json({ ok: true }),
    });
    logarComo("admin");
    render(<Medicao />);
    const u = userEvent.setup();
    await screen.findByText("Mic USB (MME)");
    await u.selectOptions(screen.getByLabelText(/Entrada \(microfone\)/), "3");
    await u.click(screen.getByRole("button", { name: "Ligar RTA" }));
    expect(await screen.findByText("Pico: -12 dBFS")).toBeTruthy();
    expect(chamadas.find((c) => c.url === "/api/medicao/rta/iniciar")?.corpo).toEqual({ dispositivo: 3, simulado: false });
    await u.click(screen.getByRole("button", { name: "Desligar RTA" }));
    await waitFor(() => expect(chamadas.some((c) => c.url === "/api/medicao/rta/parar")).toBe(true));
  });
});
