// Os 4 grupos de mute da mesa à mão no Mixer (o DCA não tem mute: quem silencia em grupo é este).
import { idMuteGroup } from "../dominio/ids";
import { mostrarAviso } from "../estado/avisos";
import { grupoMuteLido } from "../estado/gruposMute";
import { estadoLido, nomeDoGrupo, valorDe } from "../estado/mesa";
import { alternarGrupoMute, membrosDoGrupoMute } from "./grupoMute";

function BotaoGrupo({ n }: { n: number }) {
  const ativo = valorDe(idMuteGroup(n, "ativar")).value === 1;
  const { canais, extras } = membrosDoGrupoMute(n);
  const nome = nomeDoGrupo("mute", n);
  const tocar = () => {
    if (!ativo && canais.length === 0 && extras.length === 0) {
      mostrarAviso(`${nome} está sem canais. Escolha os canais em Grupos.`, "aviso", 4000);
      return;
    }
    void alternarGrupoMute(n);
  };
  return (
    <button
      type="button"
      class="botao botao-alternar botao-alternar-perigo mixer-mute"
      aria-pressed={ativo}
      aria-label={`${nome}: ${ativo ? "ativo (mutado)" : "inativo"}`}
      title={nome}
      disabled={!estadoLido.value || (!ativo && !grupoMuteLido(n))}
      onClick={tocar}
    >
      <span class="mixer-mute-nome">{nome}</span>
      <span class="mixer-mute-curto" aria-hidden="true">
        M{n}
      </span>
    </button>
  );
}

export function MutesDoMixer() {
  return (
    <div class="mixer-mutes" role="group" aria-label="Grupos de mute">
      {[1, 2, 3, 4].map((n) => (
        <BotaoGrupo key={n} n={n} />
      ))}
    </div>
  );
}
