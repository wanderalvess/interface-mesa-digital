// Regras do PIN rápido. O servidor aceita de 4 a 6 dígitos (ver autenticar_pin em servidor/auth.py).

export const PIN_MIN = 4;
export const PIN_MAX = 6;

/** Só os dígitos, no máximo PIN_MAX (serve para colar texto ou para a tecla do teclado). */
export function somenteDigitos(texto: string): string {
  return texto.replace(/\D+/g, "").slice(0, PIN_MAX);
}

export function acrescentarDigito(pin: string, digito: string): string {
  if (!/^\d$/.test(digito) || pin.length >= PIN_MAX) return pin;
  return pin + digito;
}

export function apagarUltimo(pin: string): string {
  return pin.slice(0, -1);
}

export function pinCompleto(pin: string): boolean {
  return pin.length >= PIN_MIN && pin.length <= PIN_MAX && /^\d+$/.test(pin);
}
