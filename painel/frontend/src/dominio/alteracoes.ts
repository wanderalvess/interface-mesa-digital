// Registro de alterações (app direto e painel do PC): filtros e exportação. Só texto e listas, sem rede.

export interface Alteracao {
  /** Quando (milissegundos desde 1970). */
  t: number;
  quem: string;
  acao: string;
}

/** Dia no fuso do aparelho, no formato AAAA-MM-DD (o mesmo do campo de data do navegador). */
export function diaDe(t: number): string {
  const d = new Date(t);
  const dois = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;
}

export function pessoasDe(lista: Alteracao[]): string[] {
  return [...new Set(lista.map((r) => r.quem))].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

/** Filtro vazio ("") não filtra. */
export function filtrarAlteracoes(lista: Alteracao[], quem: string, dia: string): Alteracao[] {
  return lista.filter((r) => (!quem || r.quem === quem) && (!dia || diaDe(r.t) === dia));
}

const campo = (s: string): string => {
  // Planilhas tratam texto que começa com = + - @ como fórmula: uma aspa simples na frente desarma.
  const seguro = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${seguro.replace(/"/g, '""')}"`;
};

/** CSV com ponto e vírgula (abre direto no Excel em português), do jeito que a lista veio. */
export function alteracoesParaCsv(lista: Alteracao[]): string {
  const quando = (t: number) =>
    new Date(t).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const linhas = lista.map((r) => [quando(r.t), r.quem, r.acao].map(campo).join(";"));
  return "﻿" + ["Quando;Quem;O que", ...linhas].join("\r\n") + "\r\n";
}

export function nomeDoArquivoCsv(agora: number = Date.now()): string {
  return `registro-de-alteracoes-${diaDe(agora)}.csv`;
}
