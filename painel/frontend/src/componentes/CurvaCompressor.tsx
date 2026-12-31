import { pontosDaCurva } from "../dominio/compressor";

interface Props {
  limiarDb: number;
  ratio: number;
  ganhoDb?: number;
  ligado: boolean;
}

export const L = 220;
const MIN = -80; // firmware 1.0.3: limiar até −80 dB
const MAX = 0;
export const px = (db: number): number => ((db - MIN) / (MAX - MIN)) * L;
export const py = (db: number): number => L - px(Math.max(MIN, Math.min(MAX, db)));

const GRADE = [-70, -60, -50, -40, -30, -20, -10];

/** Fundo dos gráficos do compressor e do gate: grade em dB, moldura, a diagonal "sai igual" e os eixos. */
export function GradeDinamica() {
  return (
    <>
      {GRADE.map((g) => (
        <g key={g} class="curva-comp-grade">
          <line x1={px(g)} y1={0} x2={px(g)} y2={L} />
          <line x1={0} y1={py(g)} x2={L} y2={py(g)} />
          <text x={px(g)} y={L + 11} text-anchor="middle">{g.toString().replace("-", "−")}</text>
          <text x={-3} y={py(g) + 3} text-anchor="end">{g.toString().replace("-", "−")}</text>
        </g>
      ))}
      <rect x={0} y={0} width={L} height={L} class="curva-comp-moldura" />
      <line x1={0} y1={L} x2={L} y2={0} class="curva-comp-ref" />
      <text x={L / 2} y={L + 24} text-anchor="middle" class="curva-comp-eixo">entra (dB) → sai (dB) ↑</text>
    </>
  );
}

/** Gráfico entrada × saída do compressor: a diagonal é "sem compressão", a curva mostra onde ele começa a segurar. */
export function CurvaCompressor({ limiarDb, ratio, ganhoDb = 0, ligado }: Props) {
  const d = pontosDaCurva(limiarDb, ratio, ganhoDb)
    .map((p, i) => `${i === 0 ? "M" : "L"}${px(p.x).toFixed(1)} ${py(p.y).toFixed(1)}`)
    .join(" ");
  const resumo = `Compressor ${ligado ? "ligado" : "desligado"}: começa em ${limiarDb.toString().replace("-", "−")} dB, razão ${Number.isFinite(ratio) ? `1 para ${ratio}` : "infinita"}.`;
  return (
    <svg class={`curva-comp${ligado ? "" : " curva-comp-off"}`} viewBox={`-26 -6 ${L + 34} ${L + 36}`} role="img" aria-label={resumo}>
      <GradeDinamica />
      <line x1={px(limiarDb)} y1={0} x2={px(limiarDb)} y2={L} class="curva-comp-limiar" />
      <path d={d} class="curva-comp-linha" />
    </svg>
  );
}
