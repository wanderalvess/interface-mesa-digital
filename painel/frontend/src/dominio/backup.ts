// Contas da tela de backup (nada de rede aqui). O servidor decide o que entra no arquivo.

export type ModoRestauracao = "somar" | "substituir";

export interface ItemPrevia {
  id: string;
  rotulo: string;
  descricao: string;
  no_arquivo: number;
  no_painel: number;
  erros: string[];
}

export interface PreviaBackup {
  criado_em: string;
  versao_painel: string;
  itens: ItemPrevia[];
  /** O que nunca entra no arquivo (texto do servidor). */
  fora: string;
}

export interface Escolha {
  marcado: boolean;
  modo: ModoRestauracao;
}

/** Itens de um arquivo recém-aberto: tudo marcado em "somar" (o modo que não apaga nada), exceto os que têm erro. */
export function escolhasIniciais(previa: PreviaBackup): Record<string, Escolha> {
  const saida: Record<string, Escolha> = {};
  for (const i of previa.itens) saida[i.id] = { marcado: i.erros.length === 0 && i.no_arquivo > 0, modo: "somar" };
  return saida;
}

/** `cenas:somar,presets:substituir` para a API, só com o que está marcado e sem erro. */
export function paraConsulta(previa: PreviaBackup, escolhas: Record<string, Escolha>): string {
  return previa.itens
    .filter((i) => escolhas[i.id]?.marcado && i.erros.length === 0)
    .map((i) => `${i.id}:${escolhas[i.id]?.modo ?? "somar"}`)
    .join(",");
}

/** Quantos itens vão ser SUBSTITUÍDOS (apagam o que já existe) e quantas coisas existentes se perdem. */
export function resumoDeApagados(previa: PreviaBackup, escolhas: Record<string, Escolha>): { itens: number; existentes: number } {
  let itens = 0;
  let existentes = 0;
  for (const i of previa.itens) {
    const e = escolhas[i.id];
    if (e?.marcado && e.modo === "substituir" && i.erros.length === 0) {
      itens += 1;
      existentes += i.no_painel;
    }
  }
  return { itens, existentes };
}

/** "5 de dezembro de 2026, 10:30" a partir do carimbo do manifesto; vazio se não der para ler. */
export function dataDoBackup(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("pt-BR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** Texto de "o que aconteceu" depois de restaurar. */
export function resumoRestaurado(feito: Record<string, number>, rotulos: Record<string, string>): string {
  const partes = Object.entries(feito).map(([id, n]) => `${rotulos[id] ?? id}: ${n}`);
  return partes.length ? partes.join(" · ") : "Nada novo para gravar.";
}
