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

/** Texto da confirmação ao ativar um grupo de mute (ele muta todos os canais do grupo). */
export function textoAtivarMuteGroup(grupo: number, canais: number[], nomeDe: (c: number) => string): string {
  if (canais.length === 0) return `O grupo de mute ${grupo} não tem canais. Nada será mutado.`;
  return `Isto muta agora: ${canais.map((c) => `${nomeDe(c)} (CH ${c})`).join(", ")}.`;
}
