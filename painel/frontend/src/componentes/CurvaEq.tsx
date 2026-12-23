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
  /** Leitura do RTA (opcional): barras fracas atrás da curva, de −100 a 0 dBFS. */
  rta?: { centros: number[]; db: Array<number | null> } | null;
}

const TOPO = 14;
const MARGEM_BASE = 24;
const FREQS = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];
const rotuloFreq = (f: number) => (f >= 1000 ? `${f / 1000}k` : String(f));

/** Cor da banda (a mesma das abas de banda): 5 cores que se repetem nas 7 bandas do EQ da saída. */
export const corDaBanda = (b: number): string => `var(--eq-banda-${((b - 1) % 5) + 1})`;

/**
 * Curva do equalizador com pontos que se escolhem com toque e se arrastam (frequência na horizontal, ganho na vertical).
 * O desenho usa o tamanho REAL do elemento (viewBox = pixels), então os círculos ficam redondos em qualquer tela e a
 * curva usa a altura que sobrar. Eixo: 20 Hz a 20 kHz em escala logarítmica e ±12 dB.
 */
export function CurvaEq({ bandas, hp = 20, lp = 20000, ativa, aoEscolher, aoArrastar, arrastaFreq = true, bypass = false, rotulo, rta = null }: Props) {
  const caixa = useRef<SVGSVGElement>(null);
  const [tam, setTam] = useState({ w: 600, h: 200 });
  const arrasto = useRef<number | null>(null);

  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const medir = () => {
      const r = el.getBoundingClientRect();
      const w = Math.round(r.width);
      const h = Math.round(r.height);
      if (w > 0 && h > 0) setTam((t) => (t.w === w && t.h === h ? t : { w, h }));
    };
    medir();
    if (typeof ResizeObserver === "undefined") return;
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const { w: largura, h: altura } = tam;
  const base = altura - MARGEM_BASE;

  const posicao = (e: PointerEvent) => {
    const r = caixa.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (r.width > 0 ? largura / r.width : 1), y: (e.clientY - r.top) * (r.height > 0 ? altura / r.height : 1) };
  };

  const mover = (e: PointerEvent) => {
    const b = arrasto.current;
    if (b === null || !aoArrastar) return;
    const banda = bandas.find((x) => x.b === b);
    if (!banda) return;
    const { x, y } = posicao(e);
    const hz = arrastaFreq ? freqDoX(x, largura) : banda.f;
    const db = Math.max(-12, Math.min(12, Math.round(dbDoY(y, TOPO, base) * 10) / 10));
    aoArrastar(b, hz, db);
  };

  const zero = yDoDb(0, TOPO, base);
  const d = bypass ? `M0 ${zero} L${largura} ${zero}` : caminhoCurva(bandas, largura, TOPO, base, hp, lp, Math.max(80, Math.round(largura / 4)));

  return (
    <svg
      ref={caixa}
      class={`curva-eq${bypass ? " curva-eq-bypass" : ""}`}
      viewBox={`0 0 ${largura} ${altura}`}
      role="img"
      aria-label={rotulo}
      onPointerMove={(e) => mover(e as unknown as PointerEvent)}
      onPointerUp={() => (arrasto.current = null)}
      onPointerLeave={() => (arrasto.current = null)}
    >
      {[12, 6, 0, -6, -12].map((db) => (
        <g key={db}>
          <line x1={0} x2={largura} y1={yDoDb(db, TOPO, base)} y2={yDoDb(db, TOPO, base)} class={db === 0 ? "eq-grade-zero" : "eq-grade"} />
          <text x={6} y={yDoDb(db, TOPO, base) - 4} class="eq-rotulo">
            {db > 0 ? `+${db}` : `${db}`.replace("-", "−")}
            {db === 12 || db === -12 ? " dB" : ""}
          </text>
        </g>
      ))}
      {FREQS.map((f) => {
        const x = xDaFreq(f, largura);
        const ponta = f === 20 ? "start" : f === 20000 ? "end" : "middle";
        return (
          <g key={f}>
            <line x1={x} x2={x} y1={TOPO} y2={base} class="eq-grade" />
            <text x={f === 20 ? x + 3 : f === 20000 ? x - 3 : x} y={altura - 7} text-anchor={ponta} class="eq-rotulo">
              {f === 10000 && largura < 340 ? "" : rotuloFreq(f)}
            </text>
          </g>
        );
      })}
      {rta &&
        rta.centros.map((fc, i) => {
          const v = rta.db[i];
          if (v === null || v === undefined) return null;
          const alt = Math.max(0, Math.min(1, (v + 100) / 100)) * (base - TOPO);
          const larg = Math.max(2, (largura / rta.centros.length) * 0.7);
          return <rect key={fc} class="eq-rta" x={xDaFreq(fc, largura) - larg / 2} y={base - alt} width={larg} height={alt} />;
        })}
      <defs>
        <linearGradient id="eq-degrade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--cor-eq-curva)" stop-opacity="0.35" />
          <stop offset="0.5" stop-color="var(--cor-eq-curva)" stop-opacity="0.04" />
          <stop offset="1" stop-color="var(--cor-eq-curva)" stop-opacity="0.35" />
        </linearGradient>
      </defs>
      {!bypass && <path d={`${d} L${largura} ${zero} L0 ${zero} Z`} class="eq-area" fill="url(#eq-degrade)" />}
      {!bypass &&
        bandas
          .filter((b) => !b.desligada)
          .map((b) => (
            <path
              key={`c${b.b}`}
              d={caminhoCurva([b], largura, TOPO, base, 20, 20000, Math.max(60, Math.round(largura / 6)))}
              class={`eq-curva-banda${ativa === String(b.b) ? " ativa" : ""}`}
              style={{ "--cor-banda": corDaBanda(b.b) }}
            />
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
        const y = b.desligada || bypass ? zero : Math.max(TOPO, Math.min(base, yDoDb(b.gDb, TOPO, base)));
        return (
          <g
            key={b.b}
            class={`eq-ponto${ativa === String(b.b) ? " ativa" : ""}${b.desligada ? " desligada" : ""}`}
            style={{ "--cor-banda": corDaBanda(b.b) }}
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
            <circle class="eq-ponto-toque" cx={x} cy={y} r={19} fill="transparent" stroke="none" />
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
