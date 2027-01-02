import { signal } from "@preact/signals";
import { useEffect, useState } from "preact/hooks";
import { renomearAux } from "../estado/controlador";
import { AbasDeCanais } from "../componentes/AbasDeCanais";
import { Botao } from "../componentes/Botao";
import { CampoTexto } from "../componentes/CampoTexto";
import { mensagemDe } from "../componentes/useCarga";
import { mostrarAviso } from "../estado/avisos";
import { BotaoPrePos } from "../componentes/BotaoPrePos";
import { BotaoTirarEnvio } from "../componentes/BotaoTirarEnvio";
import { ControleBalance } from "../componentes/ControleBalance";
import { Fader } from "../componentes/Fader";
import { Modal } from "../componentes/Modal";
import { QuantosCanais } from "../componentes/QuantosCanais";
import { useCanaisDoRetorno } from "../componentes/useCanaisDoRetorno";
import { compThresholdParaDb, dbParaCompThreshold, envioParaDbTexto, faderParaDbTexto } from "../dominio/db";
import { Ajuste } from "../componentes/Ajuste";
import { Geq } from "../componentes/Geq";
import { MiniGeq } from "../componentes/MiniGeq";
import { ID_LINK_MAIN, idAux, idBalancePar, idDigiEnvioAux, idEnvioAux, idGeqAux, idGeqAuxOn, idPanPar, parDoAux } from "../dominio/ids";
import {
  auxPermitidos,
  nomeDoPar,
  ATRASO_AUX_MAX,
  CANAIS,
  CEILING_MAX,
  ceilingDb,
  detectorRms,
  eSubgrupo,
  limiterLigado,
  palavraComCeiling,
  palavraComDetector,
  palavraComLimiter,
  palavraComSubgrupo,
  parLinkado,
  textoAtrasoAux,
  textoCeiling,
  textoGanhoComp,
  textoLigado,
  textoMs,
  textoMuteAux,
  textoRatio,
  textoSolo,
  textoThreshold,
} from "../dominio/retornos";
import { auxSelecionado as auxAtivo, canaisPorTela } from "../estado/canal";
import { definir } from "../estado/comandos";
import { definirSoloAutomatico, definirSoloAux, soloAutomatico } from "../estado/soloAutomatico";
import { pedidosPendentes } from "../estado/monitor";
import { mudoPeloGrupo } from "../estado/gruposMute";
import { estadoLido, nomeDado, nomeDadoDoPar, nomeDoAux, nomeDoCanal, nomes, rotuloDoAux, rotuloDoPar, valorDe } from "../estado/mesa";
import { modoDireto } from "../estado/modoDireto";
import { admin, permissoes, somenteLeitura } from "../estado/sessao";
import { MonitorPessoal } from "./MonitorPessoal";
import { PeqAux } from "./PeqAux";

/** Primeiro canal do grupo aberto. */
const guia = signal(1);

/** Só para os testes: volta à escolha inicial (AUX 1, canal 1, quantidade de fábrica). */
export function reiniciarTelaRetornos(): void {
  auxAtivo.value = 1;
  guia.value = 1;
  canaisPorTela.value = {};
}

/** Os AUX que a mudança vale: com o par linkado, o app oficial grava os dois lados juntos. */
function auxDaMudanca(k: number): number[] {
  const par = parDoAux(k);
  return parLinkado(valorDe(ID_LINK_MAIN).value, par) ? [2 * par - 1, 2 * par] : [k];
}

/** Fase, modo (AUX ou subgrupo), atraso e limiter do retorno (firmware 1.0.3). */
function SaidaAux({ k }: { k: number }) {
  const travado = !estadoLido.value || somenteLeitura.value;
  const fase = valorDe(idAux(k, "fase")).value;
  const palavra = valorDe(idAux(k, "modo_saida")).value;
  const atraso = valorDe(idAux(k, "delay")).value;
  const grupo = eSubgrupo(palavra);
  const limiter = limiterLigado(palavra);
  const ceiling = ceilingDb(palavra);
  const nova = (f: (p: number | undefined) => number) => auxDaMudanca(k).forEach((a) => definir(idAux(a, "modo_saida"), f(valorDe(idAux(a, "modo_saida")).value)));
  return (
    <section class="cartao" aria-labelledby={`t-saida-aux-${k}`}>
      <h3 id={`t-saida-aux-${k}`}>Saída do retorno</h3>
      {auxDaMudanca(k).length > 1 && <p class="suave">{rotuloDoPar(parDoAux(k))} estão linkados: a mudança vale para os dois.</p>}
      <div class="linha">
        <button
          type="button"
          class="botao botao-alternar"
          aria-pressed={fase === 0}
          disabled={travado || fase === undefined}
          onClick={() => fase !== undefined && auxDaMudanca(k).forEach((a) => definir(idAux(a, "fase"), fase === 0 ? 1 : 0))}
        >
          Fase invertida: {fase === undefined ? "—" : fase === 0 ? "sim" : "não"}
        </button>
        <button
          type="button"
          class="botao botao-alternar"
          aria-pressed={grupo}
          disabled={travado || palavra === undefined}
          title="Subgrupo: este retorno passa a receber um grupo de canais em vez de uma mistura de palco"
          onClick={() => nova((p) => palavraComSubgrupo(p, !grupo))}
        >
          Modo: {palavra === undefined ? "—" : grupo ? "subgrupo" : "AUX"}
        </button>
      </div>
      <label class="ajuste">
        <span>Atraso: {textoAtrasoAux(atraso)}</span>
        <input
          type="range"
          class="fader"
          min={0}
          max={ATRASO_AUX_MAX}
          step={1}
          value={atraso ?? 0}
          disabled={travado || atraso === undefined}
          aria-label={`Atraso do AUX ${k}`}
          aria-valuetext={textoAtrasoAux(atraso)}
          onInput={(e) => {
            const n = Number((e.target as HTMLInputElement).value);
            auxDaMudanca(k).forEach((a) => definir(idAux(a, "delay"), n));
          }}
        />
      </label>
      <div class="linha">
        <button type="button" class="botao botao-alternar" aria-pressed={limiter} disabled={travado || palavra === undefined} onClick={() => nova((p) => palavraComLimiter(p, !limiter))}>
          Limiter: {palavra === undefined ? "—" : limiter ? "ligado" : "desligado"}
        </button>
        <label class="ajuste">
          <span>Ceiling: {textoCeiling(ceiling)}</span>
          <input
            type="range"
            class="fader"
            min={0}
            max={CEILING_MAX}
            step={1}
            value={ceiling}
            disabled={travado || palavra === undefined || !limiter}
            aria-label={`Ceiling do limiter do AUX ${k}`}
            aria-valuetext={textoCeiling(ceiling)}
            onInput={(e) => {
              const n = Number((e.target as HTMLInputElement).value);
              nova((p) => palavraComCeiling(p, n));
            }}
          />
        </label>
      </div>
    </section>
  );
}

function AjustesAux({ k, aoFechar }: { k: number; aoFechar: () => void }) {
  const on = valorDe(idAux(k, "comp_on")).value;
  const palavra = valorDe(idAux(k, "modo_saida")).value;
  const rms = detectorRms(palavra);
  const lido = estadoLido.value;
  const travado = !lido || somenteLeitura.value;
  return (
    <Modal aberto larga titulo={`Compressor e saída do ${rotuloDoAux(k)}`} aoFechar={aoFechar} acoes={<Botao onClick={aoFechar}>Fechar</Botao>}>
      <SaidaAux k={k} />
      <h3>Compressor do retorno</h3>
      <button
        type="button"
        class="botao botao-alternar"
        aria-pressed={on === 1}
        disabled={on === undefined || !estadoLido.value}
        onClick={() => on !== undefined && definir(idAux(k, "comp_on"), on === 1 ? 0 : 1)}
      >
        Compressor: {textoLigado(on)}
      </button>
      <Ajuste id={idAux(k, "comp_threshold")} rotulo="Threshold" min={-80} max={0} step={0.5} daMesa={compThresholdParaDb} paraMesa={(db) => dbParaCompThreshold(db, 80)} texto={textoThreshold} desabilitado={travado} />
      <Ajuste id={idAux(k, "comp_ratio")} rotulo="Ratio" min={100} max={4000} daMesa={(v) => Math.min(v, 4000)} texto={textoRatio} desabilitado={travado} />
      <Ajuste id={idAux(k, "comp_attack")} rotulo="Attack" min={1} max={10000} texto={textoMs} desabilitado={travado} />
      <Ajuste id={idAux(k, "comp_release")} rotulo="Release" min={50} max={50000} step={50} texto={textoMs} desabilitado={travado} />
      <Ajuste id={idAux(k, "comp_ganho")} rotulo="Ganho" min={1200} max={1400} texto={textoGanhoComp} desabilitado={travado} />
      <div class="linha-campo">
        <span id={`detector-aux-${k}`}>Detector</span>
        <div class="abas abas-segmento" role="group" aria-labelledby={`detector-aux-${k}`}>
          <button type="button" class="aba" aria-pressed={palavra !== undefined && !rms} disabled={travado || palavra === undefined} onClick={() => definir(idAux(k, "modo_saida"), palavraComDetector(palavra, false))}>
            PEAK · rápido
          </button>
          <button type="button" class="aba" aria-pressed={rms} disabled={travado || palavra === undefined} onClick={() => definir(idAux(k, "modo_saida"), palavraComDetector(palavra, true))}>
            RMS · suave
          </button>
        </div>
      </div>
      <PeqAux k={k} />
    </Modal>
  );
}

/** GEQ do retorno em tela cheia: 15 bandas com espaço para o dedo (no celular em pé, uma linha por banda). */
function GeqAux({ k, aoFechar }: { k: number; aoFechar: () => void }) {
  return (
    <Modal aberto cheia titulo={`EQ gráfico · ${rotuloDoAux(k)}`} aoFechar={aoFechar} acoes={<Botao variante="primario" onClick={aoFechar}>Fechar</Botao>}>
      <Geq
        telaCheia
        titulo={`EQ gráfico do ${nomeDoAux(k)}`}
        sub="15 bandas, ±12 dB. Vale só para este retorno."
        idsBanda={(b) => [idGeqAux(k, b)]}
        idsOn={[idGeqAuxOn(k)]}
        desabilitado={somenteLeitura.value}
      />
    </Modal>
  );
}

function RenomearAux({ k, aoFechar }: { k: number; aoFechar: () => void }) {
  const [nome, setNome] = useState(nomes.value[`aux${k}`] ?? "");
  const [ocupado, setOcupado] = useState(false);
  const salvar = async (e?: Event) => {
    e?.preventDefault();
    setOcupado(true);
    try {
      await renomearAux(k, nome.trim());
      mostrarAviso(nome.trim() ? `AUX ${k} agora se chama "${nome.trim()}".` : `AUX ${k} voltou ao nome padrão.`, "sucesso");
      aoFechar();
    } catch (err) {
      mostrarAviso(mensagemDe(err, "Não foi possível renomear o retorno."), "erro", 6000);
    } finally {
      setOcupado(false);
    }
  };
  return (
    <Modal
      aberto
      titulo={`Nome do AUX ${k}`}
      aoFechar={aoFechar}
      acoes={
        <>
          <Botao variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao variante="primario" ocupado={ocupado} onClick={() => void salvar()}>
            Salvar nome
          </Botao>
        </>
      }
    >
      <form onSubmit={(e) => void salvar(e)}>
        <CampoTexto rotulo="Nome do retorno (até 30 letras; vazio volta ao padrão)" value={nome} maxLength={30} placeholder="Ex.: Retorno do baterista" onInput={(e) => setNome((e.target as HTMLInputElement).value)} />
      </form>
    </Modal>
  );
}

export function Retornos() {
  const [ajustes, setAjustes] = useState(false);
  const [geqAberto, setGeqAberto] = useState(false);
  const [renomeando, setRenomeando] = useState(false);
  const [musicos, setMusicos] = useState(false);
  const faixas = useCanaisDoRetorno("retornos", guia);
  const liberados = auxPermitidos(permissoes.value, admin.value);
  // Se o AUX escolhido não é permitido para este perfil, vai para o primeiro liberado.
  const k = liberados.includes(auxAtivo.value) ? auxAtivo.value : (liberados[0] ?? 1);
  const pode = liberados.includes(k);
  const lido = estadoLido.value;
  const mute = valorDe(idAux(k, "mute")).value;
  const peloGrupo = mudoPeloGrupo(`aux${k}`);
  const solo = valorDe(idAux(k, "solo")).value;
  const soloLigado = solo !== undefined && (solo & 0x7fff) > 0;
  const mascaraLink = valorDe(ID_LINK_MAIN).value;
  const par = parDoAux(k);
  const linkado = parLinkado(mascaraLink, par);
  const subgrupo = eSubgrupo(valorDe(idAux(k, "modo_saida")).value);
  // Tirar um canal do retorno vale para os dois lados do par: só para quem pode mexer nos dois.
  const lados = [k, ...auxDaMudanca(k).filter((a) => a !== k)];
  const podeTirar = pode && !somenteLeitura.value && lados.every((a) => liberados.includes(a));
  const destino = linkado ? rotuloDoPar(par) : rotuloDoAux(k);
  const soloAuto = soloAutomatico.value;
  // Solo automático: o solo do retorno escolhido liga sozinho e, ao trocar de retorno ou sair da tela, desliga.
  useEffect(() => {
    if (!soloAuto || !lido || !pode) return;
    const lados = auxDaMudanca(k);
    lados.forEach((a) => definirSoloAux(a, true));
    return () => lados.forEach((a) => definirSoloAux(a, false));
  }, [soloAuto, lido, pode, k, linkado]);
  // De fábrica, a tela larga mostra todos os canais numa fileira (como a mesa e o AX Control) e a estreita, 8; a pessoa pode mudar.
  const canais = faixas.canais;
  const abasDeCanais = <AbasDeCanais rotulo="Bancos de canais para envio" bancos={faixas.bancos} indice={faixas.indice} aoEscolher={faixas.escolherBanco} />;
  // No PC as abas dos canais ficam na segunda linha, só quando existem: a quantidade não sai do lugar ao ser trocada.
  const largo = faixas.opcoes.includes(CANAIS);

  return (
    <section class="tela tela-fixa tela-retornos" aria-labelledby="titulo-retornos">
      <header class="barra-fixa">
        <h1 id="titulo-retornos" class="so-leitor">
          Retornos (auxiliares)
        </h1>
        <div class="abas" role="tablist" aria-label="Escolher retorno">
          {liberados.map((n) => (
            <button key={n} type="button" role="tab" class="aba" aria-selected={n === k} title={nomeDado(`aux${n}`) ? rotuloDoAux(n) : undefined} onClick={() => (auxAtivo.value = n)}>
              {nomeDoAux(n)}
              {parLinkado(mascaraLink, parDoAux(n)) && <span aria-label=", linkado"> ⇄</span>}
            </button>
          ))}
        </div>
        {!largo && abasDeCanais}
        <QuantosCanais opcoes={faixas.opcoes} atual={faixas.tam} aoEscolher={faixas.escolherQuantos} />
        {!modoDireto.value && (admin.value || permissoes.value.master === true) && (
          <button type="button" class={`botao botao-musicos${pedidosPendentes.value > 0 ? " botao-musicos-pedindo" : ""}`} title="Músicos no celular: quem pode mexer no próprio retorno" onClick={() => setMusicos(true)}>
            <span>
              Músicos<span class="so-largo"> no celular</span>
            </span>
            {pedidosPendentes.value > 0 && <span class="chip-numero">{pedidosPendentes.value}</span>}
          </button>
        )}
        {largo && abasDeCanais}
      </header>

      <div class="retornos-fixo">
        <aside class="faixa faixa-aux" aria-label={`Volume geral do AUX ${k}`}>
          <div class="faixa-cabecalho faixa-cabecalho-fixo">
            <span class="faixa-num">{nomeDado(`aux${k}`) ? `AUX ${k}` : "RETORNO"}</span>
            <span class="faixa-nome">{nomeDoAux(k)}</span>
          </div>
          <div class="faixa-fader">
            <Fader id={idAux(k, "master_fader")} rotulo={`Volume geral do AUX ${k}`} max={1300} texto={faderParaDbTexto} vertical desabilitado={!pode || !lido} />
          </div>
          <div class="faixa-aux-acoes">
            <button
              type="button"
              class={`botao botao-alternar botao-alternar-perigo${peloGrupo ? " mudo-pelo-grupo" : ""}`}
              title={peloGrupo ? `${rotuloDoAux(k)}${peloGrupo}` : undefined}
              aria-pressed={mute === 0}
              disabled={mute === undefined || !lido || !pode}
              onClick={() => mute !== undefined && auxDaMudanca(k).forEach((a) => definir(idAux(a, "mute"), mute === 0 ? 1 : 0))}
            >
              {peloGrupo && mute !== 0 ? "Mudo no grupo" : textoMuteAux(mute)}
            </button>
            <button type="button" class="botao botao-alternar botao-alternar-solo" aria-pressed={soloLigado} disabled={solo === undefined || !lido || !pode} onClick={() => auxDaMudanca(k).forEach((a) => definirSoloAux(a, !soloLigado))}>
              {solo === undefined ? textoSolo(solo) : soloLigado ? "Solo ligado" : "Solo"}
            </button>
            <label class="solo-automatico" title="Ao escolher um retorno, o solo dele liga sozinho, para ouvir no fone o que você está montando.">
              <input type="checkbox" checked={soloAuto} onChange={(e) => definirSoloAutomatico((e.currentTarget as HTMLInputElement).checked)} />
              <span>Solo automático</span>
            </label>
            {linkado ? (
              <div class="par-linkado" role="group" aria-label={`Par linkado ${nomeDoPar(par)}`}>
                <strong title={nomeDadoDoPar(par) || undefined}>{nomeDoPar(par)}</strong>
                <ControleBalance id={idPanPar(par)} rotulo="PAN do par" desabilitado={!pode || !lido} compacto />
              </div>
            ) : (
              <span class="suave par-sem-link" title={`Sem link: ${rotuloDoPar(par)} são retornos separados. Para linkar, use o app da mesa: o link copia o AUX da esquerda para o da direita.`}>
                Sem link
              </span>
            )}
            {pode && (
              <button type="button" class="botao botao-geq-aux" onClick={() => setGeqAberto(true)} aria-label={`EQ gráfico do AUX ${k}`}>
                <span>EQ gráfico</span>
                <MiniGeq k={k} />
              </button>
            )}
            {pode && <Botao onClick={() => setAjustes(true)}>Compressor e saída</Botao>}
            {admin.value && <Botao aria-label={`Renomear AUX ${k}`} onClick={() => setRenomeando(true)}>Renomear</Botao>}
          </div>
        </aside>

        <ul ref={faixas.refFaixas} class="faixas faixas-envios" data-quantos={faixas.tam} style={{ "--n": canais.length + 1 }} aria-label={`Envios dos canais para o AUX ${k}`}>
          {canais.map((c) => (
            <li key={`${k}-${c}`} class={`faixa faixa-envio${linkado ? " faixa-envio-par" : ""}`}>
              <div class="faixa-cabecalho faixa-cabecalho-fixo" title={nomeDoCanal(c)}>
                <span class="faixa-num">CH {c}</span>
                <span class="faixa-nome">{nomeDoCanal(c)}</span>
              </div>
              {linkado && <ControleBalance id={idBalancePar(par, c)} rotulo={`Balance do CH ${c} no par`} desabilitado={!pode || !lido} compacto />}
              <div class="faixa-fader">
                <Fader id={idEnvioAux(c, k)} rotulo={`Envio do CH ${c} para o AUX ${k}`} max={1200} mascaraPre texto={envioParaDbTexto} vertical desabilitado={!pode || !lido} />
              </div>
              <div class="faixa-envio-botoes">
                <BotaoPrePos id={idEnvioAux(c, k)} desabilitado={!pode || !lido} />
                <BotaoTirarEnvio ids={lados.map((a) => idEnvioAux(c, a))} fonte={nomeDoCanal(c)} destino={destino} subgrupo={subgrupo} desabilitado={!podeTirar || !lido} />
              </div>
            </li>
          ))}
          {(admin.value || permissoes.value.master === true) && (
            <li key={`${k}-digi`} class={`faixa faixa-envio${linkado ? " faixa-envio-par" : ""}`}>
              <div class="faixa-cabecalho faixa-cabecalho-fixo" title="DIGI (mídia)">
                <span class="faixa-num">DIGI</span>
                <span class="faixa-nome">Mídia</span>
              </div>
              {linkado && <ControleBalance id={idBalancePar(par, 25)} tambem={[idBalancePar(par, 26)]} rotulo="Balance do DIGI no par" desabilitado={!pode || !lido} compacto />}
              <div class="faixa-fader">
                <Fader id={idDigiEnvioAux(0, k)} tambem={[idDigiEnvioAux(1, k)]} rotulo={`Envio do DIGI para o AUX ${k}`} max={1200} mascaraPre texto={envioParaDbTexto} vertical desabilitado={!pode || !lido} />
              </div>
              <div class="faixa-envio-botoes">
                <BotaoPrePos id={idDigiEnvioAux(0, k)} desabilitado={!pode || !lido} />
                <BotaoTirarEnvio ids={lados.flatMap((a) => [idDigiEnvioAux(0, a), idDigiEnvioAux(1, a)])} fonte="DIGI" destino={destino} subgrupo={subgrupo} desabilitado={!podeTirar || !lido} />
              </div>
            </li>
          )}
        </ul>
      </div>
      {liberados.length === 0 && <p class="vazio">Seu perfil não tem retornos liberados.</p>}
      {ajustes && <AjustesAux k={k} aoFechar={() => setAjustes(false)} />}
      {geqAberto && <GeqAux k={k} aoFechar={() => setGeqAberto(false)} />}
      <Modal aberto={musicos} titulo="Músicos no celular" aoFechar={() => setMusicos(false)}>
        {musicos && <MonitorPessoal />}
      </Modal>
      {renomeando && <RenomearAux k={k} aoFechar={() => setRenomeando(false)} />}
    </section>
  );
}
