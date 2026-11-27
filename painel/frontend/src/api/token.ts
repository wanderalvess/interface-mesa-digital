// Token de sessão. Usa a mesma chave do front antigo, então quem entra por um continua
// logado no outro enquanto os dois convivem.
const CHAVE = "axios24s_token";

export function lerToken(): string | null {
  try {
    return localStorage.getItem(CHAVE);
  } catch {
    return null;
  }
}

let memoria: string | null = lerToken();

/** Guarda o token; só persiste no aparelho se o usuário pediu para lembrar. */
export function guardarToken(token: string, lembrar: boolean): void {
  memoria = token;
  try {
    if (lembrar) localStorage.setItem(CHAVE, token);
    else localStorage.removeItem(CHAVE);
  } catch {
    /* armazenamento bloqueado: a sessão fica só na memória e no cookie */
  }
}

export function apagarToken(): void {
  memoria = null;
  try {
    localStorage.removeItem(CHAVE);
  } catch {
    /* ignora */
  }
}

/** Token atual (memória primeiro, para funcionar mesmo sem armazenamento). */
export function tokenAtual(): string | null {
  return memoria ?? lerToken();
}
