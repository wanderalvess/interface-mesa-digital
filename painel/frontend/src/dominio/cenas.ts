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

export function textoAviso48v(canais: number[]): string {
  return `Esta cena liga o 48 V nos canais ${canais.join(", ")}. Só confirme se TODOS são microfones condensador; microfone dinâmico ou de fita pode ser danificado.`;
}
