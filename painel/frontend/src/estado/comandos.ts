import { mostrarAviso } from "./avisos";
import { espelhoDigi } from "../dominio/ids";
import { AVISO_SEM_CONEXAO, conexaoAberta, enviar } from "./controlador";
import { travarMutado } from "./interface";
import { valorDe } from "./mesa";

// Comandos de escrita na mesa. O valor novo já aparece na tela (o signal muda na hora) e
// o comando vai pelo WebSocket. Arrastar um fader gera dezenas de eventos por segundo:
// mandamos no máximo um a cada INTERVALO_MS por parâmetro, e sempre o último valor.

export const INTERVALO_MS = 40;

interface Fila {
  ultimoEnvio: number;
  pendente?: number;
  timer?: ReturnType<typeof setTimeout>;
}
const filas = new Map<number, Fila>();

function enviarAgora(id: number, valor: number): void {
  enviar({ tipo: "definir", id, valor });
}

/** Escreve um parâmetro (fader, envio…). Pode ser chamado a cada movimento do dedo. */
export function definir(id: number, valor: number): void {
  if (!conexaoAberta()) {
    // Não mostra na tela um valor que não vai chegar à mesa.
    mostrarAviso(AVISO_SEM_CONEXAO, "erro", 4000);
    return;
  }
  valorDe(id).value = valor;
  // DIGI: o app original grava L e R juntos; quem escreve o lado L leva o R junto.
  const par = espelhoDigi.get(id);
  if (par !== undefined) definir(par, valor);
  enfileirar(id, valor);
}

/** Manda já, ou junta com o que está na fila deste parâmetro: sempre sai por último o valor mais novo. */
function enfileirar(id: number, valor: number): void {
  let fila = filas.get(id);
  if (!fila) {
    fila = { ultimoEnvio: -Infinity };
    filas.set(id, fila);
  }
  const f = fila;
  const agora = Date.now();
  const espera = f.ultimoEnvio + INTERVALO_MS - agora;
  if (espera <= 0 && f.timer === undefined) {
    f.ultimoEnvio = agora;
    enviarAgora(id, valor);
    return;
  }
  f.pendente = valor;
  if (f.timer === undefined) {
    f.timer = setTimeout(() => {
      f.timer = undefined;
      f.ultimoEnvio = Date.now();
      const v = f.pendente;
      f.pendente = undefined;
      if (v !== undefined) enviarAgora(id, v);
    }, Math.max(espera, 0));
  }
}

/**
 * Escreve só o nível de um envio (0..1200). O PRE/POST (bit 15) fica como a mesa tem: quem fala com a mesa o preserva quando
 * o comando não diz `pre`. Passa pela mesma fila do fader, para um movimento ainda na fila não sair depois deste valor.
 */
export function definirNivelEnvio(id: number, nivel: number): void {
  if (!conexaoAberta()) {
    mostrarAviso(AVISO_SEM_CONEXAO, "erro", 4000);
    return;
  }
  valorDe(id).value = nivel | ((valorDe(id).peek() ?? 0) & 0x8000);
  enfileirar(id, nivel);
}

/** Escreve vários parâmetros com o mesmo valor (ex.: DIGI L e R juntos, mute estéreo). */
export function definirVarios(ids: number[], valor: number): void {
  for (const id of ids) definir(id, valor);
}

/** Troca o PRE/POST de um envio (bit 15). O nível (bits 0..14) é preservado pelo servidor. */
export function definirPrePos(id: number, pre: boolean): void {
  if (!conexaoAberta()) {
    mostrarAviso(AVISO_SEM_CONEXAO, "erro", 4000);
    return;
  }
  const bruto = valorDe(id).value;
  if (bruto === undefined) return;
  const nivel = bruto & 0x7fff;
  const novoValor = pre ? (nivel | 0x8000) : nivel;
  valorDe(id).value = novoValor;
  enviar({ tipo: "definir", id, valor: nivel, pre: pre ? 1 : 0 });
}

/** Mute da mesa é INVERTIDO: 0 = mutado, 1 = aberto. Esta função recebe "quero mutado?". */
export function valorDeMute(mutado: boolean): number {
  return mutado ? 0 : 1;
}

export function estaMutado(valor: number | undefined): boolean | undefined {
  return valor === undefined ? undefined : valor === 0;
}

export const DICA_TRAVADO = "Canal mutado: abra o canal para mexer no volume.";

/** O volume está travado porque o canal está mutado? Só com a opção ligada neste aparelho; mute ainda não lido não trava. */
export function volumeTravado(idMute: number | undefined): boolean {
  return travarMutado.value && idMute !== undefined && estaMutado(valorDe(idMute).value) === true;
}

/** Só para os testes: esquece as filas pendentes. */
export function reiniciarComandos(): void {
  for (const f of filas.values()) if (f.timer !== undefined) clearTimeout(f.timer);
  filas.clear();
}
