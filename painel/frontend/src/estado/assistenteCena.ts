// Respostas do assistente de cena: ficam neste aparelho até a cena ser salva, para não se perderem ao trocar de tela.
import { signal } from "@preact/signals";
import { normalizarRespostas, respostasVazias, type Respostas } from "../dominio/assistenteCena";

export const CHAVE_ASSISTENTE = "assistente_cena";

function ler(): Respostas | null {
  try {
    return normalizarRespostas(JSON.parse(localStorage.getItem(CHAVE_ASSISTENTE) ?? "null"));
  } catch {
    return null;
  }
}

/** `null` = nenhuma cena começada. */
export const respostas = signal<Respostas | null>(ler());
export const assistenteAberto = signal(false);

export function guardarRespostas(r: Respostas): void {
  respostas.value = r;
  try {
    localStorage.setItem(CHAVE_ASSISTENTE, JSON.stringify(r));
  } catch {
    /* sem armazenamento: vale até fechar o app */
  }
}

export function abrirAssistente(): void {
  if (!respostas.peek()) respostas.value = respostasVazias();
  assistenteAberto.value = true;
}

/** Joga fora as respostas (cena salva ou "Começar de novo"). */
export function esquecerRespostas(): void {
  respostas.value = null;
  try {
    localStorage.removeItem(CHAVE_ASSISTENTE);
  } catch {
    /* nada a apagar */
  }
}

/** Relê do aparelho (usado nos testes). */
export function relerRespostas(): void {
  respostas.value = ler();
}
