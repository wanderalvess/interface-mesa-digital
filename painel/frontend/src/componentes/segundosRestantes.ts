/** Segundos que faltam até a próxima tentativa (nunca negativo). */
export function segundosRestantes(quando: number | null, agora: number): number | null {
  if (quando === null) return null;
  return Math.max(0, Math.ceil((quando - agora) / 1000));
}
