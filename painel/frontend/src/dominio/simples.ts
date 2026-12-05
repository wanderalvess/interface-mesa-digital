// Modo Simples: regras dos botões de volume para quem só sobe, desce e muta.
// Valores do fader: 0 = −∞, 500 = −70 dB, 1200 = 0 dB (passo de 0,1 dB).

/** Cada toque em − ou + muda 2 dB. */
export const PASSO_SIMPLES = 20;
/** Teto do voluntário: +6 dB. Acima disso só pelo mixer completo. */
export const TETO_SIMPLES = 1260;
/** Piso dos botões: −70 dB. Para silenciar de vez existe o mute. */
export const PISO_SIMPLES = 500;

/** Próximo valor do fader ao tocar em + (`1`) ou − (`-1`). Nunca passa do teto e nunca vai a −∞. */
export function passoDeVolume(valor: number, direcao: 1 | -1): number {
  if (direcao === 1) {
    if (valor < PISO_SIMPLES) return PISO_SIMPLES;
    return Math.max(valor, Math.min(valor + PASSO_SIMPLES, TETO_SIMPLES));
  }
  if (valor <= PISO_SIMPLES) return valor;
  return Math.max(valor - PASSO_SIMPLES, PISO_SIMPLES);
}

export const noTeto = (valor: number | undefined): boolean => valor !== undefined && valor >= TETO_SIMPLES;
export const noPiso = (valor: number | undefined): boolean => valor !== undefined && valor <= PISO_SIMPLES;
