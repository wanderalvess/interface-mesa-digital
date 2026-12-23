import { cleanup, render, screen, waitFor, within } from "@testing-library/preact";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const enviarFalso = vi.hoisted(() => vi.fn<(mensagem: unknown) => boolean>(() => true));
vi.mock("../estado/controlador", () => ({ enviar: (m: unknown) => enviarFalso(m), conexaoAberta: () => true, AVISO_SEM_CONEXAO: "sem conexão" }));

import { IDS_GEQ_MASTER_ON, idEqMaster, idGeqAux, idGeqAuxOn, idGeqMaster } from "../dominio/ids";
import { ultimoCorte } from "../estado/cortesMicrofonia";
import { modoDemo, valorDe } from "../estado/mesa";
import { json, limparEstado, logarComo, mesaLida, simularRest } from "../testes/util";
import { Medicao } from "./Medicao";

const RTA = { centros: [100], db: [-40], pico_dbfs: -12, microfonia: [{ freq: 2490, db: -20, subindo: true, banda_eq: 2500 }] };
const rotas = (rta: unknown = RTA) => ({
  "GET /api/medicao/dispositivos": () => json({ disponivel: true, entradas: [], saidas: [] }),
  "POST /api/medicao/rta/iniciar": () => json({ ok: true }),
  "GET /api/medicao/rta": () => json(rta),
  "POST /api/medicao/rta/parar": () => json({ ok: true }),
});

beforeEach(() => {
  limparEstado();
  enviarFalso.mockClear();
  mesaLida();
  logarComo("admin");
  for (let b = 1; b <= 15; b++) for (const id of [idGeqAux(1, b), idGeqMaster("l", b), idGeqMaster("r", b)]) valorDe(id).value = 500;
  valorDe(idGeqAuxOn(1)).value = 1;
  IDS_GEQ_MASTER_ON.forEach((id) => (valorDe(id).value = 1));
  (["l", "r"] as const).forEach((l) => (valorDe(idEqMaster(l, "bypass")).value = 1));
});
afterEach(() => {
  cleanup();
  limparEstado();
  vi.unstubAllGlobals();
});

async function abrirJanela() {
  simularRest(rotas());
  render(<Medicao />);
  const u = userEvent.setup();
  await u.click(await screen.findByRole("button", { name: "Ligar RTA" }));
  await u.click(await screen.findByRole("button", { name: "Ver corte sugerido" }));
  const d = await screen.findByRole("dialog", { name: "Corte contra microfonia" });
  const aplicar = () => within(d).getByRole("button", { name: /plicar corte/ }) as HTMLButtonElement;
  return { u, d, aplicar };
}

describe("Medição: corte contra microfonia", () => {
  it("escolher o lugar, ver a prévia, aplicar e desfazer; nada é escrito antes do toque", async () => {
    const { u, d, aplicar } = await abrirJanela();
    expect(aplicar().disabled).toBe(true);
    expect(within(d).getByText(/baixar o volume ou mudar o microfone de lugar/)).toBeTruthy();
    await u.click(within(d).getByRole("button", { name: "AUX 1" }));
    expect(d.textContent).toContain("2,5 kHzde 0,0 dB para −3,0 dB");
    expect(within(d).getByRole("img", { name: /Curva antes e depois/ })).toBeTruthy();
    expect(enviarFalso).not.toHaveBeenCalled();
    await u.click(aplicar());
    expect(enviarFalso.mock.calls).toEqual([[{ tipo: "definir", id: idGeqAux(1, 11), valor: 470 }]]);
    expect(screen.queryByRole("dialog")).toBeNull();
    await u.click(screen.getByRole("button", { name: "Desfazer" }));
    await waitFor(() => expect(enviarFalso).toHaveBeenLastCalledWith({ tipo: "definir", id: idGeqAux(1, 11), valor: 500 }));
    expect(ultimoCorte.value).toBeNull();
  });

  it("GEQ desligado: avisa, só aplica com a caixa marcada e alerta sobre bandas aumentadas", async () => {
    valorDe(idGeqAuxOn(1)).value = 0;
    valorDe(idGeqAux(1, 4)).value = 560;
    const { u, d, aplicar } = await abrirJanela();
    await u.click(within(d).getByRole("button", { name: "AUX 1" }));
    expect(d.textContent).toContain("está desligado: só o corte não mudaria o som");
    expect(d.textContent).toContain("bandas aumentadas (100 Hz)");
    expect(aplicar().disabled).toBe(true);
    await u.click(within(d).getByRole("checkbox"));
    // Trocar de lugar desmarca: a confirmação vale só para onde foi dada.
    await u.click(within(d).getByRole("button", { name: "Saída principal" }));
    await u.click(within(d).getByRole("button", { name: "AUX 1" }));
    expect(aplicar().disabled).toBe(true);
    await u.click(within(d).getByRole("checkbox"));
    await u.click(aplicar());
    expect(enviarFalso).toHaveBeenCalledWith({ tipo: "definir", id: idGeqAuxOn(1), valor: 1 });
  });

  it("saída principal: uma prévia só com L e R iguais, duas quando são diferentes; avisa do bypass", async () => {
    const { u, d } = await abrirJanela();
    await u.click(within(d).getByRole("button", { name: "Saída principal" }));
    expect(within(d).getByRole("heading", { name: "Saída principal (L e R)" })).toBeTruthy();
    expect(d.textContent).not.toContain("bypass");
    valorDe(idGeqMaster("r", 11)).value = 530;
    valorDe(idEqMaster("l", "bypass")).value = 0;
    expect(await within(d).findByRole("heading", { name: "Saída principal (R)" })).toBeTruthy();
    expect(d.textContent).toContain("de +3,0 dB para 0,0 dB");
    expect(d.textContent).toContain("bypass");
  });

  it("alguém mexeu depois do corte: pergunta antes de desfazer", async () => {
    const { u, d, aplicar } = await abrirJanela();
    await u.click(within(d).getByRole("button", { name: "AUX 1" }));
    await u.click(aplicar());
    valorDe(idGeqAux(1, 11)).value = 520;
    enviarFalso.mockClear();
    await u.click(screen.getByRole("button", { name: "Desfazer" }));
    expect((await screen.findByText(/alguém mexeu depois do corte/)).textContent).toContain("2,5 kHz, agora em +2,0 dB");
    expect(enviarFalso).not.toHaveBeenCalled();
    await u.click(screen.getByRole("button", { name: "Deixar como está" }));
    expect(enviarFalso).not.toHaveBeenCalled();
    expect(ultimoCorte.value).toBeNull();
  });

  it("a sala de mentira do servidor não vira corte na mesa de verdade; simular só existe na demonstração", async () => {
    simularRest(rotas({ ...RTA, simulado: true }));
    render(<Medicao />);
    const u = userEvent.setup();
    expect(screen.queryByRole("button", { name: "Simular microfonia" })).toBeNull();
    await u.click(await screen.findByRole("button", { name: "Ligar RTA" }));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ver corte sugerido" })).toBeNull();
    modoDemo.value = true;
    await u.click(screen.getByRole("button", { name: "Desligar RTA" }));
    expect(await screen.findByRole("button", { name: "Simular microfonia" })).toBeTruthy();
  });
});
