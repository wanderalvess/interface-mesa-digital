// Quem está calado por um grupo de mute ativo. A mesa não mexe no mute do próprio canal quando o grupo liga (o ID de
// mute do canal continua "aberto"), então a tela e o som da demonstração precisam olhar os grupos também.
import { canalEstaNaMascara } from "../dominio/db";
import { ITENS_MUTE_EXTRA, TOTAL_GRUPOS, itemNoGrupo } from "../dominio/grupos";
import { idMuteGroup } from "../dominio/ids";
import { nomeDoGrupo, valorDe } from "./mesa";

/** Canal 1..24 ou a chave de ITENS_MUTE_EXTRA ("digi", "fx1", "aux3"). */
export type AlvoDeMute = number | string;

/** Grupos de mute ativos que calam o alvo. */
export function gruposQueMutam(alvo: AlvoDeMute): number[] {
  const r: number[] = [];
  for (let k = 1; k <= TOTAL_GRUPOS; k++) {
    if (valorDe(idMuteGroup(k, "ativar")).value !== 1) continue;
    const alta = valorDe(idMuteGroup(k, "mask_alta")).value;
    if (typeof alvo === "number") {
      if (canalEstaNaMascara(alvo, valorDe(idMuteGroup(k, "mask_baixa")).value ?? 0, alta ?? 0)) r.push(k);
    } else {
      const item = ITENS_MUTE_EXTRA.find((i) => i.chave === alvo);
      if (item && itemNoGrupo(item, alta, valorDe(idMuteGroup(k, "mask_aux")).value)) r.push(k);
    }
  }
  return r;
}

/** A mesa já informou quem está no grupo? A leitura dos grupos chega um pouco depois da dos faders. */
export function grupoMuteLido(k: number): boolean {
  return (["mask_baixa", "mask_alta", "mask_aux"] as const).every((m) => valorDe(idMuteGroup(k, m)).value !== undefined);
}

/** Complemento do rótulo de um botão de mute: " (mudo pelo Mute 1)"; vazio se nenhum grupo cala o alvo. */
export function mudoPeloGrupo(alvo: AlvoDeMute | undefined): string {
  const grupos = alvo === undefined ? [] : gruposQueMutam(alvo);
  return grupos.length ? ` (mudo pelo ${grupos.map((k) => nomeDoGrupo("mute", k)).join(" e ")})` : "";
}
