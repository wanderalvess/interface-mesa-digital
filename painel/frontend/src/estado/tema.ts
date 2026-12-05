import { signal } from "@preact/signals";

/** `fundo` e `destaque` só alimentam as amostras de cor do seletor; as cores reais ficam em estilos/tokens.css. */
export const TEMAS = [
  { id: "forge", rotulo: "Forge", detalhe: "escuro e âmbar", fundo: "#0C0E12", destaque: "#E09E3A" },
  { id: "classico", rotulo: "Clássico", detalhe: "azul-marinho", fundo: "#0B2236", destaque: "#1A74BC" },
  { id: "palco", rotulo: "Palco", detalhe: "preto e azul-claro", fundo: "#0E131A", destaque: "#38BDF8" },
  { id: "oceano", rotulo: "Oceano", detalhe: "verde-azulado", fundo: "#09161A", destaque: "#2DD4BF" },
  { id: "ametista", rotulo: "Ametista", detalhe: "roxo suave", fundo: "#120F1C", destaque: "#A78BFA" },
  { id: "claro", rotulo: "Claro", detalhe: "sol e eventos externos", fundo: "#F2F5F8", destaque: "#0B6BCB" },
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

declare global {
  interface Window {
    /** Só existe dentro do app Android (MainActivity): pinta a barra de status e o fundo atrás das barras. */
    AndroidBarras?: { cor: (hex: string) => void };
  }
}

/** No app Android, a barra do sistema e a faixa atrás dela ficam da cor do cabeçalho do tema, como nos outros apps. */
function pintarBarraDoSistema(): void {
  const hex = getComputedStyle(document.documentElement).getPropertyValue("--bg-header").trim();
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return;
  window.AndroidBarras?.cor(hex);
  // no navegador (Chrome e Safari no celular) a barra de endereço segue a mesma cor
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", hex);
}

export function aplicarTema(nome: string): void {
  const id = normalizarTema(nome);
  tema.value = id;
  document.documentElement.setAttribute("data-tema", id);
  pintarBarraDoSistema();
  try {
    localStorage.setItem(CHAVE, id);
  } catch {
    /* armazenamento bloqueado: vale só nesta visita */
  }
}

/** Chamar uma vez ao iniciar, para pintar a página com o tema salvo. */
export function iniciarTema(): void {
  document.documentElement.setAttribute("data-tema", tema.value);
  pintarBarraDoSistema();
}

/** Prévia: pinta a página com o tema sem salvar. `previaTema(null)` volta ao tema escolhido. */
export function previaTema(nome: string | null): void {
  document.documentElement.setAttribute("data-tema", nome ? normalizarTema(nome) : tema.value);
}
