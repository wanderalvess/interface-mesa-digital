// Grupos DCA (volume) e grupos de mute. Cada grupo guarda os canais em duas máscaras de bits:
// a baixa tem os canais 1..16 (bit canal-1) e a alta os canais 17..24 (bit canal-17).
import { canalEstaNaMascara } from "./db";
import type { Permissoes } from "./permissoes";

export const TOTAL_GRUPOS = 4;
export const CANAIS = 24;

/** Lista dos canais (1..24) marcados nas duas máscaras. */
export function canaisDoGrupo(baixa: number | undefined, alta: number | undefined): number[] {
  const r: number[] = [];
  for (let c = 1; c <= CANAIS; c++) if (canalEstaNaMascara(c, baixa ?? 0, alta ?? 0)) r.push(c);
  return r;
}

/** Máscaras novas depois de alternar o canal (a mesa também responde, mas a tela já mostra). */
export function alternarNaMascara(canal: number, baixa: number | undefined, alta: number | undefined): { baixa: number; alta: number } {
  let b = baixa ?? 0;
  let a = alta ?? 0;
  if (canal >= 1 && canal <= 16) b ^= 1 << (canal - 1);
  else if (canal >= 17 && canal <= 24) a ^= 1 << (canal - 17);
  return { baixa: b, alta: a };
}

/**
 * Retornos e entradas que também entram num grupo de mute (mesa real, grupo 4, 2026-12-15): na máscara "alta" (a de
 * CH17..24) ficam nos bits 8..15 (DIGI L+R, FX1, FX2, AUX1..4) e na máscara "aux" os AUX5..8 nos bits 0..3.
 * Os bits 4 e 5 da máscara "aux" (LEFT/RIGHT?) são incertos: nunca são mexidos.
 */
export interface ItemMuteExtra {
  chave: string;
  rotulo: string;
  /** Bits na máscara alta (0 se o item mora na máscara aux). */
  alta: number;
  /** Bits na máscara aux (0 se o item mora na máscara alta). */
  aux: number;
}
export const ITENS_MUTE_EXTRA: readonly ItemMuteExtra[] = [
  { chave: "digi", rotulo: "DIGI", alta: 0x0300, aux: 0 },
  { chave: "fx1", rotulo: "FX1", alta: 0x0400, aux: 0 },
  { chave: "fx2", rotulo: "FX2", alta: 0x0800, aux: 0 },
  ...[1, 2, 3, 4].map((k) => ({ chave: `aux${k}`, rotulo: `AUX ${k}`, alta: 0x1000 << (k - 1), aux: 0 })),
  ...[5, 6, 7, 8].map((k) => ({ chave: `aux${k}`, rotulo: `AUX ${k}`, alta: 0, aux: 1 << (k - 5) })),
];

/** O item está no grupo? (o DIGI só conta se os dois lados estão.) */
export function itemNoGrupo(item: ItemMuteExtra, alta: number | undefined, aux: number | undefined): boolean {
  return (alta ?? 0) & item.alta ? ((alta ?? 0) & item.alta) === item.alta : (aux ?? 0) & item.aux ? ((aux ?? 0) & item.aux) === item.aux : false;
}

/** Máscaras novas depois de alternar o item (liga os dois lados do DIGI juntos; desliga se estava todo ligado). */
export function alternarItemNaMascara(item: ItemMuteExtra, alta: number | undefined, aux: number | undefined): { alta: number; aux: number } {
  const a = alta ?? 0;
  const x = aux ?? 0;
  const ligado = itemNoGrupo(item, a, x);
  return {
    alta: ligado ? a & ~item.alta : a | item.alta,
    aux: ligado ? x & ~item.aux : x | item.aux,
  };
}

export function itensDoGrupo(alta: number | undefined, aux: number | undefined): ItemMuteExtra[] {
  return ITENS_MUTE_EXTRA.filter((i) => itemNoGrupo(i, alta, aux));
}

/** O que há no grupo, em uma linha: "2 canais", "1 canal + DIGI", "3 de DIGI, FX e AUX". */
export function resumoDoGrupo(canais: number[], extras: ItemMuteExtra[]): string {
  const partes: string[] = [];
  if (canais.length) partes.push(`${canais.length} ${canais.length === 1 ? "canal" : "canais"}`);
  if (extras.length) partes.push(extras.length <= 2 ? extras.map((i) => i.rotulo).join(", ") : `${extras.length} de DIGI, FX e AUX`);
  return partes.join(" + ") || "nenhum canal";
}

export function textoSelecionados(n: number): string {
  return `${n} selecionado${n === 1 ? "" : "s"}`;
}

/** DCA exige o Master; grupos de mute exigem a permissão de grupos de mute. */
export function podeUsarDca(perms: Permissoes, admin: boolean): boolean {
  return admin || perms.master === true;
}
export function podeUsarMuteGroups(perms: Permissoes, admin: boolean): boolean {
  return admin || perms.mute_groups === true;
}

/** Texto da confirmação ao ativar um grupo de mute (ele muta todos os canais do grupo). `nomeDe` devolve "" para canal sem nome. */
export function textoAtivarMuteGroup(grupo: number, canais: number[], nomeDe: (c: number) => string, extras: string[] = []): string {
  if (canais.length === 0 && extras.length === 0) return `O grupo de mute ${grupo} não tem canais. Nada será mutado.`;
  const lista = [...canais.map((c) => (nomeDe(c) ? `CH ${c} (${nomeDe(c)})` : `CH ${c}`)), ...extras];
  return `Isto muta agora: ${lista.join(", ")}.`;
}
