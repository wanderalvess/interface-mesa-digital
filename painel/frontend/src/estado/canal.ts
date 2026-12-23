import { signal } from "@preact/signals";
import type { AjustesCanal } from "../api/tipos";
import type { Escrita } from "../dominio/ajustesCanal";
import type { CampoCopiar } from "../dominio/mixer";

/** Canal escolhido no mixer (abre na tela do canal e no EQ do canal). */
export const canalSelecionado = signal(1);

/** Retorno (AUX) escolhido na tela Retornos; o mixer abre o retorno certo ao tocar no nome dele. */
export const auxSelecionado = signal(1);

/** Seção aberta na tela do canal (Resumo, Entrada, EQ, Dinâmica, Presets, Envios ou Grupos). Fica guardada ao trocar de canal. */
export type SecaoCanal = "resumo" | "entrada" | "eq" | "dinamica" | "presets" | "envios" | "grupos";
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

/**
 * Valores de antes do "Voltar ao neutro", por parte e canal (chave "gate-3"). Um nível, como nos presets e na cópia.
 * Some ao sair da sessão: o que era de uma mesa (ou da demonstração) não pode ser reposto em outra.
 */
export const neutrosParaDesfazer = signal<Readonly<Record<string, Escrita[]>>>({});

/**
 * O que cada canal tinha antes do último preset aplicado, para o Desfazer continuar lá ao trocar de canal ou de tela.
 * `anterior` nulo: não deu para guardar (o canal ainda não tinha sido lido). Some ao sair da sessão, como o neutro.
 */
export interface DesfazerPreset {
  nome: string;
  anterior: AjustesCanal | null;
}
export const presetsParaDesfazer = signal<Readonly<Record<number, DesfazerPreset>>>({});

export function guardarDesfazerPreset(canal: number, d: DesfazerPreset | null): void {
  const resto = { ...presetsParaDesfazer.value };
  delete resto[canal];
  presetsParaDesfazer.value = d ? { ...resto, [canal]: d } : resto;
}

/** Depois de "Silenciar tudo" o botão "Desmutar tudo" aparece ao lado. */
export const silenciouTudo = signal(false);

export function reiniciarCanal(): void {
  canalSelecionado.value = 1;
  ajustesCopiados.value = null;
  neutrosParaDesfazer.value = {};
  presetsParaDesfazer.value = {};
  silenciouTudo.value = false;
  secaoCanal.value = "resumo";
}
