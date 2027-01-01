import type { Signal } from "@preact/signals";
import { useLayoutEffect, useRef } from "preact/hooks";
import { bancosDeCanais, quantosPorTela, tamanhoBanco } from "../dominio/mixer";
import { CANAIS, opcoesDoRetorno } from "../dominio/retornos";
import { canaisPorTela, escolherCanaisPorTela } from "../estado/canal";
import { telaBaixa } from "../estado/telaCheia";
import { useLargura } from "./useLargura";

const TODOS = Array.from({ length: CANAIS }, (_, i) => i + 1);

/**
 * Canais à vista em Retornos e em Meu retorno. "guia" é o primeiro canal do grupo aberto: o grupo à vista é sempre o que
 * contém esse canal, então trocar a quantidade, girar o aparelho ou mudar a janela não perde o lugar.
 */
export function useCanaisDoRetorno(lugar: "retornos" | "meu_retorno", guia: Signal<number>) {
  const largura = useLargura();
  const opcoes = opcoesDoRetorno(largura, telaBaixa.value);
  const tam = quantosPorTela(canaisPorTela.value[lugar], Math.max(8, tamanhoBanco(largura)), opcoes);
  const bancos = bancosDeCanais(TODOS, tam);
  const indice = Math.max(0, bancos.findIndex((lista) => lista.includes(guia.value)));
  // No celular as 8 faixas rolam de lado. Ao trocar de grupo ou de quantidade, a fileira abre no canal guia: sem isto ela
  // ficava presa na faixa do DIGI, que não muda, e "17–24" abria no canal 21.
  const refFaixas = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => {
    const lista = refFaixas.current;
    const faixa = lista?.children[guia.value - (bancos[indice]?.[0] ?? 1)] as HTMLElement | undefined;
    const primeira = lista?.children[0] as HTMLElement | undefined;
    if (lista && faixa && primeira) lista.scrollLeft = faixa.offsetLeft - primeira.offsetLeft;
  }, [indice, tam]);
  return {
    refFaixas,
    opcoes,
    tam,
    bancos,
    indice,
    canais: bancos[indice] ?? TODOS,
    escolherBanco: (i: number) => (guia.value = bancos[i]?.[0] ?? 1),
    escolherQuantos: (n: number) => escolherCanaisPorTela(lugar, n),
  };
}
