// Retornos (AUX) e "Meu retorno": quem vê qual AUX, bancos de canais e textos do compressor do AUX.
import { MENOS, compGanhoParaDb, compRatioParaTexto, compThresholdParaDb } from "./db";
import { podeNoRetorno, type Permissoes } from "./permissoes";

export const TOTAL_AUX = 8;
export const CANAIS = 24;
export const SOLO_LIGADO = 1200;

export type Banco = "1" | "2" | "3" | "todos";
export const BANCOS: ReadonlyArray<{ id: Banco; rotulo: string }> = [
  { id: "1", rotulo: "1–8" },
  { id: "2", rotulo: "9–16" },
  { id: "3", rotulo: "17–24" },
  { id: "todos", rotulo: "Todos" },
];

/** Canais do banco escolhido. */
export function canaisDoBanco(banco: Banco): number[] {
  const [de, ate] = banco === "1" ? [1, 8] : banco === "2" ? [9, 16] : banco === "3" ? [17, 24] : [1, CANAIS];
  return Array.from({ length: ate - de + 1 }, (_, i) => de + i);
}

/** AUX que o perfil pode ajustar (admin: todos). */
export function auxPermitidos(perms: Permissoes, admin: boolean): number[] {
  const todos = Array.from({ length: TOTAL_AUX }, (_, i) => i + 1);
  return admin ? todos : todos.filter((k) => podeNoRetorno(perms, k));
}

/** O músico (e telas estreitas) começam com fader deitado; a escolha fica salva no aparelho. */
export function retornoDeitadoPadrao(papel: string | undefined, largura: number): boolean {
  return papel === "musico" || largura < 700;
}

/** Mute da mesa é invertido: 0 = mutado. */
export function textoMuteAux(valor: number | undefined): string {
  if (valor === undefined) return "Mute: —";
  return valor === 0 ? "Mutado" : "Mutar";
}

export function textoSolo(valor: number | undefined): string {
  if (valor === undefined) return "Solo: —";
  return (valor & 0x7fff) === SOLO_LIGADO ? "Solo: ligado" : "Solo: desligado";
}

/** O par do AUX k (1 = AUX1&2 ... 4 = AUX7&8) está linkado na máscara 0x0BF0 (bits 0..3, um por par)? */
export function parLinkado(mascara: number | undefined, par: number): boolean {
  return mascara !== undefined && ((mascara >> (par - 1)) & 1) === 1;
}

/** Nome do par: "AUX 1 & 2". */
export const nomeDoPar = (par: number): string => `AUX ${2 * par - 1} & ${2 * par}`;

/** Balance e PAN (0..200, 100 = centro) em texto: "C", "L 20" ou "R 30". */
export function textoBalance(v: number | undefined): string {
  if (v === undefined) return "—";
  if (v === 100) return "C";
  return v < 100 ? `L ${100 - v}` : `R ${v - 100}`;
}

const ptBr = (n: number, casas: number): string => n.toFixed(casas).replace(".", ",");
const comSinal = (db: number): string => (db === 0 ? "0,0 dB" : `${db > 0 ? "+" : MENOS}${ptBr(Math.abs(db), 1)} dB`);

export const textoMs = (v: number): string => `${ptBr(v / 10, 1)} ms`;
export const textoRatio = (v: number): string => compRatioParaTexto(v);
export const textoThreshold = (v: number): string => comSinal(compThresholdParaDb(v));
export const textoGanhoComp = (v: number): string => comSinal(compGanhoParaDb(v));
export const textoLigado = (v: number | undefined): string => (v === undefined ? "—" : v === 1 ? "ligado" : "desligado");

/**
 * Saída do AUX (firmware 1.0.3): o ID "modo" é uma palavra só. Bit 13 = subgrupo (GROUP) em vez de AUX; bit 7 = limiter do
 * compressor ligado; bits 8..12 = ceiling do limiter em −dB (0 a 31). Os demais bits são mantidos como a mesa mandou.
 */
const BIT_SUBGRUPO = 0x2000;
const BIT_LIMITER = 0x0080;
const BIT_DETECTOR_RMS = 0x0040;
export const CEILING_MAX = 31;

export const eSubgrupo = (palavra: number | undefined): boolean => palavra !== undefined && (palavra & BIT_SUBGRUPO) !== 0;
export const limiterLigado = (palavra: number | undefined): boolean => palavra !== undefined && (palavra & BIT_LIMITER) !== 0;
export const ceilingDb = (palavra: number | undefined): number => (palavra === undefined ? 0 : (palavra >> 8) & 0x1f);

export const palavraComSubgrupo = (palavra: number | undefined, ligar: boolean): number => ((palavra ?? 0) & ~BIT_SUBGRUPO) | (ligar ? BIT_SUBGRUPO : 0);
/** Detector do compressor do AUX: bit 6 da mesma palavra (0 = PEAK, 1 = RMS). */
export const detectorRms = (palavra: number | undefined): boolean => ((palavra ?? 0) & BIT_DETECTOR_RMS) !== 0;
export const palavraComDetector = (palavra: number | undefined, rms: boolean): number => ((palavra ?? 0) & ~BIT_DETECTOR_RMS) | (rms ? BIT_DETECTOR_RMS : 0);
export const palavraComLimiter = (palavra: number | undefined, ligar: boolean): number => ((palavra ?? 0) & ~BIT_LIMITER) | (ligar ? BIT_LIMITER : 0);
export const palavraComCeiling = (palavra: number | undefined, db: number): number =>
  ((palavra ?? 0) & ~(0x1f << 8)) | (Math.max(0, Math.min(CEILING_MAX, Math.round(db))) << 8);

/** Atraso do AUX em décimos de ms (0..400, medido na mesa: 40,0 ms) → "2,5 ms" e a distância que o som percorre nesse tempo ("0,86 m"). */
export const ATRASO_AUX_MAX = 400;
export function textoAtrasoAux(d: number | undefined): string {
  if (d === undefined) return "—";
  return `${(d / 10).toFixed(1).replace(".", ",")} ms`;
}
export const textoCeiling = (db: number): string => (db === 0 ? "0 dB" : `−${db} dB`);
