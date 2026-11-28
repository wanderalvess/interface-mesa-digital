// Tela Início: o que mostrar para cada pessoa. Só lógica; o desenho está em telas/Inicio.tsx.
import type { EstadoConexao } from "./conexao";
import type { Tela } from "./permissoes";

/** Uma frase simples sobre cada tela, para quem está começando. */
export const DESCRICAO_DAS_TELAS: Record<string, string> = {
  mixer: "Volume, mute e solo dos canais",
  retornos: "A mix de cada retorno do palco",
  meu_retorno: "A sua própria mix",
  digifx: "Entrada de mídia (celular, USB) e efeitos",
  eq_saida: "Equalizador das caixas principais",
  grupos: "Grupos de volume (DCA) e grupos de mute",
  cenas: "Guardar e chamar ajustes inteiros",
  media: "Tocar música e gravar",
  medicao: "Medir o som da sala",
  sistema: "Conexão com a mesa, usuários e ajuda",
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

/** O que merece atenção agora, do mais urgente ao menos. */
export function avisosDoInicio(s: SituacaoDoInicio): AvisoDoInicio[] {
  const lista: AvisoDoInicio[] = [];
  if (s.conexao === "painel_fora") {
    lista.push({ tipo: "erro", texto: "Este aparelho perdeu o painel. Os controles ficam travados até voltar. Confira o Wi-Fi e se o computador do painel está ligado." });
  } else if (s.conexao === "mesa_fora") {
    lista.push({ tipo: "aviso", texto: "O painel está no ar, mas a mesa não está respondendo. Confira se ela está ligada e o cabo de rede.", acao: { rotulo: "Conectar à mesa", tela: "sistema" } });
  } else if (s.conexao === "conectado" && !s.mesaLida) {
    lista.push({ tipo: "info", texto: "Lendo a mesa… os controles liberam em instantes." });
  } else if (s.conexao === "demonstracao") {
    lista.push({ tipo: "info", texto: "Modo demonstração: nada do que você mexer chega à mesa de verdade." });
  }
  if (s.podeAprovar && s.pendentes > 0) {
    const quem = s.pendentes === 1 ? "1 músico pedindo" : `${s.pendentes} músicos pedindo`;
    lista.push({ tipo: "aviso", texto: `${quem} acesso ao retorno.`, acao: { rotulo: "Ver pedidos", tela: "retornos" } });
  }
  return lista;
}

export function saudacao(hora: number): string {
  if (hora >= 5 && hora < 12) return "Bom dia";
  if (hora >= 12 && hora < 18) return "Boa tarde";
  return "Boa noite";
}

export const ATALHOS_DE_AJUDA: ReadonlyArray<{ rotulo: string; href: string; descricao: string }> = [
  { rotulo: "Primeiros passos", href: "/ajuda/passos.html", descricao: "Tarefas passo a passo (subir o pastor, mutar, retorno do músico…)" },
  { rotulo: "Problemas comuns", href: "/ajuda/problemas.html", descricao: "Não conecta, apito, estalo, Wi-Fi caindo" },
  { rotulo: "Guia de referência", href: "/ajuda/guia.html", descricao: "O que cada botão e campo faz, com os cuidados" },
];
