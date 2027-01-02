// Roteamento da mesa (SYSTEM > INPUT e SYSTEM > OUTPUT), confirmado no app original em 2026-12-15.
//
//  ENTRADA: cada canal LÓGICO (CH1..24, o que aparece no painel) recebe o sinal de um canal FÍSICO (o conector de trás).
//           A tabela é indexada pelo lógico e o valor é o físico (0 = nenhum).
//  SAÍDA:   cada saída FÍSICA (AUX1..8, o conector de trás) leva um canal LÓGICO (o AUX que o painel mexe).
//           A tabela é indexada pela física e o valor é o lógico (0 = nenhum).
//
// A mesa não deixa dois lados com o mesmo valor: quem já tinha aquele valor fica em 0 (não troca). Aqui é igual.
import { TOTAL_ROTEAMENTO_ENTRADAS, TOTAL_ROTEAMENTO_SAIDAS, idRoteEntrada, idRoteSaida } from "./ids";

export type Sentido = "entrada" | "saida";
export type Escrita = [id: number, valor: number];

export interface LinhaRota {
  /** Posição na tabela: canal lógico (entrada) ou saída física (saída), a partir de 1. */
  posicao: number;
  /** O que a mesa tem hoje (0 = nenhum). undefined = ainda não lido. */
  valor: number | undefined;
  /** Valor de fábrica: o mesmo número da posição. */
  padrao: number;
  /** Já foi lido e é diferente da fábrica. */
  mudou: boolean;
}

export const totalDe = (s: Sentido): number => (s === "entrada" ? TOTAL_ROTEAMENTO_ENTRADAS : TOTAL_ROTEAMENTO_SAIDAS);
export const idDe = (s: Sentido, posicao: number): number => (s === "entrada" ? idRoteEntrada(posicao) : idRoteSaida(posicao));

export function linhas(s: Sentido, lido: (id: number) => number | undefined): LinhaRota[] {
  return Array.from({ length: totalDe(s) }, (_, i) => {
    const posicao = i + 1;
    const valor = lido(idDe(s, posicao));
    return { posicao, valor, padrao: posicao, mudou: valor !== undefined && valor !== posicao };
  });
}

/** Valores que a mesa aceita nesta tabela: 0 (nenhum) até o total. */
export const valorValido = (s: Sentido, v: number): boolean => Number.isInteger(v) && v >= 0 && v <= totalDe(s);

/**
 * O que escrever para pôr `valor` na posição `posicao`.
 * O novo valor vai primeiro (o sinal nunca fica sem destino); depois, quem tinha esse valor fica em 0.
 * Escritas que não mudariam nada ficam de fora. Valor inválido: lista vazia.
 */
export function planejarTroca(s: Sentido, posicao: number, valor: number, lido: (id: number) => number | undefined): Escrita[] {
  if (!valorValido(s, valor) || posicao < 1 || posicao > totalDe(s)) return [];
  const plano: Escrita[] = [];
  if (lido(idDe(s, posicao)) !== valor) plano.push([idDe(s, posicao), valor]);
  if (valor > 0) {
    for (let p = 1; p <= totalDe(s); p++) {
      if (p !== posicao && lido(idDe(s, p)) === valor) plano.push([idDe(s, p), 0]);
    }
  }
  return plano;
}

/** Tudo de volta para a fábrica (posição n com valor n). Só o que está diferente. */
export function planejarFabrica(s: Sentido, lido: (id: number) => number | undefined): Escrita[] {
  const plano: Escrita[] = [];
  for (const l of linhas(s, lido)) if (l.valor !== undefined && l.valor !== l.padrao) plano.push([idDe(s, l.posicao), l.padrao]);
  return plano;
}

/** Valores usados por mais de uma posição (a mesa não deveria deixar, mas o painel avisa se ler assim). */
export function repetidos(s: Sentido, lido: (id: number) => number | undefined): number[] {
  const vistos = new Map<number, number>();
  for (const l of linhas(s, lido)) if (l.valor !== undefined && l.valor > 0) vistos.set(l.valor, (vistos.get(l.valor) ?? 0) + 1);
  return [...vistos].filter(([, n]) => n > 1).map(([v]) => v);
}

/** Texto curto de uma troca, para confirmar e para o registro. `canal` e `aux` dão o rótulo com o nome da pessoa. */
export function resumoDaTroca(s: Sentido, posicao: number, valor: number, canal = (c: number): string => `CH ${c}`, aux = (k: number): string => `AUX ${k}`): string {
  if (s === "entrada") return valor === 0 ? `${canal(posicao)} sem entrada` : `${canal(posicao)} passa a vir do conector ${valor}`;
  return valor === 0 ? `Saída física ${posicao} sem sinal` : `Saída física ${posicao} passa a levar o ${aux(valor)}`;
}

export const PALAVRA_DE_TRAVA = "SIM";
export const palavraLiberada = (texto: string): boolean => texto.trim().toUpperCase() === PALAVRA_DE_TRAVA;
