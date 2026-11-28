// Curva do fader na tela (posição do slider ↔ valor da mesa).
// O valor da mesa é linear em dB: dB = (valor − 1200) / 10, 0 = −∞, 1..499 = abaixo de −70 dB, 1300 = +10 dB.
// Um slider linear no valor bruto gastava 38% do curso na zona "abaixo de −70" e deixava o 0 dB em 92%.
// Aqui o curso segue a curva de mesa de som: 0 dB em ~81% do curso, +10 dB no topo, −70 dB perto da base.

/** Resolução do slider (posições inteiras de 0 a POSICAO_MAX). */
export const POSICAO_MAX = 1000;

/** (dB, fração do curso) de um fader que vai até +10 dB. Pontos medidos no fader do AX Control (modo demonstração). */
const CURVA: ReadonlyArray<readonly [number, number]> = [
  [-70, 0.02],
  [-50, 0.07],
  [-36, 0.175],
  [-15, 0.45],
  [-5, 0.7],
  [0, 0.81],
  [10, 1],
];

const dbDoValor = (v: number): number => (v - 1200) / 10;
const valorDoDb = (db: number): number => Math.round(db * 10 + 1200);

function interpolar(x: number, xs: number[], ys: number[]): number {
  const n = xs.length - 1;
  if (x <= (xs[0] as number)) return ys[0] as number;
  for (let i = 1; i <= n; i++) {
    const x0 = xs[i - 1] as number, x1 = xs[i] as number, y0 = ys[i - 1] as number, y1 = ys[i] as number;
    if (x <= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
  }
  return ys[n] as number;
}

const DBS = CURVA.map(([db]) => db);
const FRACOES = CURVA.map(([, f]) => f);
/** Fração do curso em que a curva padrão chega a dB (extrapola abaixo de −70 só até a base). */
const fracaoDoDb = (db: number): number => interpolar(db, DBS, FRACOES);
const dbDaFracao = (f: number): number => interpolar(f, FRACOES, DBS);

/** `max` é o maior valor do fader: 1300 (+10 dB) nos faders, 1200 (0 dB) nos envios. A curva é a mesma, só termina antes. */
const fracaoDoTopo = (max: number): number => fracaoDoDb(dbDoValor(max));

/** Valor da mesa → posição do slider (0..POSICAO_MAX). */
export function valorParaPosicao(valor: number, max: number): number {
  if (valor <= 0) return 0;
  const topo = fracaoDoTopo(max);
  // 1..499 (abaixo de −70 dB, não medido) fica na base, logo acima do −∞
  const db = valor < 500 ? -70 : dbDoValor(Math.min(valor, max));
  const fracao = Math.min(fracaoDoDb(db) / topo, 1);
  return Math.round(fracao * POSICAO_MAX);
}

/** Posição do slider → valor da mesa. Posição 0 é −∞; da base até −70 dB vale −70 dB. */
export function posicaoParaValor(posicao: number, max: number): number {
  if (posicao <= 0) return 0;
  const topo = fracaoDoTopo(max);
  const fracao = Math.min(posicao / POSICAO_MAX, 1) * topo;
  const valor = valorDoDb(dbDaFracao(fracao));
  return Math.max(500, Math.min(max, valor));
}
