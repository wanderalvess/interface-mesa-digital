import { Fader } from "../componentes/Fader";
import { envioParaDbTexto, faderParaDbTexto } from "../dominio/db";
import { idDigiFader, idDigiMute, idFxEnvioAux, idFxFader, idFxMute } from "../dominio/ids";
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

function RetornoFx({ n }: { n: number }) {
  const lido = estadoLido.value;
  return (
    <section class="cartao">
      <h2>Retorno FX{n}</h2>
      <p class="suave">Fader, mute e quanto vai para cada AUX.</p>
      <Fader id={idFxFader(n)} rotulo={`Fader do FX${n}`} max={1300} texto={faderParaDbTexto} desabilitado={!lido} />
      <BotaoMute ids={[idFxMute(n)]} rotulo={`Mute do FX${n}`} />
      <h3>Envio do FX{n} para os AUX</h3>
      {Array.from({ length: TOTAL_AUX }, (_, i) => i + 1).map((a) => (
        <div key={a} class="linha-fader">
          <span>AUX {a}</span>
          <Fader id={idFxEnvioAux(n, a)} rotulo={`Envio do FX${n} para o AUX ${a}`} max={1200} mascaraPre texto={envioParaDbTexto} desabilitado={!lido} />
        </div>
      ))}
    </section>
  );
}

export function DigiFx() {
  const lido = estadoLido.value;
  return (
    <section class="tela" aria-labelledby="titulo-digifx">
      <header class="tela-cabecalho">
        <span class="suave">Entrada digital e efeitos</span>
        <h1 id="titulo-digifx">DIGI e FX</h1>
      </header>
      <div class="grade-cartoes">
        <section class="cartao">
          <h2>DIGI (entrada digital)</h2>
          <p class="suave">Estéreo: o lado L e o R se movem juntos, como na mesa.</p>
          <Fader id={idDigiFader(0)} tambem={[idDigiFader(1)]} rotulo="Fader do DIGI" max={1300} texto={faderParaDbTexto} desabilitado={!lido} />
          <BotaoMute ids={[idDigiMute(0), idDigiMute(1)]} rotulo="Mute do DIGI" />
        </section>
        <RetornoFx n={1} />
        <RetornoFx n={2} />
      </div>
    </section>
  );
}
