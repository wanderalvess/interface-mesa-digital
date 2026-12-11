// Tela Início: o que mostrar para cada pessoa. Só lógica; o desenho está em telas/Inicio.tsx.
import type { EstadoConexao } from "./conexao";
import type { Tela } from "./permissoes";

/** Uma frase simples sobre cada tela, para quem está começando. */
export const DESCRICAO_DAS_TELAS: Record<string, string> = {
  mixer: "Volume, mute e solo dos canais",
  simples: "Só mutar e ajustar o volume, com botões grandes",
  retornos: "A mix de cada retorno do palco",
  meu_retorno: "A sua própria mix",
  digifx: "Entrada de mídia (celular, USB) e efeitos",
  eq_saida: "Equalizador das caixas principais",
  grupos: "Grupos de volume (DCA) e grupos de mute",
  cenas: "Guardar e chamar ajustes inteiros",
  media: "Tocar música e gravar",
  pads: "Fundo sonoro no tom da música",
  medicao: "Medir o som da sala",
  sistema: "Conexão com a mesa, usuários e ajuda",
  ajuda: "O que significam RTA, RT60, gate, EQ e outros termos",
};

export interface CartaoDoInicio {
  id: Tela;
  rotulo: string;
  descricao: string;
}

/** Atalhos da tela Início: as telas que a pessoa pode abrir, menos a própria Início. */
export function cartoesDoInicio(telas: ReadonlyArray<{ id: Tela; rotulo: string }>): CartaoDoInicio[] {
  return telas.filter((t) => t.id !== "inicio").map((t) => ({ id: t.id, rotulo: t.rotulo, descricao: DESCRICAO_DAS_TELAS[t.id] ?? "" }));
}

/** Os atalhos grandes do Início: o que mais se usa no culto. O resto vai para "Mais ferramentas". */
export const PRINCIPAIS_DO_INICIO: ReadonlyArray<Tela> = ["simples", "mixer", "retornos", "meu_retorno"];

/** Separa os atalhos em grandes (os de uso diário) e pequenos (o restante), mantendo a ordem do menu. */
export function separarCartoes(cartoes: CartaoDoInicio[]): { principais: CartaoDoInicio[]; outros: CartaoDoInicio[] } {
  return {
    principais: cartoes.filter((c) => PRINCIPAIS_DO_INICIO.includes(c.id)),
    outros: cartoes.filter((c) => !PRINCIPAIS_DO_INICIO.includes(c.id)),
  };
}

export interface AvisoDoInicio {
  tipo: "erro" | "aviso" | "info";
  texto: string;
  /** Botão que leva à tela onde se resolve. */
  acao?: { rotulo: string; tela: Tela };
}

export interface SituacaoDoInicio {
  conexao: EstadoConexao;
  pendentes: number;
  podeAprovar: boolean;
  mesaLida: boolean;
}

/**
 * Avisos que ficam na tela Início. Conexão (mesa fora, painel fora, lendo a mesa) e pedidos de músicos NÃO entram aqui:
 * aparecem no indicador do topo e num chip, para não ocupar uma faixa da tela.
 */
export function avisosDoInicio(s: SituacaoDoInicio): AvisoDoInicio[] {
  const lista: AvisoDoInicio[] = [];
  if (s.conexao === "demonstracao") {
    lista.push({ tipo: "info", texto: "Modo demonstração: nada do que você mexer chega à mesa de verdade." });
  }
  return lista;
}

export type SituacaoDoMaster = "aberto" | "mutado" | "parcial" | "desconhecido";

/** Resume o mute do Master a partir dos dois lados (0 = mutado, 1 = aberto; a mesa é invertida). */
export function situacaoDoMaster(l: number | undefined, r: number | undefined): SituacaoDoMaster {
  if (l === undefined || r === undefined) return "desconhecido";
  if (l === 0 && r === 0) return "mutado";
  if (l !== 0 && r !== 0) return "aberto";
  return "parcial";
}

export function saudacao(hora: number): string {
  if (hora >= 5 && hora < 12) return "Bom dia";
  if (hora >= 12 && hora < 18) return "Boa tarde";
  return "Boa noite";
}

/** Atalhos do Início para a tela Ajuda (abrem dentro do painel, no assunto certo). */
export const ATALHOS_DE_AJUDA: ReadonlyArray<{ rotulo: string; secao: "culto" | "problemas" | "guia"; descricao: string }> = [
  { rotulo: "Passo a passo do culto", secao: "culto", descricao: "Tarefas passo a passo (subir o pastor, mutar, retorno do músico…)" },
  { rotulo: "Problemas comuns", secao: "problemas", descricao: "Não conecta, apito, estalo, Wi-Fi caindo" },
  { rotulo: "Guia de referência", secao: "guia", descricao: "O que cada botão e campo faz, com os cuidados" },
];
