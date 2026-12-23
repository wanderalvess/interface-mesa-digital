// Atalhos de teclado (computador): que tecla faz o quê e para qual canal ir. Sem estado e sem tela aqui.

export type Atalho =
  | { tipo: "tela"; posicao: number }
  | { tipo: "canal"; passo: 1 | -1 }
  | { tipo: "banco"; passo: 1 | -1 }
  | { tipo: "mute" }
  | { tipo: "ajuda" };

/** Quantas telas têm tecla (1 a 9, na ordem do menu). */
export const TELAS_COM_TECLA = 9;

export interface Tecla {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  /** AltGr apertado (no Windows chega como Ctrl + Alt; em vários teclados o "?" sai dele). */
  altGr: boolean;
}

/** O que a tecla faz, ou null. Ctrl, Alt e Windows ficam para o navegador. */
export function atalhoDaTecla(t: Tecla): Atalho | null {
  if (t.key === "?" && (t.altGr || !(t.ctrlKey || t.altKey || t.metaKey))) return { tipo: "ajuda" };
  if (t.ctrlKey || t.altKey || t.metaKey || t.altGr) return null;
  if (t.key === "ArrowLeft" || t.key === "ArrowRight") {
    const passo = t.key === "ArrowRight" ? 1 : -1;
    return { tipo: t.shiftKey ? "banco" : "canal", passo };
  }
  if (t.shiftKey) return null;
  if (/^[1-9]$/.test(t.key)) return { tipo: "tela", posicao: Number(t.key) };
  if (t.key === "m" || t.key === "M") return { tipo: "mute" }; // "M" sem Shift = Caps Lock ligado
  return null;
}

/**
 * Canal para onde a seta vai. `lista` = todos os canais por onde dá para andar; `naTela` = os que aparecem agora.
 * Se o escolhido não está à vista (trocou de banco), a seta começa pelos que estão; se não há canal à vista (aba AUX,
 * DCA…), volta para o escolhido. Nas pontas, para.
 */
export function proximoCanal(lista: readonly number[], naTela: readonly number[], atual: number, passo: 1 | -1): number | undefined {
  if (lista.length === 0) return undefined;
  if (naTela.length > 0 && !naTela.includes(atual)) return passo === 1 ? naTela[0] : naTela[naTela.length - 1];
  const i = lista.indexOf(atual);
  if (i < 0) return lista[0];
  if (naTela.length === 0) return atual;
  return lista[i + passo] ?? atual;
}
