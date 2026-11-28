import { signal } from "@preact/signals";
import type { CampoCopiar } from "../dominio/mixer";

/** Canal escolhido no mixer (abre na tela do canal e no EQ do canal). */
export const canalSelecionado = signal(1);

/** Como a tela do canal se organiza: seções empilhadas ou visão Strip (tudo de uma vez, com a curva do EQ). */
export const visaoCanal = signal<"padrao" | "strip">("padrao");

/** Ajustes copiados de um canal para colar em outro. Só o que a mesa já tinha informado. */
export interface AjustesCopiados {
  de: number;
  campos: Partial<Record<CampoCopiar, number>>;
  eq: Array<{ banda: number; freq?: number; ganho?: number; q?: number }>;
}
export const ajustesCopiados = signal<AjustesCopiados | null>(null);

/** Depois de "Silenciar tudo" o botão "Desmutar tudo" aparece ao lado. */
export const silenciouTudo = signal(false);

export function reiniciarCanal(): void {
  canalSelecionado.value = 1;
  ajustesCopiados.value = null;
  silenciouTudo.value = false;
  visaoCanal.value = "padrao";
}
