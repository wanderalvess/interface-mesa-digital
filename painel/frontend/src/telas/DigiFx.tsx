import { Fader } from "../componentes/Fader";
import { Medidor } from "../componentes/Medidor";
import { envioParaDbTexto, faderParaDbTexto } from "../dominio/db";
import {
  idDigiFader,
  idDigiMute,
  idFxEnvioAux,
  idFxFader,
  idFxMute,
} from "../dominio/ids";
import { TOTAL_AUX } from "../dominio/retornos";
import { definirVarios, valorDeMute } from "../estado/comandos";
import { estadoLido, valorDe } from "../estado/mesa";

/** Mute da mesa é invertido (0 = mutado). Vários IDs (DIGI L e R) mudam juntos. */
function BotaoMute({ ids, rotulo }: { ids: number[]; rotulo: string }) {
  const v = valorDe(ids[0]!).value;
  const mutado = v === 0;
  return (
    <button
      type="button"
      class="botao botao-alternar botao-alternar-perigo"
      aria-pressed={mutado}
      aria-label={rotulo}
      disabled={v === undefined || !estadoLido.value}
      onClick={() => definirVarios(ids, valorDeMute(!mutado))}
    >
      {v === undefined ? "Mute: —" : mutado ? "Mutado" : "Mutar"}
    </button>
  );
}

interface FaixaProps {
  titulo: string;
  detalhe: string;
  idFader: number;
  tambem?: number[];
  rotuloFader: string;
  idsMute: number[];
  rotuloMute: string;
  /** Envio para o AUX a (1–8). O DIGI não tem envios mapeados no protocolo: sem esta função não mostra a lista. */
  envio?: (a: number) => { id: number; rotulo: string };
  medidor?: string;
}

/** DIGI e retornos de FX como faixas, no padrão da mesa: fader, mute e envios para os AUX na mesma faixa. */
function FaixaRetorno({
  titulo,
  detalhe,
  idFader,
  tambem,
  rotuloFader,
  idsMute,
  rotuloMute,
  envio,
  medidor,
}: FaixaProps) {
  const lido = estadoLido.value;
  return (
    <section class="faixa-det faixa-digifx" aria-label={titulo}>
      <div class="det-fader">
        <Fader
          id={idFader}
          tambem={tambem}
          rotulo={rotuloFader}
          max={1300}
          texto={faderParaDbTexto}
          vertical
          desabilitado={!lido}
        />
        {medidor && <Medidor fonte={medidor} rotulo={`Nível do ${titulo}`} />}
      </div>
      <div class="det-meio">
        <div class="det-nome det-nome-fixo">
          <small>{detalhe}</small>
          <strong>{titulo}</strong>
        </div>
        <BotaoMute ids={idsMute} rotulo={rotuloMute} />
      </div>
      {envio ? (
        <div
          class="det-envios"
          role="group"
          aria-label={`Envios do ${titulo} para os AUX`}
        >
          {Array.from({ length: TOTAL_AUX }, (_, i) => i + 1).map((a, i) => {
            const e = envio(a);
            return (
              <div
                key={a}
                class={`det-envio${i === 0 ? " det-envio-grupo" : ""}`}
              >
                <span class="det-envio-nome">{a}</span>
                <Fader
                  id={e.id}
                  rotulo={e.rotulo}
                  max={1200}
                  mascaraPre
                  texto={envioParaDbTexto}
                  desabilitado={!lido}
                />
              </div>
            );
          })}
        </div>
      ) : (
        <p class="suave det-sem-envios">
          O DIGI ainda não tem envios para os AUX no painel (a mesa faz isso no
          app original).
        </p>
      )}
    </section>
  );
}

export function DigiFx() {
  return (
    <section class="tela tela-fixa tela-digifx" aria-labelledby="titulo-digifx">
      <h1 id="titulo-digifx" class="so-leitor">
        DIGI e FX
      </h1>
      <div class="digifx-fixo">
        <FaixaRetorno
          titulo="DIGI"
          detalhe="entrada digital, estéreo"
          idFader={idDigiFader(0)}
          tambem={[idDigiFader(1)]}
          rotuloFader="Fader do DIGI"
          idsMute={[idDigiMute(0), idDigiMute(1)]}
          rotuloMute="Mute do DIGI"
          medidor="digi"
        />
        {[1, 2].map((n) => (
          <FaixaRetorno
            key={n}
            titulo={`FX${n}`}
            detalhe="retorno de efeito"
            idFader={idFxFader(n)}
            rotuloFader={`Fader do FX${n}`}
            idsMute={[idFxMute(n)]}
            rotuloMute={`Mute do FX${n}`}
            envio={(a) => ({
              id: idFxEnvioAux(n, a),
              rotulo: `Envio do FX${n} para o AUX ${a}`,
            })}
          />
        ))}
      </div>
    </section>
  );
}
