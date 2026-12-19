// USB de gravação da mesa (SYSTEM > RECORD), confirmado no app original em 2026-12-19.
//
//  REC IN  ("CHANNEL TO REC IN"): para cada trilha REC1..16 que a USB grava para o PC, qual FONTE entra nela.
//          Fonte: 1..24 = canal CH1..24, 25 = L (mix principal), 26 = R. Fábrica: REC n = canal n.
//  REC OUT ("REC OUT TO CHANNEL"): para cada retorno REC1..16 que vem do PC, em qual CANAL (1..24) ele entra. Fábrica: REC n = canal n.
//
// O app oficial só grava ao apertar APPLY, e grava as 16 de uma vez, na ordem. Aqui é igual: monta-se um rascunho
// e só `planejarAplicar` vira escritas. Não há regra de "um valor só": várias trilhas podem gravar a mesma fonte.
import { FONTE_REC_L, FONTE_REC_R, TOTAL_REC, idRecIn, idRecOut } from "./ids";
import type { Escrita } from "./roteamento";

export type TabelaUsb = "in" | "out";
export type Rascunho = number[];

export const totalFontes = (t: TabelaUsb): number => (t === "in" ? FONTE_REC_R : 24);
export const trilhas = (): number[] => Array.from({ length: TOTAL_REC }, (_, i) => i + 1);
export const idUsb = (t: TabelaUsb, n: number): number => (t === "in" ? idRecIn(n) : idRecOut(n));

export const valorUsbValido = (t: TabelaUsb, v: number): boolean => Number.isInteger(v) && v >= 1 && v <= totalFontes(t);

/** Nome curto da fonte: CH3, L ou R. */
export const nomeFonte = (v: number): string => (v === FONTE_REC_L ? "L" : v === FONTE_REC_R ? "R" : `CH${v}`);

/** Valores de fábrica: REC n = n. */
export const padraoUsb = (): Rascunho => trilhas();

/** O que a mesa tem hoje. undefined em qualquer posição = ainda não lido. */
export const lerUsb = (t: TabelaUsb, lido: (id: number) => number | undefined): Array<number | undefined> => trilhas().map((n) => lido(idUsb(t, n)));

/** Rascunho inicial: o que a mesa tem; onde ainda não leu, a fábrica. */
export const rascunhoDe = (t: TabelaUsb, lido: (id: number) => number | undefined): Rascunho => lerUsb(t, lido).map((v, i) => (v !== undefined && valorUsbValido(t, v) ? v : i + 1));

/** Trilhas (1..16) cujo rascunho difere do que a mesa tem. Sem leitura, conta como diferente. */
export function pendentes(t: TabelaUsb, rascunho: Rascunho, lido: (id: number) => number | undefined): number[] {
  const hoje = lerUsb(t, lido);
  return trilhas().filter((n) => hoje[n - 1] !== rascunho[n - 1]);
}

/** Trilhas que diferem da fábrica no rascunho. */
export const diferentesDaFabrica = (rascunho: Rascunho): number[] => trilhas().filter((n) => rascunho[n - 1] !== n);

/** Atalho "gravar o mix": REC1 = L, REC2 = R; as outras trilhas ficam como estão. */
export function atalhoMix(rascunho: Rascunho): Rascunho {
  const novo = [...rascunho];
  novo[0] = FONTE_REC_L;
  novo[1] = FONTE_REC_R;
  return novo;
}

export const ehMix = (rascunho: Rascunho): boolean => rascunho[0] === FONTE_REC_L && rascunho[1] === FONTE_REC_R;

/** Troca uma trilha no rascunho (cópia). Valor inválido: devolve o rascunho como está. */
export function trocar(t: TabelaUsb, rascunho: Rascunho, n: number, valor: number): Rascunho {
  if (!valorUsbValido(t, valor) || n < 1 || n > TOTAL_REC) return rascunho;
  const novo = [...rascunho];
  novo[n - 1] = valor;
  return novo;
}

/** Como o app: se há algo pendente, grava as 16 trilhas na ordem REC1..16. Nada pendente ou rascunho inválido: lista vazia. */
export function planejarAplicar(t: TabelaUsb, rascunho: Rascunho, lido: (id: number) => number | undefined): Escrita[] {
  if (rascunho.length !== TOTAL_REC || !rascunho.every((v) => valorUsbValido(t, v))) return [];
  if (pendentes(t, rascunho, lido).length === 0) return [];
  return trilhas().map((n): Escrita => [idUsb(t, n), rascunho[n - 1]!]);
}

/** RECOVER: grava a identidade nas 16, se algo da mesa difere dela. */
export function planejarPadrao(t: TabelaUsb, lido: (id: number) => number | undefined): Escrita[] {
  return planejarAplicar(t, padraoUsb(), lido);
}

/** Texto curto do que a trilha passa a fazer. */
export function resumoUsb(t: TabelaUsb, n: number, v: number): string {
  return t === "in" ? `REC${n} passa a gravar ${nomeFonte(v)}` : `Retorno REC${n} passa a entrar no CH${v}`;
}
