import { signal } from "@preact/signals";
import { FADE_MAX, FADE_MIN, FADE_PADRAO, MotorPads, VOLUME_PADRAO } from "../pads/motor";

const CHAVE_VOLUME = "pads_volume";
const CHAVE_FADE = "pads_fade";

function lerNumero(chave: string, padrao: number, min: number, max: number): number {
  try {
    const bruto = localStorage.getItem(chave);
    const n = bruto === null ? NaN : Number(bruto);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : padrao;
  } catch {
    return padrao;
  }
}

function guardar(chave: string, valor: number): void {
  try {
    localStorage.setItem(chave, String(valor));
  } catch {
    /* armazenamento bloqueado: vale só nesta visita */
  }
}

/** O pad continua tocando quando a pessoa troca de tela (o motor mora aqui, não na tela). */
let motor = new MotorPads();

export const notaAtiva = signal<number | null>(null);
export const volume = signal(lerNumero(CHAVE_VOLUME, VOLUME_PADRAO, 0, 1));
export const fade = signal(lerNumero(CHAVE_FADE, FADE_PADRAO, FADE_MIN, FADE_MAX));

motor.definirVolume(volume.value);

/** Toca o tom; tocar de novo o tom que está tocando faz o pad sumir suavemente. */
export function alternarPad(indice: number): void {
  if (notaAtiva.value === indice) {
    motor.parar(fade.value);
    notaAtiva.value = null;
    return;
  }
  motor.tocar(indice, fade.value);
  notaAtiva.value = motor.notaAtiva;
}

export function pararPads(): void {
  motor.parar(fade.value);
  notaAtiva.value = null;
}

export function mudarVolume(v: number): void {
  volume.value = Math.min(1, Math.max(0, v));
  motor.definirVolume(volume.value);
  guardar(CHAVE_VOLUME, volume.value);
}

export function mudarFade(segundos: number): void {
  fade.value = Math.min(FADE_MAX, Math.max(FADE_MIN, segundos));
  guardar(CHAVE_FADE, fade.value);
}

/** Só para teste: troca o motor de áudio. */
export function trocarMotorDePads(novo: MotorPads): void {
  motor = novo;
  motor.definirVolume(volume.value);
  notaAtiva.value = null;
}
