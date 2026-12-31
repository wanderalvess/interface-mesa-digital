// Gate (porta de ruído): abaixo do limiar ele fecha (silêncio), a partir do limiar o som passa igual.
// A conta serve ao desenho ao vivo e ao som da demonstração; na mesa real quem age é o gate dela.
import { FAIXA_DB } from "./compressor";

/** Silêncio total no desenho e na conta (dB). */
export const FECHADO_DB: number = FAIXA_DB.min;

/** Entrada × saída em dB: fechado até o limiar, depois a própria entrada. */
export function pontosDoGate(limiarDb: number): { x: number; y: number }[] {
  return [
    { x: FAIXA_DB.min, y: FAIXA_DB.min },
    { x: limiarDb, y: FAIXA_DB.min },
    { x: limiarDb, y: limiarDb },
    { x: FAIXA_DB.max, y: FAIXA_DB.max },
  ];
}

/** Tempos do gate em ms. */
export interface TemposDoGate {
  ataque: number;
  espera: number;
  decaimento: number;
}

/** Onde a porta está: ganho de 0 dB (aberta) a −80 dB (fechada) e quanto falta da espera. */
export interface PortaDoGate {
  ganhoDb: number;
  esperaMs: number;
}

export const portaAberta = (): PortaDoGate => ({ ganhoDb: 0, esperaMs: 0 });

/**
 * Anda `dtMs` no tempo com o som em `nivelDb`: acima do limiar abre no ataque; abaixo, segura a espera e fecha no decaimento.
 */
export function andarGate(p: PortaDoGate, nivelDb: number, limiarDb: number, t: TemposDoGate, dtMs: number): PortaDoGate {
  const curso = -FECHADO_DB;
  if (nivelDb >= limiarDb) return { ganhoDb: Math.min(0, p.ganhoDb + (curso * dtMs) / Math.max(1, t.ataque)), esperaMs: t.espera };
  const fechando = Math.max(0, dtMs - p.esperaMs);
  return {
    ganhoDb: Math.max(FECHADO_DB, p.ganhoDb - (curso * fechando) / Math.max(1, t.decaimento)),
    esperaMs: Math.max(0, p.esperaMs - dtMs),
  };
}

/** Nível depois do gate, sem passar do silêncio. */
export const depoisDoGate = (nivelDb: number, ganhoDb: number): number => Math.max(FECHADO_DB, nivelDb + ganhoDb);

/** Curso do controle de tempo na tela. */
export const CURSO_TEMPO = 1000;

/**
 * Tempo longo (até 5 s) num controle curto: a primeira metade cobre só um quarto da faixa, onde ficam os valores usados.
 * Arredonda para cima para que cada passo do teclado mude o valor.
 */
export const escalaDeTempo = (min: number, max: number) => ({
  min: 0,
  max: CURSO_TEMPO,
  step: 10,
  daMesa: (ms: number): number => Math.round(CURSO_TEMPO * Math.sqrt(Math.max(0, Math.min(1, (ms - min) / (max - min))))),
  paraMesa: (p: number): number => Math.max(min, Math.ceil(min + (max - min) * (p / CURSO_TEMPO) ** 2 - 1e-9)),
});
