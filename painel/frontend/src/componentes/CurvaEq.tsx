import { useEffect, useRef, useState } from "preact/hooks";
import { caminhoCurva, dbDoY, freqDoX, xDaFreq, yDoDb, type BandaEq } from "../dominio/eq";

interface Props {
  bandas: BandaEq[];
  hp?: number;
  lp?: number;
  /** Banda escolhida: "1".."N", "H" (corta-graves) ou "L" (corta-agudos). */
  ativa: string;
  aoEscolher: (banda: string) => void;
  /** Arrastar um ponto: nova frequência (Hz) e ganho (dB). Sem isto os pontos só escolhem a banda. */
  aoArrastar?: (b: number, hz: number, db: number) => void;
  /** Se a frequência pode mudar ao arrastar (no EQ da saída ela é só de leitura). */
  arrastaFreq?: boolean;
  /** EQ em bypass: curva reta e apagada. */
  bypass?: boolean;
  rotulo: string;
}

const ALTURA = 200;
const TOPO = 12;
const BASE = ALTURA - 22;

/** Curva do equalizador com pontos que se escolhem com toque e se arrastam (frequência na horizontal, ganho na vertical). */
export function CurvaEq({ bandas, hp = 20, lp = 20000, ativa, aoEscolher, aoArrastar, arrastaFreq = true, bypass = false, rotulo }: Props) {
  const caixa = useRef<SVGSVGElement>(null);
  const [largura, setLargura] = useState(600);
  const arrasto = useRef<number | null>(null);

  useEffect(() => {
    const el = caixa.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const obs = new ResizeObserver(() => {
      const w = Math.round(el.clientWidth);
      if (w > 0) setLargura(w);
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const posicao = (e: PointerEvent) => {
    const r = caixa.current!.getBoundingClientRect();
    const escala = r.width > 0 ? largura / r.width : 1;
    return { x: (e.clientX - r.left) * escala, y: ((e.clientY - r.top) * ALTURA) / (r.height || ALTURA) };
  };

  const mover = (e: PointerEvent) => {
    const b = arrasto.current;
    if (b === null || !aoArrastar) return;
    const banda = bandas.find((x) => x.b === b);
    if (!banda) return;
    const { x, y } = posicao(e);
    const hz = arrastaFreq ? freqDoX(x, largura) : banda.f;
    const db = Math.max(-12, Math.min(12, Math.round(dbDoY(y, TOPO, BASE) * 10) / 10));
    aoArrastar(b, hz, db);
  };

  const zero = yDoDb(0, TOPO, BASE);
  const d = bypass ? `M0 ${zero} L${largura} ${zero}` : caminhoCurva(bandas, largura, TOPO, BASE, hp, lp, Math.max(80, Math.round(largura / 4)));

  return (
    <svg
      ref={caixa}
      class={`curva-eq${bypass ? " curva-eq-bypass" : ""}`}
      viewBox={`0 0 ${largura} ${ALTURA}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={rotulo}
      onPointerMove={(e) => mover(e as unknown as PointerEvent)}
      onPointerUp={() => (arrasto.current = null)}
      onPointerLeave={() => (arrasto.current = null)}
    >
      {[12, 6, 0, -6, -12].map((db) => (
        <g key={db}>
          <line x1={0} x2={largura} y1={yDoDb(db, TOPO, BASE)} y2={yDoDb(db, TOPO, BASE)} class={db === 0 ? "eq-grade-zero" : "eq-grade"} />
          {db % 12 === 0 && (
            <text x={6} y={yDoDb(db, TOPO, BASE) - 4} class="eq-rotulo">
              {db > 0 ? `+${db} dB` : `${db} dB`.replace("-", "−")}
            </text>
          )}
        </g>
      ))}
      {[50, 100, 200, 500, 1000, 2000, 5000, 10000].map((f) => (
        <g key={f}>
          <line x1={xDaFreq(f, largura)} x2={xDaFreq(f, largura)} y1={TOPO} y2={BASE} class="eq-grade" />
          <text x={xDaFreq(f, largura)} y={ALTURA - 6} text-anchor="middle" class="eq-rotulo">
            {f >= 1000 ? `${f / 1000}k` : f}
          </text>
        </g>
      ))}
      <path d={d} class="eq-curva" />
      {hp > 20 && (
        <g class={`eq-ponto eq-ponto-filtro${ativa === "H" ? " ativa" : ""}`} onClick={() => aoEscolher("H")}>
          <circle cx={xDaFreq(hp, largura)} cy={zero} r={11} />
          <text x={xDaFreq(hp, largura)} y={zero + 4} text-anchor="middle">
            HP
          </text>
        </g>
      )}
      {lp < 20000 && (
        <g class={`eq-ponto eq-ponto-filtro${ativa === "L" ? " ativa" : ""}`} onClick={() => aoEscolher("L")}>
          <circle cx={xDaFreq(lp, largura)} cy={zero} r={11} />
          <text x={xDaFreq(lp, largura)} y={zero + 4} text-anchor="middle">
            LP
          </text>
        </g>
      )}
      {bandas.map((b) => {
        const x = xDaFreq(b.f, largura);
        const y = b.desligada || bypass ? zero : Math.max(TOPO, Math.min(BASE, yDoDb(b.gDb, TOPO, BASE)));
        return (
          <g
            key={b.b}
            class={`eq-ponto${ativa === String(b.b) ? " ativa" : ""}${b.desligada ? " desligada" : ""}`}
            role="button"
            aria-label={`Banda ${b.b}`}
            onPointerDown={(e) => {
              aoEscolher(String(b.b));
              if (aoArrastar && !bypass) {
                arrasto.current = b.b;
                caixa.current?.setPointerCapture?.((e as PointerEvent).pointerId);
              }
            }}
          >
            <circle cx={x} cy={y} r={13} />
            <text x={x} y={y + 4} text-anchor="middle">
              {b.b}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
