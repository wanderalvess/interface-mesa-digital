import { signal } from "@preact/signals";

// "Instalar como aplicativo" (PWA). O navegador só oferece em endereço seguro (https ou
// localhost); pelo IP da rede (http://192.168.x.x) o celular não instala, e a tela explica isso.

interface EventoInstalacao extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let evento: EventoInstalacao | null = null;
/** O navegador deixou instalar (guardou o pedido). */
export const podeInstalar = signal(false);
export const instalado = signal(false);

export function origemSegura(local: Location = window.location): boolean {
  return local.protocol === "https:" || local.hostname === "localhost" || local.hostname === "127.0.0.1";
}

/** Chamar uma vez ao abrir a página. */
export function ouvirInstalacao(janela: Window = window): void {
  janela.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    evento = e as EventoInstalacao;
    podeInstalar.value = true;
  });
  janela.addEventListener("appinstalled", () => {
    evento = null;
    podeInstalar.value = false;
    instalado.value = true;
  });
}

/** Abre a pergunta do navegador. Devolve true se a pessoa aceitou. */
export async function instalar(): Promise<boolean> {
  if (!evento) return false;
  const e = evento;
  evento = null;
  podeInstalar.value = false;
  await e.prompt();
  const { outcome } = await e.userChoice;
  if (outcome === "accepted") instalado.value = true;
  return outcome === "accepted";
}
