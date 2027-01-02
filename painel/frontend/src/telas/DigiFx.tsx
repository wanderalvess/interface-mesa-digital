import { Fader } from "../componentes/Fader";
import { Botao } from "../componentes/Botao";
import { Medidor } from "../componentes/Medidor";
import { Modal } from "../componentes/Modal";
import { useState } from "preact/hooks";
import { DigiProc } from "./DigiProc";
import { EfeitoFx } from "./EfeitoFx";
import { envioParaDbTexto, faderParaDbTexto } from "../dominio/db";
import {
  idDigiFader,
  idDigiEnvioAux,
  idDigiMute,
  idFxEnvioAux,
  idFxFader,
  idFxMute,
} from "../dominio/ids";
import { TOTAL_AUX } from "../dominio/retornos";
import { definirVarios, valorDeMute } from "../estado/comandos";
import { mudoPeloGrupo } from "../estado/gruposMute";
import { estadoLido, nomeDado, rotuloDoAux, valorDe } from "../estado/mesa";

/** Mute da mesa é invertido (0 = mutado). Vários IDs (DIGI L e R) mudam juntos. */
function BotaoMute({ ids, alvo, rotulo }: { ids: number[]; alvo: string; rotulo: string }) {
  const v = valorDe(ids[0]!).value;
  const mutado = v === 0;
  const peloGrupo = mudoPeloGrupo(alvo);
  return (
    <button
      type="button"
      class={`botao botao-alternar botao-alternar-perigo${peloGrupo ? " mudo-pelo-grupo" : ""}`}
      aria-pressed={mutado}
      aria-label={rotulo + peloGrupo}
      disabled={v === undefined || !estadoLido.value}
      onClick={() => definirVarios(ids, valorDeMute(!mutado))}
    >
      {v === undefined ? "Mute: —" : mutado ? "Mutado" : peloGrupo ? "Mudo no grupo" : "Mutar"}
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
  /** Nome deste retorno nos grupos de mute ("digi", "fx1"). */
  alvoMute: string;
  rotuloMute: string;
  /** Envio para o AUX a (1–8). `tambem` = o mesmo valor no outro lado do estéreo (DIGI). */
  envio?: (a: number) => { id: number; rotulo: string; tambem?: number[] };
  medidor?: string;
  /** Abre a janela do efeito e do EQ (só nos retornos FX). */
  aoAbrirEfeito?: () => void;
  /** Texto do botão que abre a janela (padrão "Efeito e EQ"; no DIGI, "Gate, comp e EQ"). */
  textoAcao?: string;
}

/** DIGI e retornos de FX como faixas, no padrão da mesa: fader, mute e envios para os AUX na mesma faixa. */
function FaixaRetorno({
  titulo,
  detalhe,
  idFader,
  tambem,
  rotuloFader,
  idsMute, alvoMute,
  rotuloMute,
  envio,
  medidor,
  aoAbrirEfeito,
  textoAcao = "Efeito e EQ",
}: FaixaProps) {
  const lido = estadoLido.value;
  const comNomes = [1, 2, 3, 4, 5, 6, 7, 8].some((k) => nomeDado(`aux${k}`));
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
      <div class="det-nome det-nome-fixo">
        <small>{detalhe}</small>
        <strong>{titulo}</strong>
      </div>
      <div class="det-meio">
        <BotaoMute ids={idsMute} alvo={alvoMute} rotulo={rotuloMute} />
        {aoAbrirEfeito && (
          <Botao onClick={aoAbrirEfeito} aria-label={`${textoAcao} do ${titulo}`}>
            {textoAcao}
          </Botao>
        )}
      </div>
      {envio ? (
        <div
          class={`det-envios${comNomes ? " det-envios-com-nome" : ""}`}
          role="group"
          aria-label={`Envios do ${titulo} para os AUX`}
        >
          {Array.from({ length: TOTAL_AUX }, (_, i) => i + 1).map((a, i) => {
            const e = envio(a);
            return (
              <div
                key={a}
                class={`det-envio${i === 0 ? " det-envio-grupo" : ""}`}
                title={nomeDado(`aux${a}`) ? rotuloDoAux(a) : undefined}
              >
                <span class="det-envio-nome">
                  <span class="det-envio-aux">AUX </span>
                  {a}
                  {nomeDado(`aux${a}`) && <small class="det-envio-dado">{nomeDado(`aux${a}`)}</small>}
                </span>
                <Fader
                  id={e.id}
                  tambem={e.tambem}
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
  const [efeito, setEfeito] = useState<number | null>(null);
  const [digiProc, setDigiProc] = useState(false);
  return (
    <section class="tela tela-fixa tela-digifx" aria-labelledby="titulo-digifx">
      <h1 id="titulo-digifx" class="so-leitor">
        DIGI e FX
      </h1>
      <details class="guia-fx">
        <summary>Como usar os efeitos (reverb, delay)</summary>
        <ol>
          <li>
            <strong>Mandar o som para o efeito:</strong> na tela do canal (ou no Mixer, visão Detalhada), suba o envio <strong>FX1</strong> ou <strong>FX2</strong>. Quanto mais alto, mais efeito naquele canal.
          </li>
          <li>
            <strong>Ouvir o efeito:</strong> aqui, o fader do <strong>FX1</strong> ou <strong>FX2</strong> é o volume do efeito que volta para a mesa. Sem ele aberto (e sem mute), não se ouve nada.
          </li>
          <li>
            <strong>Efeito no retorno do músico:</strong> os números 1 a 8 da faixa são o quanto do efeito vai para cada AUX.
          </li>
          <li>
            <strong>Ajustar o efeito:</strong> toque em <strong>Efeito e EQ</strong> para mudar a duração, o tempo do eco e o TAP TEMPO. Só o tipo do efeito (sala, plate, eco…) é escolhido na própria mesa.
          </li>
        </ol>
      </details>
      <div class="digifx-fixo">
        <FaixaRetorno
          titulo="DIGI"
          detalhe="entrada digital, estéreo"
          idFader={idDigiFader(0)}
          tambem={[idDigiFader(1)]}
          rotuloFader="Fader do DIGI"
          idsMute={[idDigiMute(0), idDigiMute(1)]}
          alvoMute="digi"
          rotuloMute="Mute do DIGI"
          medidor="digi"
          aoAbrirEfeito={() => setDigiProc(true)}
          textoAcao="Gate, comp e EQ"
          envio={(a) => ({
            id: idDigiEnvioAux(0, a),
            tambem: [idDigiEnvioAux(1, a)],
            rotulo: `Envio do DIGI para o AUX ${a}`,
          })}
        />
        {[1, 2].map((n) => (
          <FaixaRetorno
            key={n}
            titulo={`FX${n}`}
            detalhe="volta do efeito para a mesa"
            idFader={idFxFader(n)}
            rotuloFader={`Fader do FX${n}`}
            idsMute={[idFxMute(n)]}
            alvoMute={`fx${n}`}
            rotuloMute={`Mute do FX${n}`}
            medidor={`fx${n}`}
            aoAbrirEfeito={() => setEfeito(n)}
            envio={(a) => ({
              id: idFxEnvioAux(n, a),
              rotulo: `Envio do FX${n} para o AUX ${a}`,
            })}
          />
        ))}
      </div>
      {digiProc && (
        <Modal aberto larga titulo="Gate, compressor e EQ do DIGI" aoFechar={() => setDigiProc(false)} acoes={<Botao onClick={() => setDigiProc(false)}>Fechar</Botao>}>
          <DigiProc />
        </Modal>
      )}
      {efeito !== null && (
        <Modal aberto larga titulo={`Efeito e EQ do FX${efeito}`} aoFechar={() => setEfeito(null)} acoes={<Botao onClick={() => setEfeito(null)}>Fechar</Botao>}>
          <EfeitoFx n={efeito} />
        </Modal>
      )}
    </section>
  );
}
