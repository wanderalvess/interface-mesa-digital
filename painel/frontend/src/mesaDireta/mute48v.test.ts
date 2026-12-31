// O mute durante a troca do 48 V (modo direto): as mesmas regras de painel/testes/test_48v_e_mute.py.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { idCanal } from "../dominio/ids";
import { ClienteMesaDireta } from "./cliente";
import { reiniciarPerfis } from "./perfis";
import { SocketSimulado } from "./simulador";

const MUTE = idCanal(3, "mute");
let mesa: SocketSimulado;

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  reiniciarPerfis();
});

async function conectar(): Promise<ClienteMesaDireta> {
  const c = new ClienteMesaDireta({ ip: "1.1.1.1", criarSocket: () => (mesa = new SocketSimulado(0)) });
  c.iniciar();
  await vi.advanceTimersByTimeAsync(8000);
  return c;
}

it.each([0, 1])("respeita o último toque no mute antes do 48 V (%i)", async (mute) => {
  const c = await conectar();
  c.definir(MUTE, 1 - mute);
  await vi.advanceTimersByTimeAsync(300);
  c.definir(MUTE, mute);
  const troca = c.alternar48v(3, false);
  await vi.advanceTimersByTimeAsync(5000);
  await troca;
  expect(mesa.estado.get(MUTE)).toBe(mute);
  c.parar();
});

it("silenciar tudo durante o 48 V vale, e o desfazer devolve o canal", async () => {
  const c = await conectar();
  c.definir(MUTE, 1);
  await vi.advanceTimersByTimeAsync(300);
  const troca = c.alternar48v(3, false);
  await vi.advanceTimersByTimeAsync(400);
  c.silenciarTudo();
  await vi.advanceTimersByTimeAsync(5000);
  await troca;
  expect(mesa.estado.get(MUTE)).toBe(0);
  c.desmutarTudo();
  await vi.advanceTimersByTimeAsync(300);
  expect(mesa.estado.get(MUTE)).toBe(1);
  c.parar();
});
