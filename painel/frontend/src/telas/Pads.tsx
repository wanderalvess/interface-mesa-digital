import { NOMES_NOTAS } from "../pads/motor";
import { alternarPad, fade, mudarFade, mudarVolume, notaAtiva, pararPads, volume } from "../estado/pads";

const TEMPOS = [2, 4, 8] as const;

/** Pads: fundos sonoros contínuos por tom, tocados neste aparelho e enviados à mesa pelo cabo, Bluetooth ou USB. */
export function Pads() {
  const ativa = notaAtiva.value;
  const pct = Math.round(volume.value * 100);
  return (
    <section class="tela" aria-labelledby="titulo-pads">
      <header class="tela-cabecalho">
        <h1 id="titulo-pads">Pads</h1>
        <p class="suave">Fundo sonoro contínuo no tom da música. Toque num tom para começar; toque de novo para terminar.</p>
      </header>

      <section class="cartao">
        <header class="cartao-cabecalho">
          <h2>Tom</h2>
          <span class={`etiqueta${ativa !== null ? " etiqueta-ativa" : ""}`} role="status">
            {ativa !== null ? `Tocando: ${NOMES_NOTAS[ativa]}` : "Parado"}
          </span>
        </header>
        <div class="pads-grade" role="group" aria-label="Tons dos pads">
          {NOMES_NOTAS.map((nome, i) => (
            <button key={nome} type="button" class="pad" aria-pressed={ativa === i} onClick={() => alternarPad(i)}>
              {nome}
            </button>
          ))}
        </div>
        <button type="button" class="botao pads-parar" disabled={ativa === null} onClick={pararPads}>
          Parar pad
        </button>
      </section>

      <section class="cartao">
        <h2>Volume e transição</h2>
        <div class="ajuste">
          <span class="ajuste-topo">
            <span aria-hidden="true">Volume do pad</span>
            <output class="ajuste-valor" aria-hidden="true">{pct}%</output>
          </span>
          <input
            type="range"
            class="fader"
            min={0}
            max={100}
            step={1}
            value={pct}
            aria-label="Volume do pad"
            aria-valuetext={`${pct}%`}
            onInput={(e) => mudarVolume(Number((e.target as HTMLInputElement).value) / 100)}
            style={{ "--pos": `${pct}%` }}
          />
        </div>
        <div class="abas abas-segmento" role="group" aria-label="Tempo de entrada e saída">
          {TEMPOS.map((s) => (
            <button key={s} type="button" class="aba" aria-pressed={fade.value === s} onClick={() => mudarFade(s)}>
              {s} s
            </button>
          ))}
        </div>
        <p class="suave">Tempo para o pad entrar e sair. Ao trocar de tom, os dois se cruzam nesse tempo, sem corte.</p>
      </section>

      <section class="cartao">
        <h2>Como levar o som à mesa</h2>
        <p>O pad toca neste aparelho e sai pela saída de áudio dele. Escolha como ligar à mesa:</p>
        <ul class="pads-dicas">
          <li><strong>Cabo P2 num canal livre:</strong> o mais seguro. O canal tem fader, EQ e envio para qualquer retorno (AUX).</li>
          <li><strong>Bluetooth:</strong> entra pelo canal DIGI e vai para os Masters. Para o retorno, o envio do DIGI se ajusta no app original da mesa.</li>
          <li><strong>USB:</strong> em teste (veja o roteiro da placa de som USB).</li>
        </ul>
        <p class="suave">Comece com o volume baixo e suba o fader do canal na mesa aos poucos.</p>
      </section>
    </section>
  );
}
