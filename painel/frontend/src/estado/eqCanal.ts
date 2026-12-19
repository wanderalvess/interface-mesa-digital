import { EQ_GANHO_ZERO, FREQ_PADRAO_CANAL, formaDoTipo, ganhoParaDb, hzDaMesa, type BandaEq } from "../dominio/eq";
import { HP_DESLIGADO, HP_MAX, HP_MIN, hpHz, hpLigado, hpParaMesa, lpHz, lpLigado } from "../dominio/filtros";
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
      f: rawF === undefined ? FREQ_PADRAO_CANAL[b - 1]! : hzDaMesa(rawF),
      gDb: ganhoParaDb(g ?? EQ_GANHO_ZERO),
      q: (q ?? 100) / 100,
      forma: formaDoTipo(b, valorDe(idEqCanal(c, "tipo", b)).value),
    };
  });
}

/**
 * Corta-graves (HP) do canal em Hz; 20 = sem corta-graves (desligado ou ainda não lido).
 * Regra confirmada na mesa real em 2026-12-14: o valor 32964 (19,6 Hz) quer dizer "desligado"; qualquer outra frequência de
 * 20 a 400 Hz está ligada (abaixo de 100 Hz a mesa guarda bit 15 + décimos de hertz).
 */
export function hpDoCanal(c: number): number {
  const raw = valorDe(idCanal(c, "hp_freq")).value;
  return hpLigado(raw) ? hpHz(raw!) : HP_MIN;
}

/** Corta-agudos (LP) do canal em Hz; 20000 = sem corta-agudos (desligado ou ainda não lido). */
export function lpDoCanal(c: number): number {
  const raw = valorDe(idCanal(c, "lp_freq")).value;
  return lpLigado(raw) ? lpHz(raw!) : 20000;
}

/** O corta-graves do canal está ligado? (false também enquanto a mesa não informou.) */
export function hpLigadoDoCanal(c: number): boolean {
  return hpLigado(valorDe(idCanal(c, "hp_freq")).value);
}

/** O painel ainda não leu o valor do corta-graves deste canal. */
export function hpSemLeitura(c: number): boolean {
  return valorDe(idCanal(c, "hp_freq")).value === undefined;
}

const ultimaHp = new Map<number, number>();

/** Guarda a última frequência ligada, para religar o filtro na mesma frequência (a mesa não guarda a frequência do desligado). */
export function lembrarHp(c: number, hz: number): void {
  ultimaHp.set(c, hz);
}

export function hpParaLigar(c: number): number {
  return ultimaHp.get(c) ?? 100;
}

export { HP_MAX, HP_MIN, HP_DESLIGADO, hpParaMesa };
