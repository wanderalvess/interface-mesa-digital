import { signal } from "@preact/signals";
import type { MsgRtaMesa } from "../api/tipos";

/**
 * RTA da própria mesa (firmware 1.0.3). A mesa analisa o canal escolhido e devolve 31 bandas de 1/3 de oitava
 * (20 Hz a 20 kHz). Medido com tons conhecidos: 1 unidade = 1 dB e 0 dBFS = 69 (−20 dBFS dá 49); 0 = silêncio.
 */
export const CENTROS_RTA_MESA: number[] = [
  20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000,
  6300, 8000, 10000, 12500, 16000, 20000,
];
export const RTA_ZERO_DBFS = 69;
/** O servidor desliga o RTA sozinho se ninguém renovar o pedido por 5 s. */
export const RENOVAR_RTA_MS = 2000;
/** Sem leitura por este tempo, a tela avisa que a mesa não está respondendo (firmware anterior ao 1.0.3, por exemplo). */
export const SEM_RESPOSTA_RTA_MS = 3000;

export interface LeituraRta {
  centros: number[];
  db: Array<number | null>;
}

/** Último RTA recebido (null = desligado ou ainda sem resposta) e o canal a que ele se refere. */
export const rtaMesa = signal<{ canal: number; leitura: LeituraRta; em: number } | null>(null);

/** Canal que a mesa já está medindo em outro aparelho (25 = DIGI), ou null. Ela mede um canal por vez. */
export const rtaOcupado = signal<number | null>(null);

/** Converte as bandas da mesa em dBFS aproximados; 0 (silêncio) vira null. */
export function bandasParaDbfs(bandas: number[]): Array<number | null> {
  return bandas.map((v) => (v === 0 ? null : v - RTA_ZERO_DBFS));
}

export function aoReceberRtaMesa(msg: MsgRtaMesa): void {
  rtaOcupado.value = msg.ocupado ?? null;
  if (msg.canal === null || msg.bandas === null || msg.bandas.length !== CENTROS_RTA_MESA.length) {
    rtaMesa.value = null;
    return;
  }
  rtaMesa.value = { canal: msg.canal, leitura: { centros: CENTROS_RTA_MESA, db: bandasParaDbfs(msg.bandas) }, em: Date.now() };
}
