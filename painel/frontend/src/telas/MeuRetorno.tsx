import { signal, useSignal } from "@preact/signals";
import { AbasDeCanais } from "../componentes/AbasDeCanais";
import { Fader } from "../componentes/Fader";
import { QuantosCanais } from "../componentes/QuantosCanais";
import { useCanaisDoRetorno } from "../componentes/useCanaisDoRetorno";
import { envioParaDbTexto, faderParaDbTexto } from "../dominio/db";
import { ID_LINK_MAIN, idAux, idBalancePar, idEnvioAux, idPanPar, parDoAux } from "../dominio/ids";
import { auxPermitidos, nomeDoPar, parLinkado, textoMuteAux, textoSolo } from "../dominio/retornos";
import { BotaoTirarEnvio } from "../componentes/BotaoTirarEnvio";
import { ControleBalance } from "../componentes/ControleBalance";
import { definirSoloAux } from "../estado/soloAutomatico";
import { definir } from "../estado/comandos";
import { estadoLido, nomeDado, nomeDadoDoPar, nomeDoCanal, rotuloDoAux, valorDe } from "../estado/mesa";
import { admin, permissoes, somenteLeitura } from "../estado/sessao";

const meuAux = signal(1);

/**
 * O músico mexe só no próprio retorno: o volume geral à esquerda e um fader em pé por instrumento, lado a lado
 * (mesmo desenho da tela Retornos). Quantos ver de cada vez é escolha do músico e fica guardada no aparelho dele.
 */
export function MeuRetorno() {
  const faixas = useCanaisDoRetorno("meu_retorno", useSignal(1));
  const canais = faixas.canais;
  const liberados = auxPermitidos(permissoes.value, admin.value);
  const k = liberados.includes(meuAux.value) ? meuAux.value : (liberados[0] ?? 1);
  const lido = estadoLido.value;
  const pode = liberados.includes(k);
  const mute = valorDe(idAux(k, "mute")).value;
  const solo = valorDe(idAux(k, "solo")).value;
  const soloLigado = solo !== undefined && (solo & 0x7fff) > 0;
  const par = parDoAux(k);
  const linkado = parLinkado(valorDe(ID_LINK_MAIN).value, par);
  // Tirar um instrumento vale para os dois lados do par: só para quem pode mexer nos dois.
  const meuNome = linkado ? nomeDadoDoPar(par) : nomeDado(`aux${k}`);
  const lados = linkado ? [k, k % 2 === 1 ? k + 1 : k - 1] : [k];
  const mexeNosLados = lados.every((a) => liberados.includes(a));

  return (
    <section class="tela tela-fixa meu-retorno" aria-labelledby="titulo-meu-retorno">
      <header class="barra-fixa barra-meu-retorno">
        <div>
          <h1 id="titulo-meu-retorno">{linkado ? `${nomeDoPar(par)} ⇄` : `AUX ${k}`}
            {meuNome && <span class="meu-retorno-nome"> · {meuNome}</span>}
          </h1>
          <span class="suave">
            {linkado ? "Retorno estéreo: cada instrumento tem volume e lado (balance). " : ""}O que você ouve no seu retorno. O som da igreja não muda.
            {pode && !mexeNosLados ? " Para tirar um instrumento dos dois lados, peça ao operador." : ""}
          </span>
        </div>
        {liberados.length > 1 && (
          <label class="campo-rotulo">
            Retorno{" "}
            <select class="seletor" value={k} aria-label="Escolher retorno" onChange={(e) => (meuAux.value = Number((e.target as HTMLSelectElement).value))}>
              {liberados.map((n) => (
                <option key={n} value={n}>
                  {rotuloDoAux(n)}
                </option>
              ))}
            </select>
          </label>
        )}
        <AbasDeCanais rotulo="Grupos de instrumentos" bancos={faixas.bancos} indice={faixas.indice} aoEscolher={faixas.escolherBanco} />
        <QuantosCanais opcoes={faixas.opcoes} atual={faixas.tam} aoEscolher={faixas.escolherQuantos} />
      </header>

      {!pode && <p class="vazio">Seu perfil não tem retornos liberados.</p>}
      <div class="retornos-fixo">
        <aside class="faixa faixa-aux faixa-aux-geral" aria-label="Volume geral do meu retorno">
          <div class="faixa-cabecalho faixa-cabecalho-fixo">
            <span class="faixa-num">TUDO</span>
            <span class="faixa-nome">Volume geral</span>
          </div>
          <div class="faixa-fader">
            <Fader id={idAux(k, "master_fader")} rotulo="Volume geral do retorno" max={1300} texto={faderParaDbTexto} vertical desabilitado={!pode || !lido} />
          </div>
          <div class="faixa-aux-acoes">
            <button
              type="button"
              class="botao botao-alternar botao-alternar-perigo"
              aria-pressed={mute === 0}
              disabled={mute === undefined || !lido || !pode}
              onClick={() => mute !== undefined && definir(idAux(k, "mute"), mute === 0 ? 1 : 0)}
            >
              {textoMuteAux(mute)}
            </button>
            <button type="button" class="botao botao-alternar" aria-pressed={soloLigado} disabled={solo === undefined || !lido || !pode} onClick={() => definirSoloAux(k, !soloLigado)}>
              {solo === undefined ? textoSolo(solo) : soloLigado ? "Solo ligado" : "Solo"}
            </button>
            {linkado && (
              <div class="par-linkado" role="group" aria-label={`Par linkado ${nomeDoPar(par)}`}>
                <ControleBalance id={idPanPar(par)} rotulo="PAN" desabilitado={!pode || !lido} compacto />
              </div>
            )}
          </div>
        </aside>

        <ul ref={faixas.refFaixas} class="faixas faixas-envios" data-quantos={faixas.tam} style={{ "--n": canais.length }} aria-label="Volumes dos instrumentos no retorno">
          {canais.map((c) => (
            <li key={`${k}-${c}`} class={`faixa faixa-envio${linkado ? " faixa-envio-par" : ""}`}>
              <div class="faixa-cabecalho faixa-cabecalho-fixo" title={nomeDoCanal(c)}>
                <span class="faixa-num">CH {c}</span>
                <span class="faixa-nome">{nomeDoCanal(c)}</span>
              </div>
              {linkado && <ControleBalance id={idBalancePar(par, c)} rotulo={`Balance do CH ${c}`} desabilitado={!pode || !lido} compacto />}
              <div class="faixa-fader">
                <Fader id={idEnvioAux(c, k)} rotulo={`Envio do CH ${c} para o AUX ${k}`} max={1200} mascaraPre texto={envioParaDbTexto} vertical desabilitado={!pode || !lido} />
              </div>
              {mexeNosLados && (
                <div class="faixa-envio-botoes">
                  <BotaoTirarEnvio ids={lados.map((a) => idEnvioAux(c, a))} fonte={nomeDoCanal(c)} destino="seu retorno" desabilitado={!pode || !lido || somenteLeitura.value} />
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
