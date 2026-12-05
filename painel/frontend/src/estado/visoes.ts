import { signal } from "@preact/signals";
import { CHAVE_VISOES, MAX_VISOES, lerVisoes, type Visao } from "../dominio/visoes";

function guardado(): string | null {
  try {
    return localStorage.getItem(CHAVE_VISOES);
  } catch {
    return null;
  }
}

/** Visões deste aparelho. */
export const visoes = signal<Visao[]>(lerVisoes(guardado()));

function gravar(lista: Visao[]): void {
  visoes.value = lista;
  try {
    localStorage.setItem(CHAVE_VISOES, JSON.stringify(lista));
  } catch {
    /* sem armazenamento: a visão vale até fechar a página */
  }
}

export const podeCriarVisao = (): boolean => visoes.value.length < MAX_VISOES;

/** Cria ou troca (mesmo id) uma visão. Devolve o id. */
export function salvarVisao(v: Omit<Visao, "id"> & { id?: string }): string {
  const id = v.id ?? `v${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
  const nova: Visao = { id, nome: v.nome.trim().slice(0, 24) || "Visão", canais: v.canais };
  gravar(visoes.value.some((x) => x.id === id) ? visoes.value.map((x) => (x.id === id ? nova : x)) : [...visoes.value, nova]);
  return id;
}

export function excluirVisao(id: string): void {
  gravar(visoes.value.filter((x) => x.id !== id));
}

/** Só para os testes. */
export function reiniciarVisoes(): void {
  visoes.value = [];
  try {
    localStorage.removeItem(CHAVE_VISOES);
  } catch {
    /* nada */
  }
}
