// GEQ de insert (firmware 1.0.3): dois ganhos por ID, cada um num byte com sinal em décimos de dB (±12 dB).
export const GEQ_INSERT_MAX = 120; // +12,0 dB
export const GEQ_INSERT_MIN = -120;

/** Byte guardado na mesa → décimos de dB com sinal (239 = −17 = −1,7 dB). */
export const byteParaDb10 = (b: number): number => ((b & 0xff) >= 128 ? (b & 0xff) - 256 : b & 0xff);
export const db10ParaByte = (db10: number): number => Math.round(Math.max(GEQ_INSERT_MIN, Math.min(GEQ_INSERT_MAX, db10))) & 0xff;

/** Ganho (décimos de dB) de uma banda, dentro do ID de 16 bits que guarda duas. */
export const lerGanhoDoPar = (valor: number, alto: boolean): number => byteParaDb10(alto ? valor >> 8 : valor);

/** Novo valor de 16 bits do ID, trocando só o byte da banda e mantendo o da outra. */
export function gravarGanhoNoPar(valor: number, alto: boolean, db10: number): number {
  const b = db10ParaByte(db10);
  return alto ? (valor & 0x00ff) | (b << 8) : (valor & 0xff00) | b;
}

/** "+1,5", "0,0", "−3,0" (sem "dB"). */
export function geqInsertTexto(db10: number): string {
  const t = (Math.abs(db10) / 10).toFixed(1).replace(".", ",");
  return db10 === 0 ? "0,0" : (db10 > 0 ? "+" : "−") + t;
}

/** Qual GEQ (0 = A, 1 = B) está encaixado no canal; -1 se nenhum. `canais` = valor lido de cada GEQ (0 = livre). */
export const geqDoCanal = (canais: Array<number | undefined>, canal: number): number => canais.findIndex((v) => v === canal);

/** Primeiro GEQ livre (0 = A, 1 = B), ou -1 se os dois estão em uso ou ainda sem leitura. */
export function geqLivre(canais: Array<number | undefined>): number {
  if (canais.some((v) => v === undefined)) return -1;
  return canais.findIndex((v) => v === 0);
}
export const nomeDoGeq = (g: number): string => "AB"[g] ?? "?";
