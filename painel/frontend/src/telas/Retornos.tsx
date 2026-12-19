import { signal } from "@preact/signals";
import { useState } from "preact/hooks";
import { renomearAux } from "../estado/controlador";
import { Botao } from "../componentes/Botao";
import { useLargura } from "../componentes/useLargura";
import { CampoTexto } from "../componentes/CampoTexto";
import { mensagemDe } from "../componentes/useCarga";
import { mostrarAviso } from "../estado/avisos";
import { BotaoPrePos } from "../componentes/BotaoPrePos";
import { Fader } from "../componentes/Fader";
import { Modal } from "../componentes/Modal";
import { envioParaDbTexto, faderParaDbTexto } from "../dominio/db";
import { Geq } from "../componentes/Geq";
import { idAux, idDigiEnvioAux, idEnvioAux, idGeqAux, idGeqAuxOn } from "../dominio/ids";
import {
  BANCOS,
  auxPermitidos,
  canaisDoBanco,
  textoGanhoComp,
  textoLigado,
  textoMs,
  textoMuteAux,
  textoRatio,
  textoSolo,
  textoThreshold,
  type Banco,
} from "../dominio/retornos";
import { auxSelecionado as auxAtivo } from "../estado/canal";
import { definir } from "../estado/comandos";
import { pedidosPendentes } from "../estado/monitor";
import { estadoLido, nomeDoAux, nomeDoCanal, nomes, valorDe } from "../estado/mesa";
import { modoDireto } from "../estado/modoDireto";
import { admin, permissoes } from "../estado/sessao";
import { MonitorPessoal } from "./MonitorPessoal";
import { PeqAux } from "./PeqAux";

const banco = signal<Banco>("1");
/** Só para os testes: volta à escolha inicial (AUX 1, banco 1–8). */
export function reiniciarTelaRetornos(): void {
  auxAtivo.value = 1;
  banco.value = "1";
}

function AjustesAux({ k, aoFechar }: { k: number; aoFechar: () => void }) {
  const on = valorDe(idAux(k, "comp_on")).value;
  const linhas: Array<[string, number, (v: number) => string]> = [
    ["Ratio", idAux(k, "comp_ratio"), textoRatio],
    ["Attack", idAux(k, "comp_attack"), textoMs],
    ["Release", idAux(k, "comp_release"), textoMs],
    ["Threshold", idAux(k, "comp_threshold"), textoThreshold],
    ["Ganho", idAux(k, "comp_ganho"), textoGanhoComp],
  ];
  return (
    <Modal aberto larga titulo={`Ajustes do AUX ${k}`} aoFechar={aoFechar} acoes={<Botao onClick={aoFechar}>Fechar</Botao>}>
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
      <dl class="leituras">
        {linhas.map(([rotulo, id, fmt]) => {
          const v = valorDe(id).value;
          return (
            <div key={rotulo} class="leitura">
              <dt>{rotulo}</dt>
              <dd>
                {v === undefined ? "—" : fmt(v)} <small class="suave">somente leitura</small>
              </dd>
            </div>
          );
        })}
      </dl>
      <Geq titulo="Equalizador gráfico (GEQ)" sub="15 bandas, ±12 dB. Vale só para este retorno." idsBanda={(b) => [idGeqAux(k, b)]} idsOn={[idGeqAuxOn(k)]} />
      <PeqAux k={k} />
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
  const [renomeando, setRenomeando] = useState(false);
  const [musicos, setMusicos] = useState(false);
  const largura = useLargura();
  const liberados = auxPermitidos(permissoes.value, admin.value);
  // Se o AUX escolhido não é permitido para este perfil, vai para o primeiro liberado.
  const k = liberados.includes(auxAtivo.value) ? auxAtivo.value : (liberados[0] ?? 1);
  const pode = liberados.includes(k);
  const lido = estadoLido.value;
  const mute = valorDe(idAux(k, "mute")).value;
  const solo = valorDe(idAux(k, "solo")).value;
  // tela larga: faders de todos os canais numa fileira (como a mesa e o AX Control); estreita: bancos de 8
  const todos = largura >= 1151;
  const canais = todos ? canaisDoBanco("todos") : canaisDoBanco(banco.value);

  return (
    <section class="tela tela-fixa tela-retornos" aria-labelledby="titulo-retornos">
      <header class="barra-fixa">
        <h1 id="titulo-retornos" class="so-leitor">
          Retornos (auxiliares)
        </h1>
        <div class="abas" role="tablist" aria-label="Escolher retorno">
          {liberados.map((n) => (
            <button key={n} type="button" role="tab" class="aba" aria-selected={n === k} onClick={() => (auxAtivo.value = n)}>
              {nomeDoAux(n)}
            </button>
          ))}
        </div>
        {!todos && (
          <div class="abas" role="tablist" aria-label="Bancos de canais para envio">
            {BANCOS.filter((b) => b.id !== "todos").map((b) => (
              <button key={b.id} type="button" role="tab" class="aba" aria-selected={banco.value === b.id} onClick={() => (banco.value = b.id)}>
                {b.rotulo}
              </button>
            ))}
          </div>
        )}
        {!modoDireto.value && (admin.value || permissoes.value.master === true) && (
          <button type="button" class={`botao botao-musicos${pedidosPendentes.value > 0 ? " botao-musicos-pedindo" : ""}`} onClick={() => setMusicos(true)}>
            Músicos no celular
            {pedidosPendentes.value > 0 && <span class="chip-numero">{pedidosPendentes.value}</span>}
          </button>
        )}
      </header>

      <div class="retornos-fixo">
        <aside class="faixa faixa-aux" aria-label={`Volume geral do AUX ${k}`}>
          <div class="faixa-cabecalho faixa-cabecalho-fixo">
            <span class="faixa-num">RETORNO</span>
            <span class="faixa-nome">{nomeDoAux(k)}</span>
          </div>
          <div class="faixa-fader">
            <Fader id={idAux(k, "master_fader")} rotulo={`Volume geral do AUX ${k}`} max={1300} texto={faderParaDbTexto} vertical desabilitado={!pode || !lido} />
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
            <span class={`etiqueta${solo !== undefined && (solo & 0x7fff) === 1200 ? " etiqueta-ativa" : ""}`}>{textoSolo(solo)}</span>
            {pode && <Botao onClick={() => setAjustes(true)}>Compressor</Botao>}
            {admin.value && <Botao onClick={() => setRenomeando(true)}>Renomear AUX {k}</Botao>}
          </div>
        </aside>

        <ul class="faixas faixas-envios" style={{ "--n": canais.length + 1 }} aria-label={`Envios dos canais para o AUX ${k}`}>
          {canais.map((c) => (
            <li key={`${k}-${c}`} class="faixa faixa-envio">
              <div class="faixa-cabecalho faixa-cabecalho-fixo" title={nomeDoCanal(c)}>
                <span class="faixa-num">CH {c}</span>
                <span class="faixa-nome">{nomeDoCanal(c)}</span>
              </div>
              <div class="faixa-fader">
                <Fader id={idEnvioAux(c, k)} rotulo={`Envio do CH ${c} para o AUX ${k}`} max={1200} escala={1300} mascaraPre texto={envioParaDbTexto} vertical desabilitado={!pode || !lido} />
              </div>
              <BotaoPrePos id={idEnvioAux(c, k)} desabilitado={!pode || !lido} />
            </li>
          ))}
          {(admin.value || permissoes.value.master === true) && (
            <li key={`${k}-digi`} class="faixa faixa-envio">
              <div class="faixa-cabecalho faixa-cabecalho-fixo" title="DIGI (mídia)">
                <span class="faixa-num">DIGI</span>
                <span class="faixa-nome">Mídia</span>
              </div>
              <div class="faixa-fader">
                <Fader id={idDigiEnvioAux(0, k)} tambem={[idDigiEnvioAux(1, k)]} rotulo={`Envio do DIGI para o AUX ${k}`} max={1200} escala={1300} mascaraPre texto={envioParaDbTexto} vertical desabilitado={!pode || !lido} />
              </div>
              <BotaoPrePos id={idDigiEnvioAux(0, k)} desabilitado={!pode || !lido} />
            </li>
          )}
        </ul>
      </div>
      {liberados.length === 0 && <p class="vazio">Seu perfil não tem retornos liberados.</p>}
      {ajustes && <AjustesAux k={k} aoFechar={() => setAjustes(false)} />}
      <Modal aberto={musicos} titulo="Músicos no celular" aoFechar={() => setMusicos(false)}>
        {musicos && <MonitorPessoal />}
      </Modal>
      {renomeando && <RenomearAux k={k} aoFechar={() => setRenomeando(false)} />}
    </section>
  );
}
