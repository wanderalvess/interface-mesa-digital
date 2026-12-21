import { useEffect } from "preact/hooks";
import { Botao } from "../componentes/Botao";
import { Medidor } from "../componentes/Medidor";
import { ID_MEDIA_MODO } from "../dominio/ids";
import { INDICE_MODO, MODOS, formatarCronometro, modoDoValor, type ModoMidia } from "../dominio/media";
import { definir } from "../estado/comandos";
import { enviar } from "../estado/controlador";
import { estadoLido, valorDe } from "../estado/mesa";
import { midia, modoLocal, passouUmSegundoGravando } from "../estado/midia";

function comando(nome: string): void {
  enviar({ tipo: "comando_media", comando: nome });
}

function Transporte({ desabilitado }: { desabilitado: boolean }) {
  const m = midia.value;
  return (
    <div class="transporte" role="group" aria-label="Controles de reprodução">
      <Botao aria-pressed={m.loop} aria-label="Repetir reprodução" disabled={desabilitado} onClick={() => comando("loop")}>
        Repetir
      </Botao>
      <Botao aria-label="Faixa anterior" disabled={desabilitado} onClick={() => comando("anterior")}>
        ⏮ Anterior
      </Botao>
      <Botao variante="primario" aria-label="Reproduzir ou pausar" disabled={desabilitado} onClick={() => comando("play_pause")}>
        {m.tocando ? "⏸ Pausar" : "▶ Tocar"}
      </Botao>
      <Botao aria-label="Próxima faixa" disabled={desabilitado} onClick={() => comando("proximo")}>
        Próxima ⏭
      </Botao>
      <Botao aria-label="Atualizar lista de arquivos" disabled={desabilitado} onClick={() => comando("refresh")}>
        Atualizar
      </Botao>
    </div>
  );
}

function PainelPlayer({ desabilitado }: { desabilitado: boolean }) {
  return (
    <div class="midia-cartoes">
      <section class="cartao">
        <header class="cartao-cabecalho">
          <h2>Player USB</h2>
          <span class="suave">{midia.value.tocando ? "Reprodução em andamento" : "Reprodução parada"}</span>
        </header>
        <Transporte desabilitado={desabilitado} />
        <p class="suave">Estes botões ainda não foram conferidos com música tocando na mesa. Se não responderem, use a tela da própria mesa.</p>
      </section>
      <section class="cartao">
        <h2>Arquivos do pendrive</h2>
        <p class="suave">Conecte um pendrive na porta USB da mesa. A lista aparece na tela da própria mesa; daqui você navega pelas pastas.</p>
        <div class="transporte" role="group" aria-label="Navegar nos arquivos">
          <Botao disabled={desabilitado} onClick={() => comando("nav_voltar")}>
            ‹ Subir
          </Botao>
          <Botao disabled={desabilitado} aria-label="Página acima" onClick={() => comando("nav_pgup")}>
            ▲ Página acima
          </Botao>
          <Botao disabled={desabilitado} aria-label="Página abaixo" onClick={() => comando("nav_pgdn")}>
            ▼ Página abaixo
          </Botao>
        </div>
      </section>
    </div>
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
    <section class="cartao">
      <header class="cartao-cabecalho">
        <h2>Gravador estéreo</h2>
        <span class={`etiqueta${gravando ? " etiqueta-ativa" : ""}`}>{gravando ? "Gravando no pendrive…" : "Pronto para gravar"}</span>
      </header>
      <div class="cronometro" role="timer" aria-label="Tempo decorrido">
        {formatarCronometro(segundos)}
      </div>
      <div class="medidores-par" aria-label="Nível da gravação">
        <span>DIGI L</span>
        <Medidor fonte="digi_l" deitado comTexto rotulo="Nível DIGI L" />
        <span>DIGI R</span>
        <Medidor fonte="digi_r" deitado comTexto rotulo="Nível DIGI R" />
      </div>
      <Botao variante={gravando ? "perigo" : "primario"} disabled={desabilitado} onClick={() => comando(gravando ? "gravar_parar" : "gravar_iniciar")}>
        {gravando ? "Parar e salvar gravação" : "Iniciar gravação estéreo"}
      </Botao>
      <p class="suave">Grava a saída Master L/R no pendrive (pasta /USB/GRAVACOES/). O cronômetro é do painel; a mesa ainda não informa o estado da gravação.</p>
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
    <section class="tela" aria-labelledby="titulo-midia">
      <header class="tela-cabecalho midia-cabecalho">
        <h1 id="titulo-midia">Mídia e gravação</h1>
        <p class="suave">Reprodutor USB, gravador da saída principal e entradas de áudio digital.</p>
      </header>

      <div class="abas midia-abas" role="tablist" aria-label="Modo de mídia">
        {MODOS.map((m) => (
          <button key={m.id} type="button" role="tab" class="aba" aria-selected={modo === m.id} disabled={desabilitado} onClick={() => escolher(m.id)}>
            {m.rotulo}
          </button>
        ))}
      </div>

      {modo === "player" && <PainelPlayer desabilitado={desabilitado} />}
      {modo === "gravador" && <PainelGravador desabilitado={desabilitado} />}
      {modo === "bluetooth" && (
        <section class="cartao">
          <h2>Receptor Bluetooth</h2>
          <p>
            Para tocar do celular ou tablet, abra o Bluetooth do aparelho e escolha o dispositivo <strong>AXIOS-24S-BT</strong>. A faixa é controlada no aparelho que está tocando; o volume na mesa é o fader do DIGI.
          </p>
          <div class="medidores-par" aria-label="Nível do Bluetooth (DIGI)">
            <span>Bluetooth L</span>
            <Medidor fonte="digi_l" deitado comTexto rotulo="Nível do Bluetooth L" />
            <span>Bluetooth R</span>
            <Medidor fonte="digi_r" deitado comTexto rotulo="Nível do Bluetooth R" />
          </div>
          <p class="suave">"Sem sinal" aqui quer dizer que nada está tocando no Bluetooth. O som do Bluetooth entra na mesa pelo canal DIGI.</p>
        </section>
      )}
      {modo === "coax" && (
        <section class="cartao">
          <h2>Entrada coaxial digital S/PDIF</h2>
          <p>Entrada RCA traseira. A reprodução é controlada direto pelo aparelho ligado no cabo coaxial.</p>
          <div class="medidores-par" aria-label="Nível da entrada coaxial">
            <span>CH 23 (L)</span>
            <Medidor fonte="23" deitado comTexto rotulo="Nível CH 23" />
            <span>CH 24 (R)</span>
            <Medidor fonte="24" deitado comTexto rotulo="Nível CH 24" />
          </div>
        </section>
      )}
    </section>
  );
}
