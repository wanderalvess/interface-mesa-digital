// Regras da tela Cenas: quem pode o quê e quando a mesa não está pronta.
import type { Permissoes } from "./permissoes";

export function podeCarregarCena(perms: Permissoes, admin: boolean): boolean {
  return admin || perms.cenas_carregar === true;
}

export function podeSalvarCena(perms: Permissoes, admin: boolean): boolean {
  return admin || perms.cenas_salvar === true;
}

/** Texto de por que carregar/salvar não dá agora, ou null se a mesa está pronta. */
export function motivoMesaNaoPronta(acao: "carregar" | "salvar", conectada: boolean, estadoLido: boolean): string | null {
  if (!conectada) return `Não é possível ${acao} cena: mesa desconectada.`;
  if (!estadoLido) return "A mesa ainda não foi lida por completo. Aguarde a sincronização.";
  return null;
}

/** Canais que o servidor pede para confirmar (cena liga o 48 V), ou null se o erro é outro. */
export function canais48vDoErro(status: number, corpo: unknown): number[] | null {
  if (status !== 409) return null;
  const lista = (corpo as { canais_48v_ligar?: unknown } | null)?.canais_48v_ligar;
  if (!Array.isArray(lista) || lista.length === 0) return null;
  return lista.map(Number);
}

/** `canal` dá "3 (Tom 1)": numa trava de segurança o nome mostra na hora se é um condensador. */
export function textoAviso48v(canais: number[], canal: (c: number) => string = String): string {
  return `Esta cena liga o 48 V nos canais ${canais.map(canal).join(", ")}. Só confirme se TODOS são microfones condensador; microfone dinâmico ou de fita pode ser danificado.`;
}

/** Cena lida de um arquivo .json exportado por um painel. Devolve null se o arquivo não é uma cena. */
export interface ArquivoDeCena {
  nome: string;
  valores: Record<string, number>;
  nomes_canais: Record<string, string>;
}
export function cenaDeArquivo(texto: string): ArquivoDeCena | null {
  try {
    const o = JSON.parse(texto) as { nome?: unknown; valores?: unknown; nomes_canais?: unknown };
    if (typeof o.nome !== "string" || !o.nome.trim() || !o.valores || typeof o.valores !== "object" || Array.isArray(o.valores)) return null;
    const valores: Record<string, number> = {};
    for (const [k, v] of Object.entries(o.valores as Record<string, unknown>)) {
      if (/^\d+$/.test(k) && typeof v === "number" && Number.isInteger(v)) valores[k] = v;
    }
    if (Object.keys(valores).length === 0) return null;
    const nomes: Record<string, string> = {};
    if (o.nomes_canais && typeof o.nomes_canais === "object" && !Array.isArray(o.nomes_canais)) {
      for (const [k, v] of Object.entries(o.nomes_canais as Record<string, unknown>)) if (typeof v === "string") nomes[k] = v;
    }
    return { nome: o.nome.trim().slice(0, 60), valores, nomes_canais: nomes };
  } catch {
    return null;
  }
}
export function nomeDoArquivoDeCena(nome: string): string {
  return `cena-${nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "sem-nome"}.json`;
}
