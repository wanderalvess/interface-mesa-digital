import { useEffect, useRef, useState } from "preact/hooks";
import { gateThresholdParaDb } from "../dominio/db";
import { FECHADO_DB, andarGate, depoisDoGate, pontosDoGate, portaAberta } from "../dominio/gate";
import { nivelDbDaEntrada } from "../dominio/medidores";
import { definir } from "../estado/comandos";
import { assinarMedidores } from "../estado/medidores";
import { rotuloDoCanal, valorDe } from "../estado/mesa";
import { medindoReducao, reducao } from "../estado/reducaoGanho";
import { useTamanho } from "./useTamanho";

interface Props {
  /** 1..24 = canal, 25 = DIGI. */
  entrada: number;
  ids: { liga: number; limiar: number; ataque: number; espera: number; decaimento: number; sidechain?: number };
  travado: boolean;
}

type Estado = "desligado" | "sem_leitura" | "aberto" | "fechando" | "fechado";
const TEXTO: Record<Estado, string> = {
  desligado: "Desligado: todo o som passa",
  sem_leitura: "Esperando o nível do som",
  aberto: "Aberto: o som passa",
  fechando: "Fechando",
  fechado: "Fechado: som cortado",
};

/** Buraco maior que isto entre leituras (tela parada, conexão caiu) conta como este tempo. */
const BURACO_MS = 1500;
/** Margens do gráfico em pixels: medidor de entrada e números à esquerda, medidor de saída à direita. */
const M = { esq: 62, dir: 38, topo: 18, base: 28 };
/** Largura das barras de entrada e de saída. */
const BARRA = 10;
const GRADE = [-80, -70, -60, -50, -40, -30, -20, -10, 0];
const nomeDaEntrada = (n: number): string => (n === 25 ? "DIGI" : `CH ${n}`);
const semSinal = (v: number): string => String(v).replace("-", "−");
const db = (v: number): string => `${semSinal(v)} dB`;
const entre = (v: number, min: number, max: number): number => Math.max(min, Math.min(max, v));

/**
 * Gate ao vivo, no desenho do app original da mesa: curva entrada × saída com a bolinha "T" do limiar para arrastar, o nível
 * que entra de um lado e o que sai do outro. A mais que o original: a bolinha do som de agora andando na curva e o aviso de
 * aberto ou fechado. O desenho ao vivo é escrito direto no DOM: chega ~10 vezes por segundo e não redesenha a tela.
 */
export function PainelGate({ entrada, ids, travado }: Props) {
  const ligado = valorDe(ids.liga).value === 1;
  const daMesa = valorDe(ids.limiar).value;
  const [arrastando, setArrastando] = useState<number | null>(null);
  /** Ponteiro que está arrastando. Em ref: um "mover" atrasado, depois de soltar, não pode prender o gráfico no valor antigo. */
  const ponteiro = useRef<number | null>(null);
  const limiar = entre(arrastando ?? gateThresholdParaDb(daMesa ?? 80), FECHADO_DB, 0);
  const escuta = ids.sidechain === undefined ? 0 : (valorDe(ids.sidechain).value ?? 0);
  const fonte = escuta >= 1 && escuta <= 25 ? escuta : entrada;
  const tempos = { ataque: valorDe(ids.ataque).value ?? 0, espera: valorDe(ids.espera).value ?? 0, decaimento: valorDe(ids.decaimento).value ?? 0 };
  const lidoDaMesa = medindoReducao.value && reducao.value?.canal === entrada;

  const [estado, setEstado] = useState<Estado>("sem_leitura");
  const [caixa, { w, h }] = useTamanho<SVGSVGElement>({ w: 440, h: 300 });
  // Quadrado e no meio, como no original: a diagonal é sempre 45 graus, em qualquer largura de tela.
  const lado = Math.max(1, Math.min(w - M.esq - M.dir, h - M.topo - M.base));
  const esq = (w - M.esq - lado - M.dir) / 2 + M.esq;
  const x = (v: number) => esq + (1 - v / FECHADO_DB) * lado;
  const y = (v: number) => M.topo + (v / FECHADO_DB) * lado;
  const chao = M.topo + lado;

  const bola = useRef<SVGGElement>(null);
  const entra = useRef<SVGRectElement>(null);
  const sai = useRef<SVGRectElement>(null);
  const numero = useRef<HTMLOutputElement>(null);

  // O laço ao vivo lê sempre os ajustes de agora, sem reassinar os medidores a cada mudança.
  const agora = useRef({ ligado, limiar, tempos, x, y });
  agora.current = { ligado, limiar, tempos, x, y };

  useEffect(() => {
    let porta = portaAberta();
    let antes: number | undefined;
    let anterior: Estado | null = null;
    const encher = (b: SVGRectElement | null, v: number) => {
      if (b) b.style.transform = `scaleY(${(1 - v / FECHADO_DB).toFixed(3)})`;
    };
    const cancelar = assinarMedidores((msg) => {
      const a = agora.current;
      const t = performance.now();
      const dt = antes === undefined ? 100 : Math.min(t - antes, BURACO_MS);
      antes = t;
      // Com sidechain o gate decide pelo som do outro canal.
      const nivel = nivelDbDaEntrada(msg, fonte);
      porta = a.ligado ? andarGate(porta, nivel, a.limiar, a.tempos, dt) : portaAberta();
      const medido = reducao.peek();
      const ganho = a.ligado && medido?.canal === entrada ? -Math.min(-FECHADO_DB, medido.gate) : porta.ganhoDb;
      const novo: Estado = !a.ligado ? "desligado" : ganho > -3 ? "aberto" : ganho > -70 ? "fechando" : "fechado";
      const passou = depoisDoGate(nivelDbDaEntrada(msg, entrada), ganho);
      if (bola.current) {
        // No mesmo estado ela desliza sobre a curva; ao abrir ou fechar salta, para não passar voando fora dela.
        bola.current.style.transition = novo === anterior ? "" : "none";
        anterior = novo;
        bola.current.style.transform = `translate(${a.x(nivel).toFixed(1)}px, ${a.y(depoisDoGate(nivel, ganho)).toFixed(1)}px)`;
        bola.current.style.opacity = !a.ligado || nivel <= FECHADO_DB ? "0" : "1";
        bola.current.dataset.estado = novo;
      }
      encher(entra.current, nivel);
      encher(sai.current, passou);
      if (numero.current) numero.current.textContent = nivel <= FECHADO_DB ? "Sem som" : db(Math.round(nivel));
      setEstado(novo);
    });
    return () => void cancelar();
  }, [entrada, fonte]);

  const podeArrastar = !travado && daMesa !== undefined;
  /** Distância do dedo ao centro do T ao pegar: encostar nele não muda o limiar, só arrastar. */
  const pegada = useRef(0);
  const pontoX = (e: PointerEvent): number => {
    const r = caixa.current!.getBoundingClientRect();
    return ((e.clientX - r.left) / r.width) * w;
  };
  const mover = (e: PointerEvent) => {
    const v = Math.round(entre((1 - (pontoX(e) - pegada.current - esq) / lado) * FECHADO_DB, FECHADO_DB, 0));
    if (Number.isNaN(v) || v === limiar) return;
    setArrastando(v);
    definir(ids.limiar, -v);
  };
  const soltar = () => {
    ponteiro.current = null;
    setArrastando(null);
  };
  const arraste = podeArrastar
    ? {
        onPointerDown: (e: PointerEvent) => {
          (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
          ponteiro.current = e.pointerId;
          pegada.current = pontoX(e) - x(limiar);
        },
        onPointerMove: (e: PointerEvent) => ponteiro.current === e.pointerId && mover(e),
        onPointerUp: soltar,
        onPointerCancel: soltar,
        onLostPointerCapture: soltar,
      }
    : {};

  const situacao: Estado = !ligado ? "desligado" : estado === "desligado" ? "sem_leitura" : estado;
  const xl = x(limiar);
  /** O valor fica à esquerda do T, onde não há curva; perto da borda passa para a direita. */
  const cabeAntes = xl - esq > 74;
  // A linha sobe do chão no limiar; o trecho cortado fica vazio, como no original.
  const curva = pontosDoGate(limiar).slice(1).map((p, i) => `${i === 0 ? "M" : "L"}${x(p.x).toFixed(1)} ${y(p.y).toFixed(1)}`).join(" ");

  return (
    <div class={`painel-gate${ligado ? "" : " painel-gate-off"}`}>
      <div class="gate-topo">
        <span class="gate-estado" data-estado={situacao}>{TEXTO[situacao]}</span>
        <span class="gate-nivel">
          {fonte === entrada ? "Som" : `Escutando ${rotuloDoCanal(fonte)}`} <output ref={numero}>—</output>
        </span>
      </div>
      <svg ref={caixa} class="gate-curva" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`Gate ${ligado ? "ligado" : "desligado"}: corta o som abaixo de ${db(limiar)}.`}>
        <rect class="gate-fundo" x={esq} y={M.topo} width={lado} height={lado} />
        {GRADE.map((g) => (
          <g key={g} class="gate-grade">
            <line x1={x(g)} x2={x(g)} y1={M.topo} y2={chao} />
            <line x1={esq} x2={x(0)} y1={y(g)} y2={y(g)} />
            <text x={esq - 7} y={y(g) + 4} text-anchor="end">{semSinal(g)}</text>
            {g % 20 === 0 && <text x={x(g)} y={h - 5} text-anchor="middle">{semSinal(g)}</text>}
          </g>
        ))}
        {[
          { barra: entra, centro: esq - 46, nome: fonte === entrada ? "Entra" : nomeDaEntrada(fonte) },
          { barra: sai, centro: x(0) + 22, nome: "Sai" },
        ].map((m) => (
          <g key={m.centro}>
            <rect class="gate-trilha" x={m.centro - BARRA / 2} y={M.topo} width={BARRA} height={lado} rx={3} />
            <rect ref={m.barra} class="gate-barra" x={m.centro - BARRA / 2} y={M.topo} width={BARRA} height={lado} />
            <text x={m.centro} y={h - 5} text-anchor="middle">{m.nome}</text>
          </g>
        ))}
        <line class="gate-marca" x1={esq - 46 - BARRA} x2={esq - 46 + BARRA} y1={y(limiar)} y2={y(limiar)} />
        <path class="gate-area" d={`${curva} L${x(0)} ${chao} Z`} />
        <path class="gate-linha" d={curva} />
        <g ref={bola} class="gate-bola" style={{ opacity: 0 }}>
          <circle class="gate-bola-brilho" r={12} />
          <circle r={6} />
        </g>
        <g class={`gate-pegar${podeArrastar ? "" : " gate-travado"}`} {...arraste}>
          <circle cx={xl} cy={y(limiar)} r={28} fill="transparent" />
          <circle class="gate-alca" cx={xl} cy={y(limiar)} r={12} />
          <text class="gate-alca-letra" x={xl} y={y(limiar) + 4.5} text-anchor="middle">T</text>
          <text class="gate-alca-texto" x={cabeAntes ? xl - 18 : xl + 18} y={y(limiar) + 5} text-anchor={cabeAntes ? "end" : "start"}>{db(limiar)}</text>
        </g>
      </svg>
      <p class="suave gate-dica">
        {podeArrastar && "Arraste o T: o som abaixo dele é cortado. "}
        {ligado && (lidoDaMesa ? "Aberto ou fechado: lido da mesa." : `Aberto ou fechado: calculado pelo nível${entrada === 25 || !podeArrastar ? "." : "; toque em Medir para ler da mesa."}`)}
      </p>
    </div>
  );
}
