// Textos da busca da mesa na rede. A busca em si é do servidor (painel/servidor/descoberta.py).
import type { AchadoMesa } from "../api/tipos";

export type SituacaoAchado = "em_uso" | "confirmada" | "nao_confirmada";

export function situacaoDoAchado(a: AchadoMesa): SituacaoAchado {
  if (a.conectada) return "em_uso";
  return a.confirmada ? "confirmada" : "nao_confirmada";
}

export function etiquetaDoAchado(a: AchadoMesa): string {
  switch (situacaoDoAchado(a)) {
    case "em_uso":
      return "Mesa em uso agora";
    case "confirmada":
      return "Mesa AXIOS24S confirmada";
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

/** Só a mesa confirmada, que ainda não está em uso, pode ser usada com um toque. */
export function podeUsarComUmToque(a: AchadoMesa): boolean {
  return a.confirmada && !a.conectada;
}
