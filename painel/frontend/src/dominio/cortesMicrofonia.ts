// Sugestão de cortes no equalizador gráfico (GEQ) a partir dos tons de microfonia. Só cálculo: não lê nem escreve na mesa.
// Regras: poucas bandas, corte pequeno a partir do valor atual, limite por banda e no total, e nunca reforço.
import { EQ_GANHO_MAX, EQ_GANHO_MIN, EQ_GANHO_ZERO, ganhoEqEm, GEQ_BANDAS } from "./eq";

/** Frequência de cada banda do GEQ em Hz (as mesmas de GEQ_FREQS, em número). */
export const GEQ_HZ: readonly number[] = [25, 40, 63, 100, 163, 250, 400, 630, 1000, 1600, 2500, 4000, 6300, 10000, 12000];

// Ganhos na escala da mesa: décimos de dB, 500 = 0 dB.
export const CORTE_PASSO = 30; // 3 dB por vez
export const CORTE_PISO = EQ_GANHO_ZERO - 90; // uma banda não passa de −9 dB por sugestão
export const CORTE_MAX_BANDAS = 3;
export const CORTE_TOTAL_MAX = 240; // soma de tudo o que está abaixo de 0 dB no GEQ: 24 dB
export const CORTE_MINIMO = 10; // menos de 1 dB não vale a pena

export interface TomDetectado {
  freq: number;
  db: number;
}

export interface CorteBanda {
  /** Banda do GEQ, de 1 a 15. */
  banda: number;
  /** Tom que pediu o corte (Hz). */
  freq: number;
  de: number;
  para: number;
}

export type MotivoSemCorte = "fora_da_faixa" | "sem_leitura" | "valor_estranho" | "banda_no_limite" | "total_no_limite" | "muitas_bandas";

export interface SemCorte {
  freq: number;
  banda: number | null;
  motivo: MotivoSemCorte;
}

export interface SugestaoCortes {
  cortes: CorteBanda[];
  semCorte: SemCorte[];
}

/** Banda do GEQ (1 a 15) mais próxima em escala logarítmica; null se o tom está fora da faixa do GEQ. */
export function bandaMaisProxima(freq: number): number | null {
  if (!(freq >= GEQ_HZ[0]! && freq <= GEQ_HZ[GEQ_BANDAS - 1]!)) return null; // assim NaN também cai aqui
  let melhor = 0;
  GEQ_HZ.forEach((hz, i) => {
    if (Math.abs(Math.log2(freq / hz)) < Math.abs(Math.log2(freq / GEQ_HZ[melhor]!))) melhor = i;
  });
  return melhor + 1;
}

const abaixoDeZero = (v: number): number => Math.max(0, EQ_GANHO_ZERO - v);

/** `ganhos[0]` é a banda 1. O tom mais forte vem primeiro; dois tons na mesma banda dão um corte só. */
export function sugerirCortes(tons: readonly TomDetectado[], ganhos: ReadonlyArray<number | undefined>): SugestaoCortes {
  const cortes: CorteBanda[] = [];
  const semCorte: SemCorte[] = [];
  const vistas = new Set<number>();
  let total = ganhos.reduce<number>((s, v) => s + (v === undefined ? 0 : abaixoDeZero(v)), 0);

  for (const { freq } of [...tons].sort((a, b) => b.db - a.db)) {
    const banda = bandaMaisProxima(freq);
    if (banda === null) {
      semCorte.push({ freq, banda, motivo: "fora_da_faixa" });
      continue;
    }
    if (vistas.has(banda)) continue;
    vistas.add(banda);
    const recusar = (motivo: MotivoSemCorte) => semCorte.push({ freq, banda, motivo });

    const de = ganhos[banda - 1];
    if (de === undefined) recusar("sem_leitura");
    else if (de < EQ_GANHO_MIN || de > EQ_GANHO_MAX) recusar("valor_estranho"); // o app não conseguiria devolver esse valor
    else if (cortes.length >= CORTE_MAX_BANDAS) recusar("muitas_bandas");
    else {
      const peloPiso = Math.max(CORTE_PISO, de - CORTE_PASSO);
      const sobra = Math.max(0, CORTE_TOTAL_MAX - total);
      // O que ainda cabe no total: descer até 0 dB não conta, só o que passa para baixo.
      const peloTotal = Math.min(de, EQ_GANHO_ZERO) - sobra;
      const para = Math.max(peloPiso, peloTotal);
      if (de - para < CORTE_MINIMO) recusar(de - peloPiso < CORTE_MINIMO ? "banda_no_limite" : "total_no_limite");
      else {
        total += abaixoDeZero(para) - abaixoDeZero(de);
        cortes.push({ banda, freq, de, para });
      }
    }
  }
  return { cortes: cortes.sort((a, b) => a.banda - b.banda), semCorte };
}

/** Os 15 ganhos depois dos cortes (para desenhar a curva de depois). */
export function ganhosComCortes(ganhos: ReadonlyArray<number | undefined>, cortes: readonly CorteBanda[]): Array<number | undefined> {
  return ganhos.map((v, i) => cortes.find((c) => c.banda === i + 1)?.para ?? v);
}

/** Bandas com reforço (acima de 0 dB): ao ligar um GEQ desligado, elas também passam a valer. */
export const bandasReforcadas = (ganhos: ReadonlyArray<number | undefined>): number[] =>
  ganhos.flatMap((v, i) => (v !== undefined && v > EQ_GANHO_ZERO ? [i + 1] : []));

/** Ganho aproximado (dB) do GEQ inteiro na frequência `f`. A mesa informa Q 1,00 em todas as bandas do GEQ. */
export function ganhoDoGeqEm(f: number, ganhos: ReadonlyArray<number | undefined>): number {
  return ganhoEqEm(f, ganhos.map((v, i) => ({ b: i + 1, f: GEQ_HZ[i]!, gDb: ((v ?? EQ_GANHO_ZERO) - EQ_GANHO_ZERO) / 10, q: 1 })));
}
