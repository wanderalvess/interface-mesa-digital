// Nomes dados pela pessoa aos canais, retornos, grupos e saída. Um dicionário só: "3" (canal), "aux1", "dca1", "mute1",
// "master", "master_l", "master_r". A mesa não guarda nomes: eles são do painel.

export type Nomes = Readonly<Record<string, string>>;

/** O padrão de cada chave: se alguém guardou isto como "nome" (o servidor guarda "Canal 3" de fábrica), é como não ter nome. */
function ehPadrao(chave: string, nome: string): boolean {
  const igual = nome.toLowerCase();
  if (/^\d+$/.test(chave)) return igual === `canal ${chave}` || igual === `ch ${chave}`;
  return igual === chave.replace(/(\d)$/, " $1");
}

/** Só o nome que a pessoa deu, ou "". */
export function nomeEm(nomes: Nomes, chave: string): string {
  const nome = (nomes[chave] ?? "").trim();
  return ehPadrao(chave, nome) ? "" : nome;
}

/** O que a mesa chama + o nome dado: "AUX 1 (Bateria)". Sem nome, só "AUX 1". */
export function rotuloEm(nomes: Nomes, rotulo: string, chave: string): string {
  const nome = nomeEm(nomes, chave);
  return nome ? `${rotulo} (${nome})` : rotulo;
}
