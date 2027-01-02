import { RotuloComNome } from "../componentes/RotuloComNome";
import type { JSX } from "preact";
import { useEffect } from "preact/hooks";
import { Botao } from "../componentes/Botao";
import { Fader } from "../componentes/Fader";
import { Medidor } from "../componentes/Medidor";
import { faderParaDbTexto } from "../dominio/db";
import { ID_MEDIA_MODO, idDigiFader, idDigiMute } from "../dominio/ids";
import { INDICE_MODO, MODOS, formatarCronometro, modoDoValor, type ModoMidia } from "../dominio/media";
import { definir, definirVarios, valorDeMute } from "../estado/comandos";
import { enviar } from "../estado/controlador";
import { estadoLido, nomeDado, valorDe } from "../estado/mesa";
import { midia, modoLocal, passouUmSegundoGravando } from "../estado/midia";
import { irPara, podeAbrir } from "../estado/roteador";

function comando(nome: string): void {
  enviar({ tipo: "comando_media", comando: nome });
}

/** Ícones das fontes (24x24, traço da cor do texto). */
function Icone({ children }: { children: JSX.Element | JSX.Element[] }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}
const ICONE_DO_MODO: Record<ModoMidia, () => JSX.Element> = {
  player: () => (
    <Icone>
      <rect x="7" y="9" width="10" height="12" rx="2" />
      <path d="M9 9V4h6v5M11 6.5h.01M13 6.5h.01" />
    </Icone>
  ),
  gravador: () => (
    <Icone>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3" fill="currentColor" />
    </Icone>
  ),
  bluetooth: () => (
    <Icone>
      <path d="M7 7l10 10-5 4V3l5 4L7 17" />
    </Icone>
  ),
  coax: () => (
    <Icone>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="2.5" />
    </Icone>
  ),
};

/** O que cada fonte é, em uma linha, para quem não conhece o nome técnico. */
const RESUMO_DO_MODO: Record<ModoMidia, string> = {
  player: "Tocar músicas",
  gravador: "O culto no pendrive",
  bluetooth: "Som do celular",
  coax: "Cabo digital RCA",
};

/**
 * Som da mídia na mesa: volume, mute e nível do canal DIGI, por onde passa tudo o que toca no pendrive e no Bluetooth.
 * Fica na mesma tela de quem dá o play: não é preciso ir a outra tela para ver que está baixo ou mutado.
 */
function SomDaMidia() {
  const lido = estadoLido.value;
  const idsMute = [idDigiMute(0), idDigiMute(1)];
  const mute = valorDe(idsMute[0]!).value;
  const mutado = mute === 0; // mute da mesa é invertido: 0 = mutado
  return (
    <section class="cartao midia-som" aria-labelledby="t-midia-som">
      <header class="cartao-cabecalho">
        <h2 id="t-midia-som">Som da mídia</h2>
        <span class="suave">canal DIGI da mesa</span>
      </header>
      <div class="midia-som-volume">
        <span class="midia-rotulo">Volume</span>
        <Fader id={idDigiFader(0)} tambem={[idDigiFader(1)]} rotulo="Volume da mídia (DIGI)" max={1300} texto={faderParaDbTexto} desabilitado={!lido} />
      </div>
      <div class="medidores-par" aria-label="Nível da mídia">
        <span>L</span>
        <Medidor fonte="digi_l" deitado comTexto rotulo="Nível da mídia, lado esquerdo" />
        <span>R</span>
        <Medidor fonte="digi_r" deitado comTexto rotulo="Nível da mídia, lado direito" />
      </div>
      <div class="midia-som-acoes">
        <button
          type="button"
          class="botao botao-alternar botao-alternar-perigo"
          aria-pressed={mutado}
          aria-label="Mute da mídia (DIGI)"
          disabled={mute === undefined || !lido}
          onClick={() => definirVarios(idsMute, valorDeMute(!mutado))}
        >
          {mute === undefined ? "Mute: —" : mutado ? "Mídia mutada" : "Mutar a mídia"}
        </button>
        {podeAbrir("digifx") && <Botao onClick={() => irPara("digifx")}>EQ e compressor</Botao>}
      </div>
      <p class="suave midia-dica">
        {mutado ? "A mídia está mutada: o medidor mexe, mas nada sai nas caixas." : "Se o medidor mexe e não sai som, confira o volume aqui e o Master no Mixer."}
      </p>
    </section>
  );
}

function PainelPlayer({ desabilitado }: { desabilitado: boolean }) {
  const m = midia.value;
  return (
    <section class="cartao midia-fonte" aria-labelledby="t-midia-player">
      <header class="cartao-cabecalho">
        <h2 id="t-midia-player">Música do pendrive</h2>
        <span class={`etiqueta${m.tocando ? " etiqueta-ativa" : ""}`}>{m.tocando ? "Tocando" : "Parado"}</span>
      </header>
      <div class="midia-transporte" role="group" aria-label="Controles de reprodução">
        <Botao class="midia-lado" aria-label="Faixa anterior" disabled={desabilitado} onClick={() => comando("anterior")}>
          ⏮
        </Botao>
        <Botao class="midia-tocar" variante="primario" aria-label="Reproduzir ou pausar" disabled={desabilitado} onClick={() => comando("play_pause")}>
          {m.tocando ? "⏸ Pausar" : "▶ Tocar"}
        </Botao>
        <Botao class="midia-lado" aria-label="Próxima faixa" disabled={desabilitado} onClick={() => comando("proximo")}>
          ⏭
        </Botao>
      </div>
      <div class="midia-secundarios" role="group" aria-label="Lista de músicas na tela da mesa">
        <Botao aria-pressed={m.loop} aria-label="Repetir reprodução" disabled={desabilitado} onClick={() => comando("loop")}>
          Repetir
        </Botao>
        <Botao disabled={desabilitado} onClick={() => comando("nav_voltar")}>
          ‹ Subir pasta
        </Botao>
        <Botao class="midia-seta" disabled={desabilitado} aria-label="Página acima" onClick={() => comando("nav_pgup")}>
          ▲
        </Botao>
        <Botao class="midia-seta" disabled={desabilitado} aria-label="Página abaixo" onClick={() => comando("nav_pgdn")}>
          ▼
        </Botao>
        <Botao aria-label="Atualizar lista de arquivos" disabled={desabilitado} onClick={() => comando("refresh")}>
          Reler pendrive
        </Botao>
      </div>
      <p class="suave midia-dica">
        A lista de músicas aparece na tela da mesa; as setas andam por ela. Estes botões ainda não foram conferidos com música tocando: se não responderem, use a tela da mesa.
      </p>
    </section>
  );
}

function PainelGravador({ desabilitado }: { desabilitado: boolean }) {
  const { gravando, segundos } = midia.value;
  useEffect(() => {
    if (!gravando) return;
    const t = setInterval(passouUmSegundoGravando, 1000);
    return () => clearInterval(t);
  }, [gravando]);
  return (
    <section class={`cartao midia-fonte midia-gravador${gravando ? " midia-gravando" : ""}`} aria-labelledby="t-midia-gravador">
      <header class="cartao-cabecalho">
        <h2 id="t-midia-gravador">Gravar o culto</h2>
        <span class={`etiqueta${gravando ? " etiqueta-ativa" : ""}`}>{gravando ? "Gravando no pendrive…" : "Pronto para gravar"}</span>
      </header>
      <div class="midia-gravador-centro">
        <div class="cronometro" role="timer" aria-label="Tempo decorrido">
          {formatarCronometro(segundos)}
        </div>
        <Botao class="midia-gravar" variante={gravando ? "perigo" : "primario"} disabled={desabilitado} onClick={() => comando(gravando ? "gravar_parar" : "gravar_iniciar")}>
          {gravando ? "Parar e salvar gravação" : "Iniciar gravação estéreo"}
        </Botao>
      </div>
      <ol class="midia-passos">
        <li>Coloque um pendrive com espaço livre na porta USB da mesa.</li>
        <li>Inicie antes do culto e pare ao final: a gravação só é salva ao parar.</li>
        <li>O arquivo fica no pendrive, com o som da saída principal (o mesmo das caixas).</li>
      </ol>
      <p class="suave midia-dica">O cronômetro é deste aparelho; a mesa ainda não informa o tempo gravado. Confira na tela da mesa que a gravação começou.</p>
    </section>
  );
}

function PainelBluetooth() {
  return (
    <section class="cartao midia-fonte" aria-labelledby="t-midia-bt">
      <header class="cartao-cabecalho">
        <h2 id="t-midia-bt">Som do celular por Bluetooth</h2>
      </header>
      <ol class="midia-passos">
        <li>
          No celular ou tablet, abra o Bluetooth e escolha <strong>AXIOS-24S-BT</strong>.
        </li>
        <li>Dê o play no próprio celular: a faixa é escolhida lá.</li>
        <li>Acerte o volume em "Som da mídia". O medidor mostra se o som está chegando.</li>
      </ol>
      <p class="suave midia-dica">"Sem sinal" no medidor quer dizer que nada está tocando no Bluetooth, ou que o volume do celular está no zero.</p>
    </section>
  );
}

function PainelCoax() {
  return (
    <section class="cartao midia-fonte" aria-labelledby="t-midia-coax">
      <header class="cartao-cabecalho">
        <h2 id="t-midia-coax">Entrada coaxial digital S/PDIF</h2>
      </header>
      <p>Entrada RCA traseira. A reprodução é controlada direto pelo aparelho ligado no cabo coaxial.</p>
      <div class="medidores-par" aria-label="Nível da entrada coaxial">
        <RotuloComNome rotulo="CH 23 (L)" nome={nomeDado("23")} />
        <Medidor fonte="23" deitado comTexto rotulo="Nível CH 23" />
        <RotuloComNome rotulo="CH 24 (R)" nome={nomeDado("24")} />
        <Medidor fonte="24" deitado comTexto rotulo="Nível CH 24" />
      </div>
    </section>
  );
}

export function Midia() {
  const lido = estadoLido.value;
  const daMesa = modoDoValor(valorDe(ID_MEDIA_MODO).value);
  const modo: ModoMidia = daMesa ?? modoLocal.value;
  const desabilitado = !lido;

  const escolher = (m: ModoMidia) => {
    modoLocal.value = m;
    definir(ID_MEDIA_MODO, INDICE_MODO[m]);
  };

  return (
    <section class="tela tela-midia" aria-labelledby="titulo-midia">
      <header class="tela-cabecalho midia-cabecalho">
        <h1 id="titulo-midia">Mídia e gravação</h1>
        <p class="suave">Escolha de onde vem o som. O volume da mídia fica aqui mesmo.</p>
      </header>

      <div class="midia-fontes" role="tablist" aria-label="Modo de mídia">
        {MODOS.map((m) => (
          <button key={m.id} type="button" role="tab" class="midia-fonte-botao" aria-label={m.rotulo} aria-selected={modo === m.id} disabled={desabilitado} onClick={() => escolher(m.id)}>
            {ICONE_DO_MODO[m.id]()}
            <span class="midia-fonte-nome">{m.rotulo}</span>
            <span class="midia-fonte-resumo">{RESUMO_DO_MODO[m.id]}</span>
          </button>
        ))}
      </div>

      <div class={`midia-corpo${modo === "gravador" ? " midia-corpo-unico" : ""}`}>
        {modo === "player" && <PainelPlayer desabilitado={desabilitado} />}
        {modo === "gravador" && <PainelGravador desabilitado={desabilitado} />}
        {modo === "bluetooth" && <PainelBluetooth />}
        {modo === "coax" && <PainelCoax />}
        {modo !== "gravador" && <SomDaMidia />}
      </div>
    </section>
  );
}
