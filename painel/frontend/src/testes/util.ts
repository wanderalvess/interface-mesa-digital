import { vi } from "vitest";
import { permissoesPadraoDoPapel } from "../dominio/perfis";
import type { Permissoes } from "../dominio/permissoes";
import { avisos } from "../estado/avisos";
import { reiniciarComandos } from "../estado/comandos";
import { estadoLido, mesaConectada, resetarMesa } from "../estado/mesa";
import { reiniciarMidia } from "../estado/midia";
import { telaAtual } from "../estado/roteador";
import { usuario, usuarioOriginal } from "../estado/sessao";

/** Entra como o perfil de fábrica (admin, operador, basico, musico, leitura), com ajustes opcionais. */
export function logarComo(papel: string, extra: Permissoes = {}): void {
  const permissoes = { ...permissoesPadraoDoPapel(papel), ...extra };
  usuario.value = { id: papel, nome: papel, papel, permissoes };
}

export function mesaLida(): void {
  mesaConectada.value = true;
  estadoLido.value = true;
}

export function limparEstado(): void {
  resetarMesa();
  reiniciarComandos();
  reiniciarMidia();
  usuario.value = null;
  usuarioOriginal.value = null;
  avisos.value = [];
  telaAtual.value = "mixer";
}

export const json = (corpo: unknown, status = 200): Response => new Response(JSON.stringify(corpo), { status });

export interface Chamada {
  metodo: string;
  url: string;
  corpo: unknown;
}

/** fetch falso: `rotas` mapeia "METODO /caminho" para a resposta. Guarda o que foi chamado. */
export function simularRest(rotas: Record<string, (corpo: unknown) => Response>): Chamada[] {
  const chamadas: Chamada[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const metodo = init?.method ?? "GET";
      const corpo = init?.body ? JSON.parse(String(init.body)) : undefined;
      chamadas.push({ metodo, url, corpo });
      const rota = rotas[`${metodo} ${url}`];
      return rota ? rota(corpo) : json({});
    }),
  );
  return chamadas;
}
