import { signal } from "@preact/signals";
import type { CampoCopiar } from "../dominio/mixer";

/** Canal escolhido no mixer (abre na tela do canal e no EQ do canal). */
export const canalSelecionado = signal(1);

/** Retorno (AUX) escolhido na tela Retornos; o mixer abre o retorno certo ao tocar no nome dele. */
export const auxSelecionado = signal(1);

/** Seção aberta na tela do canal (Entrada, EQ, Dinâmica, Envios ou Grupos). Fica guardada ao trocar de canal. */
export type SecaoCanal = "resumo" | "entrada" | "eq" | "dinamica" | "envios" | "grupos";
export const secaoCanal = signal<SecaoCanal>("resumo");

/** Visão do mixer: "detalhada" (como a mesa: 8 canais com ganho, 48 V, pan e todos os envios) ou "geral" (24 canais só com fader, M e S). */
export type VisaoMixer = "detalhada" | "geral";
const CHAVE_VISAO = "mixer_visao";
function lerVisao(): VisaoMixer {
  try {
    const salvo = localStorage.getItem(CHAVE_VISAO);
    if (salvo === "detalhada" || salvo === "geral") return salvo;
  } catch {
    /* sem armazenamento */
  }
  return typeof window !== "undefined" && window.innerWidth >= 1000 ? "detalhada" : "geral";
}
export const visaoMixer = signal<VisaoMixer>(lerVisao());
export function escolherVisaoMixer(v: VisaoMixer): void {
  visaoMixer.value = v;
  try {
    localStorage.setItem(CHAVE_VISAO, v);
  } catch {
    /* sem armazenamento */
  }
}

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
  secaoCanal.value = "resumo";
}
