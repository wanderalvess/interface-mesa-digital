// Contas da demonstração com som (sem tocar em áudio aqui: quem toca é estado/demoSom.ts).
// A música é sintetizada em código, toda nossa: não há arquivo de áudio nem material de terceiros.

import { DB_MAX, DB_MIN, limitar01 } from "./medidores";

/** Canais que tocam na demonstração (1 a 16); os outros ficam em silêncio. */
export const CANAIS_COM_SOM = 16;

/** Andamento da música de treino. */
export const BPM = 96;
/** 16 passos (semicolcheias) por compasso, 4 compassos por volta. */
export const PASSOS_POR_COMPASSO = 16;
export const COMPASSOS = 4;
export const PASSOS_TOTAL = PASSOS_POR_COMPASSO * COMPASSOS;
export const SEGUNDOS_POR_PASSO = 60 / BPM / 4;

/** Volume inicial do alto-falante (0..1): baixo de propósito, ninguém toma susto ao ligar. */
export const VOLUME_INICIAL = 0.25;

/** Ganho de áudio (1 = 0 dB) de um fader da mesa. 0 e "abaixo de −70 dB" (1..499) não fazem som. */
export function ganhoDoFader(valor: number | undefined): number {
  if (valor === undefined || !Number.isFinite(valor) || valor < 500) return 0;
  const db = (Math.min(valor, 1300) - 1200) / 10;
  return Math.pow(10, db / 20);
}

/** Na mesa, mute 0 = mutado e 1 = som. Sem leitura ainda, toca. */
export const ganhoDoMute = (mute: number | undefined): number => (mute === 0 ? 0 : 1);

/** Ganho final de um canal: fader × mute, com o mestre. */
export const ganhoDoCanal = (fader: number | undefined, mute: number | undefined, mestre: number): number =>
  ganhoDoFader(fader) * ganhoDoMute(mute) * mestre;

/** Referência do medidor: um sinal de −20 dBFS aparece em −6 dB na escala da mesa; digital cheio chega ao topo (+14 dB). */
const OFFSET_DB = 14;
const SILENCIO_RMS = 1e-5;

/** Nível RMS (0..1) → posição 0..1 do medidor. 0 = "sem sinal". */
export function posicaoDoMedidor(rms: number): number {
  if (!Number.isFinite(rms) || rms < SILENCIO_RMS) return 0;
  const db = 20 * Math.log10(rms) + OFFSET_DB;
  return limitar01((db - DB_MIN) / (DB_MAX - DB_MIN));
}

/** Nível RMS (0..1) em dB na mesma escala do medidor, sem o corte de −30 dB dele. */
export const nivelDbDe = (rms: number): number => (rms > 0 ? 20 * Math.log10(rms) + OFFSET_DB : -Infinity);

/** RMS de um bloco de amostras. */
export function rmsDe(amostras: ArrayLike<number>): number {
  const n = amostras.length;
  if (n === 0) return 0;
  let soma = 0;
  for (let i = 0; i < n; i++) {
    const v = amostras[i] as number;
    soma += v * v;
  }
  return Math.sqrt(soma / n);
}

export type Voz =
  | "bumbo" | "caixa" | "tom" | "tom_chao" | "prato_e" | "prato_d" | "chimbal"
  | "baixo_di" | "baixo_amp" | "violao" | "guitarra_e" | "guitarra_d"
  | "teclado_e" | "teclado_d" | "voz_lider" | "voz_apoio";

/** Que voz toca em cada canal (índice 0 = canal 1). Segue a ordem usual de uma banda de igreja. */
export const VOZ_DO_CANAL: readonly Voz[] = [
  "bumbo", "caixa", "tom", "tom_chao", "prato_e", "prato_d", "chimbal", "baixo_di",
  "baixo_amp", "violao", "guitarra_e", "guitarra_d", "teclado_e", "teclado_d", "voz_lider", "voz_apoio",
];

/** Notas (MIDI) de cada compasso: Dó, Sol, Lá menor, Fá. Raiz do baixo e acorde. */
export const PROGRESSAO: ReadonlyArray<{ raiz: number; acorde: readonly number[] }> = [
  { raiz: 36, acorde: [60, 64, 67] },
  { raiz: 43, acorde: [59, 62, 67] },
  { raiz: 45, acorde: [57, 60, 64] },
  { raiz: 41, acorde: [57, 60, 65] },
];

export const frequenciaDaNota = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

/** Passos (0..15 dentro do compasso) em que cada voz soa. Fonte única do ritmo e dos testes. */
export function passosDaVoz(voz: Voz, compasso: number): readonly number[] {
  switch (voz) {
    case "bumbo": return compasso % 2 === 1 ? [0, 6, 10] : [0, 10];
    case "caixa": return [4, 12];
    case "tom": return compasso === 3 ? [13] : [];
    case "tom_chao": return compasso === 3 ? [14, 15] : [];
    case "prato_e": return compasso === 0 ? [0] : [];
    case "prato_d": return compasso === 0 ? [0] : [];
    case "chimbal": return [0, 2, 4, 6, 8, 10, 12, 14];
    case "baixo_di":
    case "baixo_amp": return [0, 3, 6, 10];
    case "violao": return [0, 4, 8, 12];
    case "guitarra_e": return [2, 6, 10, 14];
    case "guitarra_d": return [0, 8];
    case "teclado_e":
    case "teclado_d": return [0];
    case "voz_lider": return [0, 6, 8];
    case "voz_apoio": return [8];
  }
}

/** Voz do canal `c` (1..24), ou `undefined` se esse canal não toca. */
export const vozDoCanal = (c: number): Voz | undefined => VOZ_DO_CANAL[c - 1];
