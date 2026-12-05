import { signal } from "@preact/signals";

/**
 * Modo tela cheia (modo palco): esconde o cabeçalho e deixa só uma barra fina com as telas, a conexão e a cena,
 * para o mixer ocupar o máximo durante o culto ou o show. Também pede ao navegador a tela cheia de verdade;
 * onde isso não existe (celular iPhone, por exemplo), o painel ainda esconde o cabeçalho.
 */
export const telaCheia = signal(false);

function temApi(): boolean {
  return typeof document !== "undefined" && typeof document.documentElement.requestFullscreen === "function";
}

export async function entrarTelaCheia(): Promise<void> {
  telaCheia.value = true;
  try {
    if (temApi() && !document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: "hide" });
  } catch {
    /* o navegador recusou a tela cheia: o painel continua no modo sem cabeçalho */
  }
}

export async function sairTelaCheia(): Promise<void> {
  telaCheia.value = false;
  try {
    if (typeof document !== "undefined" && document.fullscreenElement) await document.exitFullscreen();
  } catch {
    /* já saiu */
  }
}

export function alternarTelaCheia(): Promise<void> {
  return telaCheia.value ? sairTelaCheia() : entrarTelaCheia();
}

/** Esc (ou o gesto do navegador) sai da tela cheia de verdade: o painel acompanha e volta ao normal. */
export function ligarTelaCheia(): () => void {
  const ao = () => {
    if (!document.fullscreenElement && telaCheia.value) telaCheia.value = false;
  };
  document.addEventListener("fullscreenchange", ao);
  return () => document.removeEventListener("fullscreenchange", ao);
}

/**
 * Celular (em pé ou deitado): o cabeçalho e o menu comuns comem metade da tela, então o app usa sozinho o
 * layout de tela cheia (uma barra fina) e o mixer na visão geral, com tudo à mostra.
 */
/** Celular em pé (estreito) ou deitado (baixo). */
export const MEDIA_COMPACTA = "(max-width: 699px), (orientation: landscape) and (max-height: 520px)";
export const telaBaixa = signal(false);

export function ligarTelaBaixa(): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
  const mq = window.matchMedia(MEDIA_COMPACTA);
  const ao = () => (telaBaixa.value = mq.matches);
  ao();
  mq.addEventListener("change", ao);
  return () => mq.removeEventListener("change", ao);
}
