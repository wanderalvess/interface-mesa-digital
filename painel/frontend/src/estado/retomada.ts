import { estadoWs, tentarAgora } from "./controlador";
import { modoDireto } from "./modoDireto";
import { usuario } from "./sessao";

/** Fora da frente por mais que isto, a conexão "aberta" não é confiável. */
export const TEMPO_PARADO_MS = 5000;

/**
 * Ao bloquear a tela ou trocar de aplicativo, o celular (o iPhone sempre) congela a página e derruba a conexão, às vezes sem
 * avisar: ao voltar, a tela parecia conectada e parada, ou esperava até 10 s pela próxima tentativa. Aqui a volta reconecta na hora.
 */
export function ligarRetomada(): () => void {
  let saiuEm: number | null = null;
  const toque = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;

  const voltar = (congelada: boolean) => {
    const parado = saiuEm === null ? 0 : Date.now() - saiuEm;
    saiuEm = null;
    if (!usuario.peek() || modoDireto.peek()) return;
    const estado = estadoWs.peek();
    if (estado === "parado") return;
    // No computador, trocar de aba não derruba a conexão: só refaz a que já caiu.
    if (estado === "reconectando" || congelada || (toque() && parado >= TEMPO_PARADO_MS)) tentarAgora();
  };
  const aoMudar = () => {
    if (document.visibilityState === "hidden") saiuEm = Date.now();
    else voltar(false);
  };
  const aoMostrar = (e: PageTransitionEvent) => {
    if (e.persisted) voltar(true); // página devolvida da memória pelo botão Voltar
  };
  document.addEventListener("visibilitychange", aoMudar);
  window.addEventListener("pageshow", aoMostrar);
  return () => {
    document.removeEventListener("visibilitychange", aoMudar);
    window.removeEventListener("pageshow", aoMostrar);
  };
}
