import { signal } from "@preact/signals";
import { useState } from "preact/hooks";
import { Botao } from "../componentes/Botao";
import { Fader } from "../componentes/Fader";
import { Modal } from "../componentes/Modal";
import { envioParaDbTexto, faderParaDbTexto } from "../dominio/db";
import { Geq } from "../componentes/Geq";
import { idAux, idEnvioAux, idGeqAux, idGeqAuxOn } from "../dominio/ids";
import {
  BANCOS,
  auxPermitidos,
  canaisDoBanco,
  retornoDeitadoPadrao,
  textoGanhoComp,
  textoLigado,
  textoMs,
  textoMuteAux,
  textoRatio,
  textoSolo,
  textoThreshold,
  type Banco,
} from "../dominio/retornos";
import { definir } from "../estado/comandos";
import { estadoLido, nomeDoCanal, valorDe } from "../estado/mesa";
import { admin, permissoes, usuario } from "../estado/sessao";
import { MonitorPessoal } from "./MonitorPessoal";

const auxAtivo = signal(1);
const banco = signal<Banco>("1");
const CHAVE_DEITADO = "retorno_deitado"; // mesma chave do front antigo

/** Só para os testes: volta à escolha inicial (AUX 1, banco 1–8). */
export function reiniciarTelaRetornos(): void {
  auxAtivo.value = 1;
  banco.value = "1";
}

function lerDeitado(): boolean {
  try {
    const salvo = localStorage.getItem(CHAVE_DEITADO);
    if (salvo !== null) return salvo === "1";
  } catch {
    /* sem armazenamento */
  }
  return retornoDeitadoPadrao(usuario.value?.papel, window.innerWidth);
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
    <Modal aberto titulo={`Ajustes do AUX ${k}`} aoFechar={aoFechar} acoes={<Botao onClick={aoFechar}>Fechar</Botao>}>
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
    </Modal>
  );
}

export function Retornos() {
  const [deitado, setDeitado] = useState(lerDeitado);
  const [ajustes, setAjustes] = useState(false);
  const liberados = auxPermitidos(permissoes.value, admin.value);
  // Se o AUX escolhido não é permitido para este perfil, vai para o primeiro liberado.
  const k = liberados.includes(auxAtivo.value) ? auxAtivo.value : (liberados[0] ?? 1);
  const pode = liberados.includes(k);
  const lido = estadoLido.value;
  const mute = valorDe(idAux(k, "mute")).value;
  const solo = valorDe(idAux(k, "solo")).value;

  const escolherDeitado = (v: boolean) => {
    setDeitado(v);
    try {
      localStorage.setItem(CHAVE_DEITADO, v ? "1" : "0");
    } catch {
      /* sem armazenamento */
    }
  };

  return (
    <section class="tela" aria-labelledby="titulo-retornos">
      <header class="tela-cabecalho">
        <h1 id="titulo-retornos">Retornos (auxiliares)</h1>
        <p class="suave">Quanto de cada canal vai para cada caixa de retorno do palco.</p>
      </header>

      {(admin.value || permissoes.value.master === true) && <MonitorPessoal />}

      <div class="barra-controles">
        <div class="abas" role="tablist" aria-label="Escolher retorno">
          {liberados.map((n) => (
            <button key={n} type="button" role="tab" class="aba" aria-selected={n === k} onClick={() => (auxAtivo.value = n)}>
              AUX {n}
            </button>
          ))}
        </div>
        <div class="abas" role="tablist" aria-label="Bancos de canais para envio">
          {BANCOS.map((b) => (
            <button key={b.id} type="button" role="tab" class="aba" aria-selected={banco.value === b.id} onClick={() => (banco.value = b.id)}>
              {b.rotulo}
            </button>
          ))}
        </div>
        <div class="abas" role="group" aria-label="Tipo de fader">
          <button type="button" class="aba" aria-pressed={deitado} onClick={() => escolherDeitado(true)}>
            Deitados
          </button>
          <button type="button" class="aba" aria-pressed={!deitado} onClick={() => escolherDeitado(false)}>
            Em pé
          </button>
        </div>
      </div>

      <div class="retornos-layout">
        <ul class={`envios${deitado ? " envios-deitados" : ""}`} aria-label={`Envios dos canais para o AUX ${k}`}>
          {canaisDoBanco(banco.value).map((c) => (
            <li key={`${k}-${c}`} class="envio">
              <span class="envio-nome" title={nomeDoCanal(c)}>
                <small class="suave">CH {c}</small> {nomeDoCanal(c)}
              </span>
              <Fader
                id={idEnvioAux(c, k)}
                rotulo={`Envio do CH ${c} para o AUX ${k}`}
                max={1200}
                mascaraPre
                texto={envioParaDbTexto}
                vertical={!deitado}
                desabilitado={!pode || !lido}
              />
            </li>
          ))}
        </ul>

        <aside class="cartao retorno-master" aria-label={`Volume geral do AUX ${k}`}>
          <h2>AUX {k}</h2>
          <span class="suave">Volume geral</span>
          <Fader id={idAux(k, "master_fader")} rotulo={`Volume geral do AUX ${k}`} max={1300} texto={faderParaDbTexto} vertical={!deitado} desabilitado={!pode || !lido} />
          <button
            type="button"
            class="botao botao-alternar botao-alternar-perigo"
            aria-pressed={mute === 0}
            disabled={mute === undefined || !lido || !pode}
            onClick={() => mute !== undefined && definir(idAux(k, "mute"), mute === 0 ? 1 : 0)}
          >
            {textoMuteAux(mute)}
          </button>
          <span class={`etiqueta${solo === 1200 ? " etiqueta-ativa" : ""}`}>{textoSolo(solo)}</span>
          {pode && <Botao onClick={() => setAjustes(true)}>Compressor do retorno</Botao>}
        </aside>
      </div>
      {liberados.length === 0 && <p class="vazio">Seu perfil não tem retornos liberados.</p>}
      {ajustes && <AjustesAux k={k} aoFechar={() => setAjustes(false)} />}
    </section>
  );
}
