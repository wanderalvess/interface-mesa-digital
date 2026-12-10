import { BIT_DESLIGADA, EQ_GANHO_ZERO, FREQ_PADRAO_CANAL, bandaDesligada, ganhoParaDb, type BandaEq } from "../dominio/eq";
import { idCanal, idEqCanal } from "../dominio/ids";
import { valorDe } from "./mesa";

export const BANDAS_CANAL = [1, 2, 3, 4, 5];

/** As 5 bandas do EQ do canal, como a mesa informou (ou as frequências padrão, só para desenhar, enquanto ela não informou). */
export function bandasDoCanal(c: number): BandaEq[] {
  return BANDAS_CANAL.map((b) => {
    const rawF = valorDe(idEqCanal(c, "freq", b)).value;
    const g = valorDe(idEqCanal(c, "ganho", b)).value;
    const q = valorDe(idEqCanal(c, "q", b)).value;
    return {
      b,
      f: rawF === undefined ? FREQ_PADRAO_CANAL[b - 1]! : rawF & 0x7fff,
      gDb: ganhoParaDb(g ?? EQ_GANHO_ZERO),
      q: (q ?? 100) / 100,
      desligada: bandaDesligada(rawF),
    };
  });
}

/**
 * Corta-graves (HP) do canal em Hz; 20 = sem corta-graves.
 * O bit 15 ligado quer dizer filtro DESLIGADO (confirmado na mesa): a frequência continua guardada, mas o filtro não atua.
 * Antes este bit era ignorado e um HP desligado aparecia na curva como se estivesse cortando.
 */
export function hpDoCanal(c: number): number {
  const raw = valorDe(idCanal(c, "hp_freq")).value;
  return raw === undefined || bandaDesligada(raw) ? 20 : raw & 0x7fff;
}

/** Frequência que a mesa guarda para o corta-graves, mesmo com ele desligado (undefined enquanto a mesa não informou). */
export function hpGuardadoDoCanal(c: number): number | undefined {
  const raw = valorDe(idCanal(c, "hp_freq")).value;
  return raw === undefined ? undefined : raw & 0x7fff;
}

/** Faixa que o painel manda para o corta-graves do canal (a mesma do servidor e do app direto). */
export const HP_MIN = 20;
export const HP_MAX = 400;

/** Valor a escrever na mesa: frequência dentro da faixa e o bit 15 ligado quando o filtro deve ficar DESLIGADO. */
export function hpParaMesa(hz: number, ligado: boolean): number {
  const f = Math.round(Math.max(HP_MIN, Math.min(HP_MAX, hz)));
  return ligado ? f : f | BIT_DESLIGADA;
}
