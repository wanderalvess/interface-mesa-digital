import { ID_LINK_MAIN } from "../dominio/ids";
import { valorDe } from "./mesa";

/**
 * O master L e R andam juntos quando o LINK L&R está ligado na mesa. O ID do link das saídas é uma máscara (firmware 1.0.3): bit 4 (16) =
 * MAIN L&R e bits 0..3 = os pares de AUX (1&2, 3&4, 5&6, 7&8), então só o bit 16 conta. Sem leitura ainda, vale como
 * ligado: é o que o painel sempre fez e já foi testado na mesa (L e R escritos juntos).
 */
export const BIT_LINK_MAIN = 16;

export function masterLigado(): boolean {
  const v = valorDe(ID_LINK_MAIN).value;
  return v === undefined || (v & BIT_LINK_MAIN) !== 0;
}
