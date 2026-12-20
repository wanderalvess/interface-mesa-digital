/** Gerador de sinal da mesa (SIGNAL): textos e contas. Os IDs ficam em ids.ts. */

export const MODOS_GERADOR = [
  { valor: 0, rotulo: "Nenhum" },
  { valor: 1, rotulo: "Ruído branco" },
  { valor: 2, rotulo: "Ruído rosa" },
  { valor: 3, rotulo: "Senoide" },
] as const;

export const ROTULOS_DESTINO_GERADOR = ["AUX 1", "AUX 2", "AUX 3", "AUX 4", "AUX 5", "AUX 6", "AUX 7", "AUX 8", "Master L", "Master R"];

/** Volume da mesa → dB (mesma escala dos faders: 1200 = 0 dB). 0 = silêncio. */
export const dbDoVolumeGerador = (v: number): number | null => (v <= 0 ? null : (v - 1200) / 10);

export function textoVolumeGerador(v: number): string {
  const db = dbDoVolumeGerador(v);
  return db === null ? "−∞ dB" : `${db.toFixed(1).replace(".", ",").replace("-", "−")} dB`;
}

export function textoFrequenciaGerador(hz: number): string {
  return hz >= 1000 ? `${(hz / 1000).toFixed(2).replace(".", ",")} kHz` : `${hz} Hz`;
}

/** A frequência é logarítmica no controle (20 Hz a 20 kHz): posição 0..1000 ↔ Hz. */
export function posicaoDaFrequencia(hz: number, min: number, max: number): number {
  const h = Math.min(Math.max(hz, min), max);
  return Math.round((Math.log(h / min) / Math.log(max / min)) * 1000);
}

export function frequenciaDaPosicao(pos: number, min: number, max: number): number {
  return Math.round(min * Math.pow(max / min, Math.min(Math.max(pos, 0), 1000) / 1000));
}

/** O gerador só faz sentido ligado com um modo e pelo menos um destino marcado. */
export function podeLigarGerador(modo: number | undefined, destinos: Array<number | undefined>): boolean {
  return (modo ?? 0) > 0 && destinos.some((d) => (d ?? 0) > 0);
}
