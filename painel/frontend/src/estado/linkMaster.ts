import { ID_LINK_MAIN } from "../dominio/ids";
import { valorDe } from "./mesa";

/**
 * O master L e R andam juntos quando o LINK L&R está ligado na mesa (valor diferente de 0). Sem leitura ainda, vale como
 * ligado: é o que o painel sempre fez e já foi testado na mesa (L e R escritos juntos).
 */
export function masterLigado(): boolean {
  const v = valorDe(ID_LINK_MAIN).value;
  return v === undefined || v !== 0;
}
