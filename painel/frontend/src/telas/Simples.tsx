import { faderParaDbTexto } from "../dominio/db";
import { idCanal } from "../dominio/ids";
import { canaisVisiveis } from "../dominio/mixer";
import { podeNoCanal } from "../dominio/permissoes";
import { noPiso, noTeto, passoDeVolume } from "../dominio/simples";
import { DICA_TRAVADO, definir, valorDeMute, volumeTravado } from "../estado/comandos";
import { mudoPeloGrupo } from "../estado/gruposMute";
import { estadoLido, lerValor, nomeDoCanal, valorDe } from "../estado/mesa";
import { admin, permissoes, somenteLeitura } from "../estado/sessao";

function Linha({ c }: { c: number }) {
  const pode = !somenteLeitura.value && (admin.value || podeNoCanal(permissoes.value, c));
  const travado = !pode || !estadoLido.value;
  const vol = valorDe(idCanal(c, "fader")).value;
  const mute = valorDe(idCanal(c, "mute")).value;
  const mutado = mute === 0;
  const peloGrupo = mudoPeloGrupo(c);
  const volTravado = travado || volumeTravado(idCanal(c, "mute"));
  const nome = nomeDoCanal(c);
  const mudar = (d: 1 | -1) => {
    const atual = lerValor(idCanal(c, "fader")); // valor de agora, não o da última pintura (toques rápidos)
    if (atual !== undefined) definir(idCanal(c, "fader"), passoDeVolume(atual, d));
  };
  return (
    <li class={`simples-linha${mutado || peloGrupo ? " simples-mutado" : ""}`}>
      <span class="simples-nome">{nome}</span>
      <button
        type="button"
        class={`simples-mute${peloGrupo ? " mudo-pelo-grupo" : ""}`}
        aria-pressed={mutado}
        aria-label={`${mutado ? "Desmutar" : "Mutar"} ${nome}${peloGrupo}`}
        disabled={travado || mute === undefined}
        onClick={() => definir(idCanal(c, "mute"), valorDeMute(!mutado))}
      >
        {mutado ? "Mutado" : peloGrupo ? "Mudo no grupo" : "Aberto"}
      </button>
      <div class="simples-volume" title={!travado && volTravado ? DICA_TRAVADO : undefined}>
        <button type="button" class="simples-passo" aria-label={`Abaixar volume de ${nome}`} disabled={volTravado || vol === undefined || noPiso(vol)} onClick={() => mudar(-1)}>
          −
        </button>
        <output class="simples-db" aria-label={`Volume de ${nome}`}>
          {vol === undefined ? "—" : faderParaDbTexto(vol)}
        </output>
        <button type="button" class="simples-passo" aria-label={`Aumentar volume de ${nome}`} disabled={volTravado || vol === undefined || noTeto(vol)} onClick={() => mudar(1)}>
          +
        </button>
      </div>
    </li>
  );
}

/** Tela para voluntários: só mutar/desmutar e subir/descer o volume, em botões grandes. */
export function Simples() {
  const canais = canaisVisiveis(permissoes.value, admin.value);
  return (
    <section class="tela tela-larga tela-simples" aria-labelledby="titulo-simples">
      <header class="tela-cabecalho">
        <h1 id="titulo-simples">Volume e mute</h1>
        <span class="suave">Cada toque em + ou − muda 2 dB. O volume tem um limite de segurança.</span>
      </header>
      {canais.length === 0 ? (
        <p class="suave">Nenhum canal liberado para o seu perfil.</p>
      ) : (
        <ul class="simples-lista">
          {canais.map((c) => (
            <Linha key={c} c={c} />
          ))}
        </ul>
      )}
    </section>
  );
}
