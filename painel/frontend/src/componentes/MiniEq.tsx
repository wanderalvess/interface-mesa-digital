import { caminhoCurva, xDaFreq, yDoDb } from "../dominio/eq";
import { idCanal } from "../dominio/ids";
import { bandasDoCanal, hpDoCanal } from "../estado/eqCanal";
import { valorDe } from "../estado/mesa";
import { corDaBanda } from "./CurvaEq";
import { useTamanho } from "./useTamanho";

/**
 * Curva do EQ do canal em miniatura, como a caixinha preta que a mesa mostra em cada canal. Só mostra (não arrasta):
 * para mexer, abra o canal. Os pontos coloridos são as bandas que estão mexidas (ganho diferente de 0 dB).
 */
export function MiniEq({ c }: { c: number }) {
  const [ref, { w, h }] = useTamanho<SVGSVGElement>({ w: 96, h: 32 });
  const bandas = bandasDoCanal(c);
  const hp = hpDoCanal(c);
  const topo = 4;
  const base = h - 4;
  const zero = yDoDb(0, topo, base);
  const d = caminhoCurva(bandas, w, topo, base, hp, 20000, Math.max(24, Math.round(w / 2)));
  return (
    <svg ref={ref} class="mini-eq" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Curva do EQ do canal ${c}`}>
      <line x1={0} x2={w} y1={zero} y2={zero} class="mini-eq-zero" />
      <path d={d} class="mini-eq-curva" />
      {bandas
        .filter((b) => !b.desligada && b.gDb !== 0)
        .map((b) => (
          <circle key={b.b} cx={xDaFreq(b.f, w)} cy={Math.max(topo, Math.min(base, yDoDb(b.gDb, topo, base)))} r={2.4} style={{ fill: corDaBanda(b.b) }} />
        ))}
    </svg>
  );
}

/** Luzes G (gate) e C (compressor) do canal: acesas quando ligados, como na mesa. */
export function LedsDinamica({ c }: { c: number }) {
  const gate = valorDe(idCanal(c, "gate")).value;
  const comp = valorDe(idCanal(c, "compressor")).value;
  return (
    <span class="leds">
      <span class={`led led-gate${gate === 1 ? " ligado" : ""}`} role="img" aria-label={`Gate do canal ${c}: ${gate === undefined ? "sem leitura" : gate === 1 ? "ligado" : "desligado"}`} title="Gate (porta de ruído)">
        G
      </span>
      <span class={`led led-comp${comp === 1 ? " ligado" : ""}`} role="img" aria-label={`Compressor do canal ${c}: ${comp === undefined ? "sem leitura" : comp === 1 ? "ligado" : "desligado"}`} title="Compressor">
        C
      </span>
    </span>
  );
}
