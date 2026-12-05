// Visões personalizadas do mixer (tarefa H8): cada pessoa monta uma seleção própria de canais (só bateria, só vozes…).
// Ficam guardadas neste aparelho. Uma visão nunca mostra canal que o perfil não pode ver.

export interface Visao {
  id: string;
  nome: string;
  canais: number[];
}

export const MAX_VISOES = 12;
export const CHAVE_VISOES = "mixer_visoes";

/** Canais da visão, na ordem escolhida, só os que o perfil enxerga. */
export function canaisDaVisao(v: Visao, visiveis: number[]): number[] {
  const ok = new Set(visiveis);
  return v.canais.filter((c) => ok.has(c));
}

/** Liga ou desliga um canal na visão: entra no fim da fila, sai sem mexer na ordem dos outros. */
export function alternarCanal(canais: number[], c: number): number[] {
  return canais.includes(c) ? canais.filter((x) => x !== c) : [...canais, c];
}

/** Lê o que está guardado, ignorando lixo (formato errado, canal fora de 1 a 24, repetido). */
export function lerVisoes(texto: string | null): Visao[] {
  if (!texto) return [];
  let dados: unknown;
  try {
    dados = JSON.parse(texto);
  } catch {
    return [];
  }
  if (!Array.isArray(dados)) return [];
  const vistos = new Set<string>();
  const saida: Visao[] = [];
  for (const d of dados) {
    const v = d as Partial<Visao> | null;
    if (!v || typeof v.id !== "string" || typeof v.nome !== "string" || !Array.isArray(v.canais) || vistos.has(v.id)) continue;
    const canais = [...new Set(v.canais.filter((c): c is number => Number.isInteger(c) && c >= 1 && c <= 24))];
    vistos.add(v.id);
    saida.push({ id: v.id, nome: v.nome.trim().slice(0, 24) || "Visão", canais });
  }
  return saida.slice(0, MAX_VISOES);
}

/** Nome livre para a visão nova: "Visão 1", "Visão 2"… */
export function nomePadrao(visoes: Visao[]): string {
  const usados = new Set(visoes.map((v) => v.nome.toLowerCase()));
  for (let n = 1; ; n++) if (!usados.has(`visão ${n}`)) return `Visão ${n}`;
}
