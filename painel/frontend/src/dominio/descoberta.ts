// Textos da busca da mesa na rede. A busca em si é do servidor (painel/servidor/descoberta.py).
import type { AchadoMesa } from "../api/tipos";

export type SituacaoAchado = "em_uso" | "confirmada" | "outro_modelo" | "nao_confirmada";

/** O modelo que este painel conhece (os IDs do protocolo são os da AXIOS 24S). */
export const MODELO_DO_PAINEL = "AXIOS24S";

const normalizar = (m: string) => m.toUpperCase().replace(/[\s_-]/g, "");

/**
 * A página respondeu com o título de outra mesa (ex.: "AXIOS32", a interface nova da Duonn). Os IDs podem ser outros,
 * então o painel não oferece "usar com um toque": escrever IDs da 24S em outro modelo pode mexer no parâmetro errado.
 * Sem título lido (`modelo` ausente) vale a regra antiga.
 */
export function eDeOutroModelo(a: AchadoMesa): boolean {
  return Boolean(a.modelo) && normalizar(a.modelo as string) !== MODELO_DO_PAINEL;
}

export function situacaoDoAchado(a: AchadoMesa): SituacaoAchado {
  if (a.conectada) return "em_uso";
  if (!a.confirmada) return "nao_confirmada";
  return eDeOutroModelo(a) ? "outro_modelo" : "confirmada";
}

/** Classe do texto da etiqueta: verde para a mesa certa, vermelho para outro modelo, apagado para o resto. */
export function classeDaEtiqueta(a: AchadoMesa): string {
  const s = situacaoDoAchado(a);
  if (s === "outro_modelo") return "msg-erro";
  return s === "nao_confirmada" ? "suave" : "msg-ok";
}

export function etiquetaDoAchado(a: AchadoMesa): string {
  switch (situacaoDoAchado(a)) {
    case "em_uso":
      return "Mesa em uso agora";
    case "confirmada":
      return `Mesa ${a.modelo || MODELO_DO_PAINEL} confirmada`;
    case "outro_modelo":
      return `Mesa ${a.modelo}: este painel foi feito para a AXIOS 24S e ainda não conhece este modelo`;
    default:
      return "Parece uma mesa, mas não deu para confirmar";
  }
}

/** Onde o aparelho está, em palavras: "cabo de rede", "Wi-Fi da própria mesa" ou "rede local". */
export function descricaoDoAchado(a: AchadoMesa): string {
  const partes = [a.rotulo];
  if (a.configurada && !a.conectada) partes.push("é o endereço salvo");
  return partes.join(" · ");
}

export function mensagemNadaAchado(redes: string[]): string {
  const onde = redes.length ? ` Procurei em: ${redes.join(", ")}.` : " Este computador não está em nenhuma rede local que eu possa olhar.";
  return `Não achei a mesa.${onde} Confira se ela está ligada e se o cabo está no lugar (ou se este computador está no Wi-Fi AXIOS24S).`;
}

export function resumoDaBusca(achados: AchadoMesa[], tempoS: number): string {
  const n = achados.length;
  const quantos = n === 1 ? "1 aparelho encontrado" : `${n} aparelhos encontrados`;
  return `${quantos} em ${tempoS.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} s.`;
}

/** Só a mesa confirmada, do modelo que o painel conhece e que ainda não está em uso, pode ser usada com um toque. */
export function podeUsarComUmToque(a: AchadoMesa): boolean {
  return situacaoDoAchado(a) === "confirmada";
}
