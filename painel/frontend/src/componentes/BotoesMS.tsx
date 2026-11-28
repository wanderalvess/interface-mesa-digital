import { definir, definirVarios, valorDeMute } from "../estado/comandos";
import { valorDe } from "../estado/mesa";
import { soloLigado, SOLO_LIGADO } from "../dominio/mixer";

/** Botão M (mute). A mesa usa 0 = mutado, 1 = aberto. */
export function BotaoMute({ ids, rotulo, desabilitado }: { ids: number[]; rotulo: string; desabilitado: boolean }) {
  const v = valorDe(ids[0]!).value;
  const mutado = v === 0;
  return (
    <button
      type="button"
      class="botao-ms botao-mute"
      aria-pressed={mutado}
      aria-label={rotulo}
      title={rotulo}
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
    <button type="button" class="botao-ms botao-solo" aria-pressed={ligado} aria-label={rotulo} title={rotulo} disabled={desabilitado || v === undefined} onClick={() => definir(id, ligado ? 0 : SOLO_LIGADO)}>
      S
    </button>
  );
}
