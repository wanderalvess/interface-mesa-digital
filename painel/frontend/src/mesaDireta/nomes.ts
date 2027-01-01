// Nomes de canais e retornos no modo direto: ficam guardados neste aparelho (a mesa não guarda nomes).
import type { NomesDoMaster } from "../api/tipos";

const CHAVE = "nomes_mesa_direta";

export type Nomes = Record<string, string>;

export function lerNomes(): Nomes {
  try {
    const bruto = JSON.parse(localStorage.getItem(CHAVE) ?? "{}") as unknown;
    if (!bruto || typeof bruto !== "object" || Array.isArray(bruto)) return {};
    const limpo: Nomes = {};
    for (const [k, v] of Object.entries(bruto)) if (typeof v === "string" && /^(\d{1,2}|aux\d|dca\d|mute\d|master|master_[lr])$/.test(k)) limpo[k] = v.slice(0, 30);
    return limpo;
  } catch {
    return {};
  }
}

function gravar(nomes: Nomes): void {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(nomes));
  } catch {
    /* sem armazenamento: o nome vale só até fechar o app */
  }
}

/** Mesmas regras do servidor: até 30 letras; vazio volta ao padrão. */
export function nomeCanal(canal: number, nome: string): { nomes: Nomes; nome: string } {
  if (!Number.isInteger(canal) || canal < 1 || canal > 24) throw new Error("Número de canal inválido (1 a 24).");
  const nomes = lerNomes();
  const limpo = nome.trim().slice(0, 30) || `Canal ${canal}`;
  nomes[String(canal)] = limpo;
  gravar(nomes);
  return { nomes, nome: limpo };
}

export function nomeAux(aux: number, nome: string): { nomes: Nomes; nome: string } {
  if (!Number.isInteger(aux) || aux < 1 || aux > 8) throw new Error("Número de retorno inválido (1 a 8).");
  const nomes = lerNomes();
  const limpo = nome.trim().slice(0, 30);
  if (limpo) nomes[`aux${aux}`] = limpo;
  else delete nomes[`aux${aux}`];
  gravar(nomes);
  return { nomes, nome: limpo };
}

export function nomeGrupo(tipo: "dca" | "mute", grupo: number, nome: string): { nomes: Nomes; nome: string } {
  if (!Number.isInteger(grupo) || grupo < 1 || grupo > 4) throw new Error("Número de grupo inválido (1 a 4).");
  const nomes = lerNomes();
  const limpo = nome.trim().slice(0, 30);
  if (limpo) nomes[`${tipo}${grupo}`] = limpo;
  else delete nomes[`${tipo}${grupo}`];
  gravar(nomes);
  return { nomes, nome: limpo };
}

/** Saída principal e lados L e R, de uma vez. */
export function nomesMaster(novos: NomesDoMaster): NomesDoMaster {
  const nomes = lerNomes();
  const limpos = { master: "", master_l: "", master_r: "" };
  for (const chave of ["master", "master_l", "master_r"] as const) {
    limpos[chave] = novos[chave].trim().slice(0, 30);
    if (limpos[chave]) nomes[chave] = limpos[chave];
    else delete nomes[chave];
  }
  gravar(nomes);
  return limpos;
}
