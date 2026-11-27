import { signal } from "@preact/signals";

/** Quantos músicos estão esperando o operador aprovar o acesso ao retorno. */
export const pedidosPendentes = signal(0);
