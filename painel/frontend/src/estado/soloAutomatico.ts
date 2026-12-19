import { signal } from "@preact/signals";
import { valorDoSolo } from "../dominio/mixer";
import { idAux } from "../dominio/ids";
import { definir } from "./comandos";
import { valorDe } from "./mesa";

/** Liga ou desliga o solo do AUX (a mesa grava os dois IDs do solo juntos; o bit 15, o PRE do fone, é preservado). */
export function definirSoloAux(k: number, ligar: boolean): void {
  for (const campo of ["solo", "solo_b"] as const) {
    const id = idAux(k, campo);
    definir(id, valorDoSolo(valorDe(id).value, ligar));
  }
}

const CHAVE = "retornos_solo_automatico";
function ler(): boolean {
  try {
    return localStorage.getItem(CHAVE) === "1";
  } catch {
    return false;
  }
}

/** Ao escolher um retorno, o solo dele liga sozinho (e o do anterior desliga), para ouvir o que está montando. Fica salvo no aparelho. */
export const soloAutomatico = signal<boolean>(ler());

export function definirSoloAutomatico(ligado: boolean): void {
  soloAutomatico.value = ligado;
  try {
    localStorage.setItem(CHAVE, ligado ? "1" : "0");
  } catch {
    /* sem armazenamento */
  }
}
