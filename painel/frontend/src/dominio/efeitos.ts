/** Efeitos dos retornos FX1/FX2 (mapeados em 2026-12-14, ver docs/mapeamento_efeitos_fx.md). */

const BANCO_COMUM = ["REVERB HALL", "REVERB ROOM", "REVERB PLATE", "VOCAL 1", "VOCAL 2", "VOCAL ECHO 1", "VOCAL ECHO 2", "DELAY 1", "DELAY 2"];
const FX1_ALTOS = ["MOD. DELAY", "REVERB GATE", "PITCH CHANGE", "CHORUS", "PHASER", "FLANGE", "TREMOLO"];
const FX2_ALTOS = ["EARLY REF.", "GATE REVERB", "VOCAL DOUBLER", "FLANGE", "SYMPHONIC", "DISTORTION", "TAP DELAY"];

/** Posição do efeito no banco (1..16) a partir do valor de tipo lido (FX1: 1..16; FX2: 17..32). */
export function indiceDoTipo(n: number, tipo: number): number {
  return n === 2 ? tipo - 16 : tipo;
}

export function nomeDoEfeito(n: number, tipo: number | undefined): string {
  if (tipo === undefined) return "—";
  const i = indiceDoTipo(n, tipo);
  if (i < 1 || i > 16) return `tipo ${tipo}`;
  if (i <= 9) return BANCO_COMUM[i - 1]!;
  return (n === 2 ? FX2_ALTOS : FX1_ALTOS)[i - 10]!;
}

export interface ParamEfeito {
  rotulo: string;
  max: number;
  /** Texto do valor da mesa. */
  texto: (v: number) => string;
}

const ms5 = (v: number): string => `${v * 5} ms`;
const seg10 = (v: number): string => `${(v / 10).toFixed(1).replace(".", ",")} s`;
const num = (v: number): string => String(v);

/** Parâmetros 1 e 2 do efeito; o rótulo e a unidade seguem o tipo (valores brutos conferidos na mesa). */
export function paramsDoEfeito(n: number, tipo: number | undefined): [ParamEfeito, ParamEfeito] | null {
  if (tipo === undefined) return null;
  const i = indiceDoTipo(n, tipo);
  if (i < 1 || i > 16) return null;
  const rep: ParamEfeito = { rotulo: "Repetição ou profundidade", max: 100, texto: num };
  if (i <= 5) return [{ rotulo: "Pré-atraso", max: 30, texto: (v) => `${v} ms` }, { rotulo: "Duração", max: 100, texto: seg10 }];
  if (i <= 7) return [{ rotulo: "Tempo do eco", max: 68, texto: ms5 }, { rotulo: "Repetição do eco", max: 100, texto: num }];
  if (i <= 9) return [{ rotulo: "Tempo do eco", max: 135, texto: ms5 }, { rotulo: "Repetição do eco", max: 100, texto: num }];
  if (n === 1) {
    if (i === 10) return [{ rotulo: "Tempo do eco", max: 135, texto: ms5 }, rep];
    if (i === 11) return [{ rotulo: "Duração", max: 100, texto: seg10 }, rep];
    if (i === 12) return [{ rotulo: "Inclinação", max: 63, texto: num }, rep];
    if (i === 13) return [{ rotulo: "Frequência", max: 42, texto: num }, rep];
    if (i === 16) return [{ rotulo: "Frequência", max: 127, texto: num }, rep];
    return [{ rotulo: "Frequência", max: 63, texto: num }, rep];
  }
  if (i === 10 || i === 11) return [{ rotulo: "Duração", max: 100, texto: seg10 }, rep];
  if (i === 12) return [{ rotulo: "Frequência", max: 42, texto: num }, rep];
  if (i === 14) return [{ rotulo: "Tempo", max: 42, texto: ms5 }, rep];
  if (i === 16) return [{ rotulo: "Tempo do eco", max: 135, texto: ms5 }, rep];
  return [{ rotulo: "Frequência", max: 63, texto: num }, rep];
}

/** O TAP TEMPO vale para os efeitos em que o parâmetro 1 é um tempo de eco (× 5 ms). */
export function temTap(n: number, tipo: number | undefined): boolean {
  if (tipo === undefined) return false;
  const i = indiceDoTipo(n, tipo);
  return i >= 6 && i <= (n === 1 ? 10 : 9);
}

/** Valor do parâmetro 1 (unidades de 5 ms) para dois toques separados por `ms` milissegundos; o máximo do efeito é 135 (675 ms). */
export function valorDoTap(ms: number, max = 135): number {
  return Math.max(0, Math.min(max, Math.round(ms / 5)));
}

/**
 * Frequência das bandas do PEQ do retorno FX. Abaixo de 100 Hz a mesa guarda com o bit 15 ligado e em décimos de hertz
 * (33568 = 80,0 Hz); de 100 Hz para cima, em Hz inteiros (400, 2500, 12000).
 */
export function hzDaBandaFx(v: number): number {
  return v & 0x8000 ? (v & 0x7fff) / 10 : v;
}

export function valorDaBandaFx(hz: number): number {
  const h = Math.max(20, Math.min(20000, hz));
  return h < 100 ? 0x8000 | Math.round(h * 10) : Math.round(h);
}

export function textoHzFx(hz: number): string {
  const inteiro = Number.isInteger(hz) ? String(hz) : hz.toFixed(1).replace(".", ",");
  return hz >= 1000 ? `${(hz / 1000).toFixed(hz % 1000 === 0 ? 0 : 1).replace(".", ",")} kHz` : `${inteiro} Hz`;
}

/** HP/LP do PEQ do retorno FX só para leitura: HP desligado = 32964 (19,6 Hz); LP desligado = 20600 (acima de 20 kHz). */
export function textoFiltroFx(v: number | undefined, hp: boolean): string {
  if (v === undefined) return "—";
  if (hp) {
    const hz = hzDaBandaFx(v);
    return hz < 20 ? "desligado" : textoHzFx(hz);
  }
  return v > 20000 ? "desligado" : textoHzFx(v);
}
