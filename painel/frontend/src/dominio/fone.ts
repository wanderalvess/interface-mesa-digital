// Fone (SYSTEM > PHONES) e solo: texto e conta sobre o bit 15 dos IDs de solo. Sem IDs aqui (eles vêm de ids.ts).

/** O fone ouve esta fonte antes do fader (PRE)? O bit 15 do solo da fonte. */
export const foneEmPre = (valor: number | undefined): boolean => valor !== undefined && (valor & 0x8000) !== 0;

/** O solo da fonte está ligado? Os bits 0..14 valem 1200 quando ligado. */
export const soloDaFonteLigado = (valor: number | undefined): boolean => valor !== undefined && (valor & 0x7fff) > 0;

export type ModoSolo = "um" | "varios";

/** 0 = um por vez (o solo novo apaga o anterior), 1 = vários juntos. */
export const modoDoValor = (v: number | undefined): ModoSolo | undefined => (v === undefined ? undefined : v === 0 ? "um" : "varios");
export const valorDoModo = (m: ModoSolo): number => (m === "um" ? 0 : 1);
