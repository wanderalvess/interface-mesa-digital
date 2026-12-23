import { Interruptor } from "./Ajuste";
import { CurvaCompressor } from "./CurvaCompressor";
import { atrasoParaMsTexto, compGanhoParaDb, compThresholdParaDb, gateThresholdParaDb } from "../dominio/db";
import { ratioDaMesa } from "../dominio/compressor";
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

const LARG = 120;
const ALT = 80;
const GATE_MIN = -80;

/** Prévia do gate: abaixo do limiar o sinal é abaixado; acima, passa direto (diagonal). */
function PreviaGate({ limiarDb, ligado }: { limiarDb: number; ligado: boolean }) {
  const x = (db: number) => ((db - GATE_MIN) / -GATE_MIN) * LARG;
  const y = (db: number) => ALT - ((db - GATE_MIN) / -GATE_MIN) * ALT;
  const lim = Math.max(GATE_MIN, Math.min(0, limiarDb));
  const abaixo = Math.max(GATE_MIN, lim - 20);
  const d = `M${x(GATE_MIN)} ${y(GATE_MIN)} L${x(lim)} ${y(abaixo)} L${x(lim)} ${y(lim)} L${x(0)} ${y(0)}`;
  return (
    <svg class={`previa-gate${ligado ? "" : " previa-off"}`} viewBox={`0 0 ${LARG} ${ALT}`} role="img" aria-label={`Gate ${ligado ? "ligado" : "desligado"}: abre acima de ${String(limiarDb).replace("-", "−")} dB.`}>
      <rect x={0} y={0} width={LARG} height={ALT} class="previa-moldura" />
      <line x1={0} y1={ALT} x2={LARG} y2={0} class="previa-ref" />
      <path d={d} class="previa-linha" />
    </svg>
  );
}

/** Tudo do canal em uma olhada: cada bloco mostra uma prévia ao vivo e abre o editor com um toque. */
export function ResumoCanal({ c, verEq, verDinamica, podeDinamica, podeAjustes, abrir }: Props) {
  const lido = estadoLido.value;
  const gateLigado = Boolean(valorDe(idCanal(c, "gate")).value);
  const compLigado = Boolean(valorDe(idCanal(c, "compressor")).value);
  const atraso = valorDe(idCanal(c, "atraso")).value;
  const metros = atraso === undefined ? undefined : ((atraso / 10) * 0.343).toFixed(2).replace(".", ",");
  return (
    <>
      {verDinamica && (
        <section class="cartao cartao-resumo" aria-label="Resumo do gate">
          <header class="cartao-cabecalho">
            <h2>Gate</h2>
            <Interruptor ids={[idCanal(c, "gate")]} rotulo="Ligar o gate" desabilitado={!podeDinamica || !lido} />
          </header>
          <button type="button" class="resumo-abrir" onClick={() => abrir("dinamica")} aria-label="Abrir o gate e o compressor">
            <PreviaGate limiarDb={gateThresholdParaDb(valorDe(idCanal(c, "gate_threshold")).value ?? 0)} ligado={gateLigado} />
          </button>
        </section>
      )}
      {podeAjustes && (
        <section class="cartao cartao-resumo" aria-label="Resumo do atraso">
          <header class="cartao-cabecalho">
            <h2>Atraso</h2>
          </header>
          <button type="button" class="resumo-abrir resumo-numero" onClick={() => abrir("entrada")} aria-label="Abrir a entrada para ajustar o atraso">
            <strong>{atraso === undefined ? "—" : atrasoParaMsTexto(atraso)}</strong>
            <span class="suave">{metros === undefined ? "" : `${metros} m`}</span>
          </button>
        </section>
      )}
      {verEq && (
        <section class="cartao cartao-resumo" aria-label="Resumo do EQ">
          <header class="cartao-cabecalho">
            <h2>EQ</h2>
          </header>
          <div class="resumo-abrir resumo-eq">
            <CurvaEqDoCanal c={c} />
          </div>
          <button type="button" class="botao" onClick={() => abrir("eq")}>
            Abrir o EQ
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
              limiarDb={compThresholdParaDb(valorDe(idCanal(c, "comp_threshold")).value ?? 0)}
              ratio={ratioDaMesa(valorDe(idCanal(c, "comp_ratio")).value ?? 100)}
              ganhoDb={compGanhoParaDb(valorDe(idCanal(c, "comp_ganho")).value)}
              ligado={compLigado}
            />
          </button>
        </section>
      )}
    </>
  );
}
