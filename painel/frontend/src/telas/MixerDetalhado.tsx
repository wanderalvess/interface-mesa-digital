import { RotuloComNome } from "../componentes/RotuloComNome";
import { useState } from "preact/hooks";
import { Ajuste } from "../componentes/Ajuste";
import { BotaoMute, BotaoSolo } from "../componentes/BotoesMS";
import { Fader } from "../componentes/Fader";
import { MarcaDoCanal, estiloDaCor } from "../componentes/MarcaDoCanal";
import { Medidor } from "../componentes/Medidor";
import { LedsDinamica, MiniEq } from "../componentes/MiniEq";
import { envioParaDbTexto, faderParaDbTexto } from "../dominio/db";
import { idCanal, idEnvioAux } from "../dominio/ids";
import { ganhoEntradaTexto, panTexto, podeAbrirCanal, podeNoCanalTela } from "../dominio/mixer";
import { canalSelecionado } from "../estado/canal";
import { estadoLido, nomeDado, nomeDadoDoLado, nomeDoCanal, nomeDoMaster, valorDe } from "../estado/mesa";
import { irPara } from "../estado/roteador";
import { admin, permissoes, somenteLeitura } from "../estado/sessao";
import { Confirma48v, desligar48v } from "./Canal";


function Botao48v({ c, desabilitado }: { c: number; desabilitado: boolean }) {
  const [modal, setModal] = useState(false);
  const v = valorDe(idCanal(c, "48v")).value;
  const ligado = v === 1;
  return (
    <>
      <button
        type="button"
        class="botao-ms botao-48v"
        aria-pressed={ligado}
        aria-label={`48 V do canal ${c}: ${v === undefined ? "sem leitura" : ligado ? "ligado" : "desligado"}`}
        title="Alimentação fantasma (só microfone condensador)"
        disabled={desabilitado || v === undefined}
        onClick={() => (ligado ? void desligar48v(c) : setModal(true))}
      >
        48v
      </button>
      {modal && <Confirma48v c={c} aoFechar={() => setModal(false)} />}
    </>
  );
}

/** Uma linha de envio (AUX, FX ou MAIN): rótulo e um fader deitado pequeno. Nível sempre em dB. */
function Envio({ id, nome, dado = "", rotulo, desabilitado, inicio }: { id: number; nome: string; dado?: string; rotulo: string; desabilitado: boolean; inicio?: boolean }) {
  return (
    <div class={`det-envio${inicio ? " det-envio-grupo" : ""}`} title={dado ? `${rotulo} (${dado})` : undefined}>
      <span class="det-envio-nome">
        {nome}
        {dado && <small class="det-envio-dado">{dado}</small>}
      </span>
      <Fader id={id} rotulo={rotulo} max={1200} mascaraPre texto={envioParaDbTexto} desabilitado={desabilitado} />
    </div>
  );
}

/**
 * Canal na visão detalhada, no estilo da própria mesa: medidor e fader, ganho, 48 V, M, S, pan e os envios
 * (AUX 1–8, FX 1–2, MAIN L/R) na mesma tela, sem abrir a tela do canal. Cada controle só aparece se o perfil pode mexer.
 */
export function FaixaDetalhada({ c }: { c: number }) {
  // Com algum nome dado, todas as linhas de envio usam o mesmo desenho (os faders continuam alinhados).
  const comNomes = [1, 2, 3, 4, 5, 6, 7, 8].some((k) => nomeDado(`aux${k}`)) || Boolean(nomeDadoDoLado("l") || nomeDadoDoLado("r"));
  const pode = podeNoCanalTela(permissoes.value, admin.value, c);
  const lido = estadoLido.value;
  const travado = !lido || somenteLeitura.value;
  const selecionado = canalSelecionado.value === c;
  const abrir = () => {
    canalSelecionado.value = c;
    if (podeAbrirCanal(permissoes.value, admin.value)) irPara("canal");
  };
  const auxs = Array.from({ length: 8 }, (_, i) => i + 1).filter((k) => pode.aux(k));

  return (
    <div class={`faixa-det${selecionado ? " faixa-selecionada" : ""}`}>
      <div class="det-fader">
        <Fader id={idCanal(c, "fader")} rotulo={`Volume do canal ${c}`} max={1300} texto={faderParaDbTexto} vertical desabilitado={travado || !pode.volume} idMute={idCanal(c, "mute")} />
        <Medidor fonte={String(c)} rotulo={`Nível do canal ${c}`} />
      </div>

      <div class="det-meio">
        <button type="button" class="det-nome" style={estiloDaCor(c)} onClick={abrir} aria-label={`Canal ${c}: ${nomeDoCanal(c)}`} title="Abrir o canal completo">
          <small>
            <MarcaDoCanal c={c} tamanho={14} /> CH {c}
          </small>
          <strong>{nomeDoCanal(c)}</strong>
        </button>
        {pode.preamp && (
          <div class="ajuste-mini">
            <Ajuste id={idCanal(c, "ganho")} rotulo="GAIN" min={0} max={63} texto={ganhoEntradaTexto} desabilitado={travado} />
          </div>
        )}
        <div class="det-botoes">
          {pode.preamp && <Botao48v c={c} desabilitado={travado} />}
          <BotaoMute ids={[idCanal(c, "mute")]} alvo={c} rotulo={`Mutar canal ${c}`} desabilitado={travado || !pode.volume} />
          <BotaoSolo id={idCanal(c, "solo")} rotulo={`Solo do canal ${c}`} desabilitado={travado || !pode.volume} />
        </div>
        {pode.ajustes && (
          <div class="ajuste-mini">
            <Ajuste id={idCanal(c, "pan")} rotulo="PAN" min={0} max={200} texto={panTexto} desabilitado={travado} />
          </div>
        )}
        {(pode.eq || pode.dinamica) && (
          <div class="det-dinamica">
            <MiniEq c={c} />
            <LedsDinamica c={c} />
          </div>
        )}
      </div>

      <div class={`det-envios${comNomes ? " det-envios-com-nome" : ""}`} role="group" aria-label={`Envios do canal ${c}`}>
        {auxs.map((k, i) => (
          <Envio key={k} id={idEnvioAux(c, k)} nome={`${k}`} dado={nomeDado(`aux${k}`)} rotulo={`Envio do CH ${c} para o AUX ${k}`} desabilitado={travado} inicio={i === 0} />
        ))}
        {pode.ajustes && (
          <>
            <Envio id={idCanal(c, "fx1")} nome="FX1" rotulo={`Envio do CH ${c} para FX 1`} desabilitado={travado} inicio />
            <Envio id={idCanal(c, "fx2")} nome="FX2" rotulo={`Envio do CH ${c} para FX 2`} desabilitado={travado} />
            <Envio id={idCanal(c, "main_l")} nome="L" dado={nomeDadoDoLado("l")} rotulo={`Envio do CH ${c} para MAIN L`} desabilitado={travado} inicio />
            <Envio id={idCanal(c, "main_r")} nome="R" dado={nomeDadoDoLado("r")} rotulo={`Envio do CH ${c} para MAIN R`} desabilitado={travado} />
          </>
        )}
      </div>
    </div>
  );
}

/** Faixa de medidores dos AUX 1..8 e do Master L/R, sempre visível embaixo (os canais já têm medidor na própria faixa). */
export function FaixaMedidores({ comDigi }: { comDigi: boolean }) {
  return (
    <div class="faixa-medidores" role="group" aria-label="Medidores dos AUX e do Master">
      {[1, 2, 3, 4, 5, 6, 7, 8].map((k) => (
        <div key={`aux${k}`} class="med-celula">
          <RotuloComNome rotulo={`AUX ${k}`} nome={nomeDado(`aux${k}`)} />
          <Medidor fonte={`aux${k}`} rotulo={`Nível do AUX ${k}`} />
        </div>
      ))}
      {comDigi && (
        <>
          <div class="med-celula">
            <RotuloComNome rotulo="M L" nome={nomeDadoDoLado("l")} />
            <Medidor fonte="master_l" rotulo={`Nível do ${nomeDoMaster("l")}`} />
          </div>
          <div class="med-celula">
            <RotuloComNome rotulo="M R" nome={nomeDadoDoLado("r")} />
            <Medidor fonte="master_r" rotulo={`Nível do ${nomeDoMaster("r")}`} />
          </div>
        </>
      )}
    </div>
  );
}
