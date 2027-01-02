import { signal } from "@preact/signals";
import type { MsgGrMesa } from "../api/tipos";
import { rotuloDoCanal } from "./mesa";

/**
 * Medidor de redução de ganho do gate e do compressor. A mesa mede só o canal selecionado nela, então medir grava esse
 * canal; por isso o medidor começa desligado, só funciona com a aba Dinâmica aberta e desliga ao sair dela.
 */
export interface Reducao {
  canal: number;
  /** Quantos dB o gate e o compressor estão baixando o som agora. */
  gate: number;
  comp: number;
  em: number;
}

/** A pessoa ligou o medidor (vale para o gate e o compressor juntos). */
export const medindoReducao = signal(false);
/** Última leitura, ou null se não há leitura. Nunca um valor velho: ver VALIDADE_REDUCAO_MS. */
export const reducao = signal<Reducao | null>(null);
/** Canal que a mesa já está medindo em outro aparelho (25 = DIGI), ou null. */
export const reducaoOcupada = signal<number | null>(null);

export const RENOVAR_REDUCAO_MS = 2000;
/** Leitura mais velha que isto some da tela (a mesa manda umas 10 por segundo). */
export const VALIDADE_REDUCAO_MS = 1500;
/** Sem nenhuma leitura por este tempo, a tela diz que a mesa não respondeu. */
export const SEM_RESPOSTA_REDUCAO_MS = 3000;

export function aoReceberReducao(msg: MsgGrMesa): void {
  reducaoOcupada.value = msg.ocupado ?? null;
  reducao.value = msg.canal === null || msg.gate === null || msg.comp === null ? null : { canal: msg.canal, gate: msg.gate, comp: msg.comp, em: Date.now() };
}

/** A mesa mede um canal por vez: explica por que este não pode ser medido agora. */
export function textoMesaOcupada(canal: number): string {
  return `A mesa está medindo ${canal === 0 ? "outro canal" : canal === 25 ? "o DIGI" : `o ${rotuloDoCanal(canal)}`} em outro aparelho. Ela mede um canal por vez.`;
}
