import { signal } from "@preact/signals";

// Manter a tela acesa enquanto o app está aberto (útil no culto, com o app na mão ou apoiado no suporte).
// Usa a API Screen Wake Lock do navegador/WebView. Não mexe em nenhuma configuração do aparelho.

const CHAVE = "tela_acesa";

type Trava = { release(): Promise<void> };
type NavegadorComTrava = Navigator & { wakeLock?: { request(tipo: "screen"): Promise<Trava> } };

function lerSalvo(): boolean {
  try {
    return localStorage.getItem(CHAVE) === "1";
  } catch {
    return false;
  }
}

export const telaAcesa = signal(lerSalvo());
let trava: Trava | null = null;

export function telaAcesaSuportada(): boolean {
  return typeof navigator !== "undefined" && "wakeLock" in navigator;
}

/** Liga ou desliga. Se o aparelho recusar, volta para desligado (a tela mostra o interruptor apagado). */
export async function mudarTelaAcesa(ligar: boolean): Promise<void> {
  if (!ligar) {
    telaAcesa.value = false;
    try {
      localStorage.setItem(CHAVE, "0");
    } catch {
      /* ignora */
    }
    await trava?.release().catch(() => undefined);
    trava = null;
    return;
  }
  const nav = navigator as NavegadorComTrava;
  if (!nav.wakeLock) {
    telaAcesa.value = false;
    return;
  }
  try {
    await trava?.release().catch(() => undefined);
    trava = await nav.wakeLock.request("screen");
    telaAcesa.value = true;
    try {
      localStorage.setItem(CHAVE, "1");
    } catch {
      /* ignora */
    }
  } catch {
    telaAcesa.value = false;
    trava = null;
  }
}

/** Ao abrir o app: se estava ligado da última vez, liga de novo. */
export function restaurarTelaAcesa(): void {
  if (telaAcesa.value) void mudarTelaAcesa(true);
}
