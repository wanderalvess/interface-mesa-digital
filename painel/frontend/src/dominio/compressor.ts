// Curva de transferência do compressor: quanto sai (dB) para cada nível que entra (dB).
// Só desenho; o compressor de verdade é o da mesa.

export const FAIXA_DB = { min: -80, max: 0 } as const; // firmware 1.0.3: limiar até −80 dB

/** Razão da mesa (100 = 1:1; ∞ a partir de 4000 no firmware 1.0.3, 6000 na 1.0.2; o resto é 1:valor/100) para número. */
export function ratioDaMesa(valor: number): number {
  if (valor >= 4000) return Infinity;
  return Math.max(1, valor / 100);
}

/** Nível de saída (dB) para um nível de entrada (dB), com joelho duro. */
export function saidaDoCompressor(entradaDb: number, limiarDb: number, ratio: number, ganhoDb = 0): number {
  const acima = entradaDb - limiarDb;
  const base = acima <= 0 ? entradaDb : limiarDb + (Number.isFinite(ratio) ? acima / ratio : 0);
  return base + ganhoDb;
}

/** Quantos dB de redução o compressor aplica em uma entrada. */
export function reducaoDb(entradaDb: number, limiarDb: number, ratio: number): number {
  return entradaDb - saidaDoCompressor(entradaDb, limiarDb, ratio);
}

/** Pontos da curva (entrada de −60 a 0 dB, de 1 em 1 dB) para desenhar. */
export function pontosDaCurva(limiarDb: number, ratio: number, ganhoDb = 0): { x: number; y: number }[] {
  const pts: { x: number; y: number }[] = [];
  for (let x = FAIXA_DB.min; x <= FAIXA_DB.max; x++) pts.push({ x, y: saidaDoCompressor(x, limiarDb, ratio, ganhoDb) });
  return pts;
}
