import { Interruptor } from "./Ajuste";
import { CurvaCompressor, GradeDinamica, L, px, py } from "./CurvaCompressor";
import { atrasoParaMsTexto, compGanhoParaDb, compThresholdParaDb, gateThresholdParaDb } from "../dominio/db";
import { FAIXA_DB, ratioDaMesa } from "../dominio/compressor";
import { pontosDoGate } from "../dominio/gate";
import { idCanal } from "../dominio/ids";
import { estadoLido, valorDe } from "../estado/mesa";
import { CurvaEqDoCanal } from "../telas/EqCanal";

export type DestinoResumo = "eq" | "dinamica" | "entrada";

interface Props {
  c: number;
  verEq: boolean;
  verDinamica: boolean;
  /** Sem isto o gate e o compressor aparecem só para ver. */
  podeDinamica: boolean;
  podeAjustes: boolean;
  abrir: (destino: DestinoResumo) => void;
}

const db = (v: number) => `${String(v).replace("-", "−").replace(".", ",")} dB`;

/** Prévia do gate, na mesma grade do compressor: abaixo do limiar o som é cortado; acima, passa igual. */
function PreviaGate({ limiarDb, ligado }: { limiarDb: number; ligado: boolean }) {
  const lim = Math.max(FAIXA_DB.min, Math.min(FAIXA_DB.max, limiarDb));
  const linha = pontosDoGate(lim).slice(1).map((p, i) => `${i === 0 ? "M" : "L"}${px(p.x).toFixed(1)} ${py(p.y).toFixed(1)}`).join(" ");
  return (
    <svg class={`curva-comp previa-gate${ligado ? "" : " previa-off"}`} viewBox={`-26 -6 ${L + 34} ${L + 36}`} role="img" aria-label={`Gate ${ligado ? "ligado" : "desligado"}: abre acima de ${db(limiarDb)}.`}>
      <GradeDinamica />
      <path d={`${linha} L${L} ${L} Z`} class="previa-area" />
      <path d={linha} class="previa-linha" />
    </svg>
  );
}

/** Tudo do canal em uma olhada: cada bloco mostra uma prévia ao vivo e abre o editor com um toque. */
export function ResumoCanal({ c, verEq, verDinamica, podeDinamica, podeAjustes, abrir }: Props) {
  const lido = estadoLido.value;
  const gateLigado = Boolean(valorDe(idCanal(c, "gate")).value);
  const compLigado = Boolean(valorDe(idCanal(c, "compressor")).value);
  const gateLimiar = gateThresholdParaDb(valorDe(idCanal(c, "gate_threshold")).value ?? 0);
  const compLimiar = compThresholdParaDb(valorDe(idCanal(c, "comp_threshold")).value ?? 0);
  const compRatio = ratioDaMesa(valorDe(idCanal(c, "comp_ratio")).value ?? 100);
  const atraso = valorDe(idCanal(c, "atraso")).value;
  const metros = atraso === undefined ? undefined : ((atraso / 10) * 0.343).toFixed(2).replace(".", ",");
  return (
    <>
      {verEq && (
        <section class="cartao cartao-resumo cartao-resumo-eq" aria-label="Resumo do EQ">
          <header class="cartao-cabecalho">
            <h2>EQ</h2>
            <button type="button" class="botao" onClick={() => abrir("eq")}>
              Abrir o EQ
            </button>
          </header>
          <CurvaEqDoCanal c={c} />
        </section>
      )}
      {verDinamica && (
        <section class="cartao cartao-resumo" aria-label="Resumo do gate">
          <header class="cartao-cabecalho">
            <h2>Gate</h2>
            <Interruptor ids={[idCanal(c, "gate")]} rotulo="Ligar o gate" desabilitado={!podeDinamica || !lido} />
          </header>
          <button type="button" class="resumo-abrir" onClick={() => abrir("dinamica")} aria-label="Abrir o gate e o compressor">
            <PreviaGate limiarDb={gateLimiar} ligado={gateLigado} />
            <span class="suave">Limiar {db(gateLimiar)}</span>
          </button>
        </section>
      )}
      {verDinamica && (
        <section class="cartao cartao-resumo" aria-label="Resumo do compressor">
          <header class="cartao-cabecalho">
            <h2>Compressor</h2>
            <Interruptor ids={[idCanal(c, "compressor")]} rotulo="Ligar o compressor" desabilitado={!podeDinamica || !lido} />
          </header>
          <button type="button" class="resumo-abrir" onClick={() => abrir("dinamica")} aria-label="Abrir o compressor">
            <CurvaCompressor
              limiarDb={compLimiar}
              ratio={compRatio}
              ganhoDb={compGanhoParaDb(valorDe(idCanal(c, "comp_ganho")).value)}
              ligado={compLigado}
            />
            <span class="suave">
              Limiar {db(compLimiar)} · {Number.isFinite(compRatio) ? `${String(compRatio).replace(".", ",")}:1` : "limite"}
            </span>
          </button>
        </section>
      )}
      {podeAjustes && (
        <section class="cartao cartao-resumo cartao-resumo-atraso" aria-label="Resumo do atraso">
          <header class="cartao-cabecalho">
            <h2>Atraso</h2>
          </header>
          <button type="button" class="resumo-abrir resumo-numero" onClick={() => abrir("entrada")} aria-label="Abrir a entrada para ajustar o atraso">
            <strong>{atraso === undefined ? "—" : atrasoParaMsTexto(atraso)}</strong>
            <span class="suave">{metros === undefined ? "" : `${metros} m`}</span>
          </button>
        </section>
      )}
    </>
  );
}
