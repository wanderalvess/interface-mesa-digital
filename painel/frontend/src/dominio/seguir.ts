// Seguir outro aparelho (tarefa H10): textos e regras puras. O servidor é quem recusa escrita de quem segue.
import type { Tela } from "./permissoes";

export interface Operador {
  id: string;
  usuario: string;
  papel: string;
  tela: string;
  canal: number;
}

const TELAS_QUE_SE_SEGUE: ReadonlyArray<string> = ["inicio", "simples", "mixer", "canal", "retornos", "digifx", "media", "pads", "cenas", "eq_saida", "eq_canal", "grupos"];

/** Tela para onde ir ao seguir. Telas pessoais (Sistema, Meu retorno, Medição) não são arrastadas junto. */
export function telaParaSeguir(tela: string): Tela | null {
  return TELAS_QUE_SE_SEGUE.includes(tela) ? (tela as Tela) : null;
}

/** Quem aparece na lista de "seguir": todos menos este aparelho. */
export function seguiveis(lista: Operador[], minhaConexao: string): Operador[] {
  return lista.filter((o) => o.id !== minhaConexao);
}

export function rotuloOperador(o: Pick<Operador, "usuario">): string {
  return o.usuario.trim() || "Aparelho sem nome";
}
