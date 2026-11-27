import { signal } from "@preact/signals";

export const TEMAS = [
  { id: "forge", rotulo: "Forge (escuro âmbar)" },
  { id: "classico", rotulo: "Clássico (azul-marinho)" },
  { id: "palco", rotulo: "Palco (preto e branco)" },
  { id: "claro", rotulo: "Claro (sol e eventos externos)" },
  { id: "contraste", rotulo: "Alto contraste" },
] as const;

export type IdTema = (typeof TEMAS)[number]["id"];

const PADRAO: IdTema = "forge";
const CHAVE = "tema_painel"; // mesma chave do front antigo
// Nomes que o front antigo já usou; continuam valendo para quem tem o tema salvo.
const ANTIGOS: Record<string, IdTema> = { titanio: "classico", obsidian: "palco", "luz-solar": "claro" };

export function normalizarTema(nome: string | null | undefined): IdTema {
  if (!nome) return PADRAO;
  const traduzido = ANTIGOS[nome] ?? nome;
  return TEMAS.some((t) => t.id === traduzido) ? (traduzido as IdTema) : PADRAO;
}

function lerSalvo(): IdTema {
  try {
    return normalizarTema(localStorage.getItem(CHAVE));
  } catch {
    return PADRAO;
  }
}

export const tema = signal<IdTema>(lerSalvo());

export function aplicarTema(nome: string): void {
  const id = normalizarTema(nome);
  tema.value = id;
  document.documentElement.setAttribute("data-tema", id);
  try {
    localStorage.setItem(CHAVE, id);
  } catch {
    /* armazenamento bloqueado: vale só nesta visita */
  }
}

/** Chamar uma vez ao iniciar, para pintar a página com o tema salvo. */
export function iniciarTema(): void {
  document.documentElement.setAttribute("data-tema", tema.value);
}
