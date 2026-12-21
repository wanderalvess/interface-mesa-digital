import { useRef, useState } from "preact/hooks";
import { EQ_GANHO_ZERO, GEQ_BANDAS, GEQ_FREQS, geqFracao, geqTextoDb, geqValorArrastado, geqValorTecla } from "../dominio/eq";
import { mostrarAviso } from "../estado/avisos";
import { definir } from "../estado/comandos";
import { estadoLido, valorDe } from "../estado/mesa";
import { Botao } from "./Botao";
import { confirmar } from "./Confirmacao";
import { useTamanho } from "./useTamanho";

interface Props {
  titulo: string;
  sub: string;
  /** IDs que cada banda (1..15) escreve: Master escreve L e R juntos; AUX só um. */
  idsBanda: (b: number) => number[];
  idsOn: number[];
  desabilitado?: boolean;
  /** Ocupa toda a altura que tiver (editor em tela cheia), sem o cartão em volta. */
  telaCheia?: boolean;
}

/** De onde cada banda lê e para onde escreve (valores na escala do GEQ: 500 = 0,0 dB, passo de 0,1 dB). */
export interface FonteBanda {
  ler: () => number | undefined;
  gravar: (valor: number) => void;
}

/** Largura mínima de cada coluna para as bandas ficarem em pé; abaixo disso viram linhas (celular em pé). */
const LARGURA_MIN_COLUNA = 38;
/** Marcas de ±6 e ±12 dB na trilha (em % do curso). */
const MARCAS = [0, 25, 75, 100];
/** Escala ao lado das bandas em pé. */
const ESCALA: ReadonlyArray<{ db: string; pos: number }> = [
  { db: "+12", pos: 100 },
  { db: "+6", pos: 75 },
  { db: "0", pos: 50 },
  { db: "−6", pos: 25 },
  { db: "−12", pos: 0 },
];
/** Dois toques nesse intervalo voltam a banda a 0 dB. */
const TOQUE_DUPLO_MS = 320;

/**
 * Fader de uma banda do GEQ. Não é o slider do navegador: o valor anda o quanto o dedo andou, a partir de onde estava
 * (um toque nunca faz a banda pular), a área de toque é a coluna (ou a linha) inteira, toque duplo volta a 0 dB e
 * as setas do teclado ajustam de 0,5 em 0,5 dB.
 */
function FaderGeq({ b, fonte, desabilitado, vertical }: { b: number; fonte: FonteBanda; desabilitado: boolean; vertical: boolean }) {
  const bruto = fonte.ler();
  const [arrastando, setArrastando] = useState<number | null>(null);
  const trilha = useRef<HTMLDivElement>(null);
  const inicio = useRef<{ p: number; v: number } | null>(null);
  const ultimoToque = useRef(0);
  const v = arrastando ?? bruto ?? EQ_GANHO_ZERO;
  const lido = bruto !== undefined;
  const travado = desabilitado || !lido;
  const freq = GEQ_FREQS[b - 1]!;
  const texto = lido || arrastando !== null ? geqTextoDb(v) : "—";
  const fr = geqFracao(v);

  const escrever = (n: number) => {
    setArrastando(n);
    fonte.gravar(n);
  };
  const posicao = (e: PointerEvent) => (vertical ? -e.clientY : e.clientX);

  const aoApertar = (e: PointerEvent) => {
    if (travado) return;
    e.preventDefault();
    try {
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); // segue o dedo mesmo se ele sair da coluna
    } catch {
      /* ponteiro que o navegador não conhece (teste): segue sem captura */
    }
    (e.currentTarget as HTMLElement).focus();
    const agora = Date.now();
    if (agora - ultimoToque.current < TOQUE_DUPLO_MS) {
      ultimoToque.current = 0;
      inicio.current = null;
      escrever(EQ_GANHO_ZERO);
      return;
    }
    ultimoToque.current = agora;
    inicio.current = { p: posicao(e), v };
  };
  const aoMover = (e: PointerEvent) => {
    const i = inicio.current;
    const t = trilha.current;
    if (!i || !t) return;
    const r = t.getBoundingClientRect();
    const n = geqValorArrastado(i.v, posicao(e) - i.p, vertical ? r.height : r.width);
    if (n !== (arrastando ?? bruto)) escrever(n);
  };
  const aoSoltar = () => {
    inicio.current = null;
    setArrastando(null);
  };
  const aoTeclar = (e: KeyboardEvent) => {
    if (travado) return;
    // Lê o valor atual (não o da última pintura): teclas repetidas rápido somam certo.
    const n = geqValorTecla(fonte.ler() ?? v, e.key);
    if (n === null) return;
    e.preventDefault();
    fonte.gravar(n);
  };

  // Preenchimento a partir da linha de 0 dB: para cima (reforço) ou para baixo (corte).
  const metade = 0.5;
  const ini = Math.min(fr, metade) * 100;
  const tam = Math.abs(fr - metade) * 100;
  const estiloFaixa = vertical ? { bottom: `${ini}%`, height: `${tam}%` } : { left: `${ini}%`, width: `${tam}%` };
  const estiloAlca = vertical ? { bottom: `${fr * 100}%` } : { left: `${fr * 100}%` };

  return (
    <div class={`geq-banda ${vertical ? "geq-banda-v" : "geq-banda-h"}${fr > metade ? " geq-reforco" : fr < metade ? " geq-corte" : ""}`}>
      <output class="geq-valor" aria-hidden="true">
        {texto}
      </output>
      <div
        ref={trilha}
        class="geq-trilha"
        role="slider"
        tabIndex={travado ? -1 : 0}
        aria-label={`GEQ ${freq} Hz`}
        aria-orientation={vertical ? "vertical" : "horizontal"}
        aria-valuemin={-12}
        aria-valuemax={12}
        aria-valuenow={(v - EQ_GANHO_ZERO) / 10}
        aria-valuetext={lido ? `${geqTextoDb(v)} dB` : "sem leitura"}
        aria-disabled={travado}
        onPointerDown={aoApertar}
        onPointerMove={aoMover}
        onPointerUp={aoSoltar}
        onPointerCancel={aoSoltar}
        onLostPointerCapture={aoSoltar}
        onKeyDown={aoTeclar}
      >
        {MARCAS.map((m) => (
          <span key={m} class="geq-marca" style={vertical ? { bottom: `${m}%` } : { left: `${m}%` }} aria-hidden="true" />
        ))}
        <span class="geq-linha-zero" aria-hidden="true" />
        <span class="geq-faixa" style={estiloFaixa} aria-hidden="true" />
        <span class="geq-alca" style={estiloAlca} aria-hidden="true" />
      </div>
      <span class="geq-freq" aria-hidden="true">
        {freq}
      </span>
    </div>
  );
}

/** As 15 bandas: em pé quando cabem (coluna de pelo menos 38 px), deitadas (uma linha por banda) quando não. */
export function BandasGeq({ fonte, titulo, travado }: { fonte: (b: number) => FonteBanda; titulo: string; travado: boolean }) {
  const [ref, { w }] = useTamanho<HTMLDivElement>({ w: 1000, h: 300 });
  const vertical = w / GEQ_BANDAS >= LARGURA_MIN_COLUNA;
  return (
    <div ref={ref} class={`geq-grade ${vertical ? "geq-grade-v" : "geq-grade-h"}`} role="group" aria-label={titulo}>
      {vertical && (
        <div class="geq-banda geq-banda-v geq-escala" aria-hidden="true">
          <span class="geq-valor">dB</span>
          <div class="geq-escala-trilha">
            {ESCALA.map((e) => (
              <span key={e.db} style={{ bottom: `${e.pos}%` }}>
                {e.db}
              </span>
            ))}
          </div>
          <span class="geq-freq">Hz</span>
        </div>
      )}
      {Array.from({ length: GEQ_BANDAS }, (_, i) => i + 1).map((b) => (
        <FaderGeq key={b} b={b} fonte={fonte(b)} desabilitado={travado} vertical={vertical} />
      ))}
    </div>
  );
}

/** Equalizador gráfico de 15 bandas (±12 dB). Serve para a saída principal e para cada AUX. */
export function Geq({ titulo, sub, idsBanda, idsOn, desabilitado = false, telaCheia = false }: Props) {
  const on = valorDe(idsOn[0]!).value;
  const travado = desabilitado || !estadoLido.value;

  const zerar = async () => {
    const ok = await confirmar({
      titulo: "Zerar o GEQ?",
      texto: "As 15 bandas voltam para 0,0 dB. O som muda na hora.",
      confirmar: "Zerar GEQ",
    });
    if (!ok) return;
    for (let b = 1; b <= GEQ_BANDAS; b++) idsBanda(b).forEach((id) => definir(id, EQ_GANHO_ZERO));
    mostrarAviso("GEQ zerado (0 dB em todas as bandas).", "sucesso", 2000);
  };

  const acoes = (
    <div class="linha">
      <Botao disabled={travado} onClick={() => void zerar()}>
        Zerar
      </Botao>
      <button
        type="button"
        class="botao botao-alternar"
        aria-pressed={on === 1}
        disabled={travado || on === undefined}
        onClick={() => on !== undefined && idsOn.forEach((id) => definir(id, on === 1 ? 0 : 1))}
      >
        {on === undefined ? "GEQ: —" : on === 1 ? "GEQ: ligado" : "GEQ: desligado"}
      </button>
    </div>
  );

  return (
    <section class={telaCheia ? "geq-tela" : "cartao geq-cartao"}>
      <header class="cartao-cabecalho">
        <div>
          {!telaCheia && <h2>{titulo}</h2>}
          <span class="suave">{sub} Arraste para ajustar; toque duas vezes numa banda para voltar a 0 dB.</span>
        </div>
        {acoes}
      </header>
      <BandasGeq
        fonte={(b) => {
          const ids = idsBanda(b);
          return { ler: () => valorDe(ids[0]!).value, gravar: (n) => ids.forEach((id) => definir(id, n)) };
        }}
        titulo={titulo}
        travado={travado}
      />
    </section>
  );
}
