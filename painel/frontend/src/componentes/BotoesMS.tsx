import { definir, definirVarios, valorDeMute } from "../estado/comandos";
import { mudoPeloGrupo, type AlvoDeMute } from "../estado/gruposMute";
import { nomeDoCanal, valorDe } from "../estado/mesa";
import { idCanal } from "../dominio/ids";
import { soloLigado, valorDoSolo } from "../dominio/mixer";
import { Botao } from "./Botao";

/** Botão M (mute). A mesa usa 0 = mutado, 1 = aberto. Com `alvo`, marca também quando um grupo de mute ativo o cala. */
export function BotaoMute({ ids, alvo, rotulo, desabilitado }: { ids: number[]; alvo?: AlvoDeMute; rotulo: string; desabilitado: boolean }) {
  const v = valorDe(ids[0]!).value;
  const mutado = v === 0;
  const peloGrupo = mudoPeloGrupo(alvo);
  return (
    <button
      type="button"
      class={`botao-ms botao-mute${peloGrupo ? " mudo-pelo-grupo" : ""}`}
      aria-pressed={mutado}
      aria-label={rotulo + peloGrupo}
      title={rotulo + peloGrupo}
      disabled={desabilitado || v === undefined}
      onClick={() => definirVarios(ids, valorDeMute(!mutado))}
    >
      M
    </button>
  );
}

export function BotaoSolo({ id, rotulo, desabilitado }: { id: number; rotulo: string; desabilitado: boolean }) {
  const v = valorDe(id).value;
  const ligado = soloLigado(v);
  return (
    <button type="button" class="botao-ms botao-solo" aria-pressed={ligado} aria-label={rotulo} title={rotulo} disabled={desabilitado || v === undefined} onClick={() => definir(id, valorDoSolo(v, !ligado))}>
      S
    </button>
  );
}

/** Canais (dentre os dados) com o solo ligado agora. */
export function canaisEmSolo(canais: number[]): number[] {
  return canais.filter((c) => soloLigado(valorDe(idCanal(c, "solo")).value));
}

/**
 * "Limpar solo" (o CLEAR SOLO da mesa): desliga o solo de todos os canais dados que estão em solo. Só aparece com algum
 * solo ligado, como alerta: solo esquecido tira o som do fone do operador. Os solos de AUX e FX são só leitura na mesa.
 */
export function BotaoLimparSolo({ canais, desabilitado = false, class: classe }: { canais: number[]; desabilitado?: boolean; class?: string }) {
  const emSolo = canaisEmSolo(canais);
  if (emSolo.length === 0) return null;
  const nomes = emSolo.map((c) => nomeDoCanal(c)).join(", ");
  return (
    <Botao class={classe} disabled={desabilitado} title={`Solo ligado: ${nomes}`} aria-label={`Limpar solo (${emSolo.length} ${emSolo.length === 1 ? "canal" : "canais"}: ${nomes})`} onClick={() => emSolo.forEach((c) => definir(idCanal(c, "solo"), valorDoSolo(valorDe(idCanal(c, "solo")).value, false)))}>
      Limpar solo ({emSolo.length})
    </Botao>
  );
}
