import { useEffect, useRef, useState } from "preact/hooks";
import { caminhoCurva, dbDoY, freqDoX, hzDoX, hzTexto, xDaFreq, yDoDb, type BandaEq } from "../dominio/eq";

interface Props {
  bandas: BandaEq[];
  hp?: number;
  lp?: number;
  /** Banda escolhida: "1".."N", "H" (corta-graves) ou "L" (corta-agudos). */
  ativa: string;
  aoEscolher: (banda: string) => void;
  /** Arrastar um ponto: nova frequência (Hz) e ganho (dB). Sem isto os pontos só escolhem a banda. */
  aoArrastar?: (b: number, hz: number, db: number) => void;
  /** Arrastar o HP ("H") ou o LP ("L") para os lados: nova frequência em Hz, ou null quando ele é levado até a ponta (desligar). */
  aoArrastarFiltro?: (filtro: Filtro, hz: number | null) => void;
  /** Se a frequência pode mudar ao arrastar (no EQ da saída ela é só de leitura). */
  arrastaFreq?: boolean;
  /** EQ em bypass: curva reta e apagada. */
  bypass?: boolean;
  rotulo: string;
  /** Leitura do RTA (opcional): barras fracas atrás da curva, de −100 a 0 dBFS. */
  rta?: { centros: number[]; db: Array<number | null> } | null;
}

type Filtro = "H" | "L";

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
export function CurvaEq({ bandas, hp = 20, lp = 20000, ativa, aoEscolher, aoArrastar, aoArrastarFiltro, arrastaFreq = true, bypass = false, rotulo, rta = null }: Props) {
  const caixa = useRef<SVGSVGElement>(null);
  const [tam, setTam] = useState({ w: 600, h: 200 });
  const arrasto = useRef<number | Filtro | null>(null);
  /** Distância do dedo à frequência do filtro ao pegar: encostar nele não muda nada, só arrastar. */
  const pegada = useRef(0);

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
    if (b === "H" || b === "L") {
      const dedo = posicao(e).x;
      const hz = hzDoX(dedo - pegada.current, largura);
      aoArrastarFiltro?.(b, (b === "H" ? dedo <= 4 || hz < 21 : dedo >= largura - 4 || hz > 19000) ? null : hz);
      return;
    }
    if (b === null || !aoArrastar) return;
    const banda = bandas.find((x) => x.b === b);
    if (!banda) return;
    const { x, y } = posicao(e);
    const hz = arrastaFreq ? freqDoX(x, largura) : banda.f;
    const db = Math.max(-12, Math.min(12, Math.round(dbDoY(y, TOPO, base) * 10) / 10));
    aoArrastar(b, hz, db);
  };

  const zero = yDoDb(0, TOPO, base);
  /** Em tela estreita as bolinhas encolhem, para não se cobrirem. */
  const raio = largura < 420 ? 10 : 13;
  const pontos = bandas.map((b) => ({ b, x: xDaFreq(b.f, largura), y: b.desligada || bypass ? zero : Math.max(TOPO, Math.min(base, yDoDb(b.gDb, TOPO, base))) }));
  // HP e LP ficam na linha de 0 dB, como no app original da mesa; desligados, esperam nas pontas.
  const filtros = (["H", "L"] as const)
    .map((id) => {
      const hz = id === "H" ? hp : lp;
      const xReal = xDaFreq(hz, largura);
      // Colado numa banda, afasta só o bastante para os dois aparecerem.
      const colado = pontos.find((p) => Math.abs(p.x - xReal) < raio * 2 && Math.abs(p.y - zero) < raio * 2);
      const x = colado ? colado.x + (xReal < colado.x || (xReal === colado.x && id === "H") ? -2 : 2) * raio : xReal;
      return { id, hz, ligado: id === "H" ? hp > 20 : lp < 20000, xReal, x: Math.max(raio + 2, Math.min(largura - raio - 2, x)) };
    })
    .filter((f) => f.ligado || aoArrastarFiltro);

  /** Pega o ponto mais perto do toque (dois podem estar quase juntos); no empate, fica o que já estava escolhido. */
  const pegar = (e: PointerEvent, tocado: number | Filtro) => {
    const p = posicao(e);
    const perto = [...filtros.map((f) => ({ id: f.id as number | Filtro, x: f.x, y: zero })), ...pontos.map((q) => ({ id: q.b.b as number | Filtro, x: q.x, y: q.y }))]
      .map((q) => ({ id: q.id, d: Math.hypot(q.x - p.x, q.y - p.y) - (String(q.id) === ativa ? 5 : 0) }))
      .sort((a, b) => a.d - b.d)[0];
    const id = perto && perto.d < 26 ? perto.id : tocado;
    aoEscolher(String(id));
    const filtro = filtros.find((f) => f.id === id);
    if (bypass || !(filtro ? aoArrastarFiltro : aoArrastar)) return;
    arrasto.current = id;
    if (filtro) pegada.current = p.x - filtro.xReal;
    caixa.current?.setPointerCapture?.(e.pointerId);
  };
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
      onPointerCancel={() => (arrasto.current = null)}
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
      {filtros.map((f) => {
        const nome = f.id === "H" ? "HP" : "LP";
        return (
          <g
            key={f.id}
            class={`eq-ponto eq-ponto-filtro${ativa === f.id ? " ativa" : ""}${f.ligado ? "" : " desligada"}`}
            role="button"
            aria-label={`${f.id === "H" ? "Corta-graves" : "Corta-agudos"} (${nome}): ${f.ligado ? hzTexto(f.hz) : "desligado"}`}
            onPointerDown={(e) => pegar(e as unknown as PointerEvent, f.id)}
          >
            <circle class="eq-ponto-toque" cx={f.x} cy={zero} r={24} fill="transparent" stroke="none" />
            <circle cx={f.x} cy={zero} r={raio} />
            <text x={f.x} y={zero + 4} text-anchor="middle">
              {nome}
            </text>
          </g>
        );
      })}
      {pontos.map(({ b, x, y }) => (
        <g
          key={b.b}
          class={`eq-ponto${ativa === String(b.b) ? " ativa" : ""}${b.desligada ? " desligada" : ""}`}
          style={{ "--cor-banda": corDaBanda(b.b) }}
          role="button"
          aria-label={`Banda ${b.b}`}
          onPointerDown={(e) => pegar(e as unknown as PointerEvent, b.b)}
        >
          <circle class="eq-ponto-toque" cx={x} cy={y} r={19} fill="transparent" stroke="none" />
          <circle cx={x} cy={y} r={raio} />
          <text x={x} y={y + 4} text-anchor="middle">
            {b.b}
          </text>
        </g>
      ))}
      {/* O filtro escolhido volta por cima, para não sumir atrás de uma banda colada nele. */}
      {filtros
        .filter((f) => f.id === ativa)
        .map((f) => (
          <g key={`t${f.id}`} class="eq-ponto eq-ponto-filtro ativa" style={{ pointerEvents: "none" }} aria-hidden="true">
            <circle cx={f.x} cy={zero} r={raio} />
            <text x={f.x} y={zero + 4} text-anchor="middle">
              {f.id === "H" ? "HP" : "LP"}
            </text>
          </g>
        ))}
    </svg>
  );
}
