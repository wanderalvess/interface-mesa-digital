import { signal } from "@preact/signals";
import { MIDIA_INICIAL, aplicarComandoMidia, type EstadoMidia, type ModoMidia } from "../dominio/media";

/** O que o painel sabe do player e do gravador (deduzido dos comandos executados). */
export const midia = signal<EstadoMidia>(MIDIA_INICIAL);
/** Modo escolhido neste aparelho, até a mesa informar o dela. */
export const modoLocal = signal<ModoMidia>("player");

export function comandoDeMidiaExecutado(comando: string): void {
  midia.value = aplicarComandoMidia(midia.value, comando);
}

export function passouUmSegundoGravando(): void {
  if (midia.value.gravando) midia.value = { ...midia.value, segundos: midia.value.segundos + 1 };
}

export function reiniciarMidia(): void {
  midia.value = MIDIA_INICIAL;
  modoLocal.value = "player";
}
