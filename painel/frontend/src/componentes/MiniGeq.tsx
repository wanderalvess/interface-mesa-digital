import { GEQ_BANDAS } from "../dominio/eq";
import { idAux, idGeqAux } from "../dominio/ids";
import { valorDe } from "../estado/mesa";
import { useTamanho } from "./useTamanho";

/**
 * GEQ do retorno em miniatura (15 barras a partir da linha de 0 dB), como a caixinha de cada auxiliar na mesa.
 * Só mostra; para mexer, abra os Retornos. Barras acima da linha = reforço, abaixo = corte (±12 dB).
 */
export function MiniGeq({ k }: { k: number }) {
  const [ref, { w, h }] = useTamanho<SVGSVGElement>({ w: 96, h: 32 });
  const meio = h / 2;
  const passo = w / GEQ_BANDAS;
  const barras = Array.from({ length: GEQ_BANDAS }, (_, i) => {
    const v = valorDe(idGeqAux(k, i + 1)).value;
    const db = v === undefined ? 0 : (v - 500) / 10;
    const altura = Math.max(-1, Math.min(1, db / 12)) * (meio - 3);
    return { i, altura };
  });
  return (
    <svg ref={ref} class="mini-eq mini-geq" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`GEQ do AUX ${k}`}>
      <line x1={0} x2={w} y1={meio} y2={meio} class="mini-eq-zero" />
      {barras.map((b) => (
        <rect key={b.i} x={b.i * passo + passo * 0.2} width={Math.max(1, passo * 0.6)} y={b.altura >= 0 ? meio - b.altura : meio} height={Math.max(0.8, Math.abs(b.altura))} class="mini-geq-barra" />
      ))}
    </svg>
  );
}

/** Luz C do retorno: acesa com o compressor do auxiliar ligado. */
export function LedCompAux({ k }: { k: number }) {
  const on = valorDe(idAux(k, "comp_on")).value;
  return (
    <span class="leds">
      <span class={`led led-comp${on === 1 ? " ligado" : ""}`} role="img" aria-label={`Compressor do AUX ${k}: ${on === undefined ? "sem leitura" : on === 1 ? "ligado" : "desligado"}`} title="Compressor do retorno">
        C
      </span>
    </span>
  );
}
