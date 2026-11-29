import { EQ_GANHO_ZERO, FREQ_PADRAO_CANAL, bandaDesligada, ganhoParaDb, type BandaEq } from "../dominio/eq";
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

/** Corta-graves (HP) do canal em Hz; 20 = sem corta-graves. */
export function hpDoCanal(c: number): number {
  const raw = valorDe(idCanal(c, "hp_freq")).value;
  return raw === undefined ? 20 : raw & 0x7fff;
}
