// Estado do player/gravador deduzido dos comandos de mídia. A mesa ainda não informa se está
// tocando ou gravando (códigos sem calibração): a tela mostra o que o painel mandou.

export type ModoMidia = "player" | "gravador" | "bluetooth" | "coax";

/** Valor escrito no parâmetro MEDIA_MODO da mesa (0 = player USB, 1 = gravador, 2 = bluetooth, 3 = coax). */
export const INDICE_MODO: Record<ModoMidia, number> = { player: 0, gravador: 1, bluetooth: 2, coax: 3 };

export const MODOS: ReadonlyArray<{ id: ModoMidia; rotulo: string }> = [
  { id: "player", rotulo: "Player USB" },
  { id: "gravador", rotulo: "Gravador estéreo" },
  { id: "bluetooth", rotulo: "Bluetooth" },
  { id: "coax", rotulo: "Coaxial S/PDIF" },
];

export interface EstadoMidia {
  tocando: boolean;
  gravando: boolean;
  segundos: number;
  loop: boolean;
}

export const MIDIA_INICIAL: EstadoMidia = { tocando: false, gravando: false, segundos: 0, loop: false };

/** Atualiza o estado quando a mesa executa um comando (o servidor avisa todos os aparelhos). */
export function aplicarComandoMidia(e: EstadoMidia, comando: string): EstadoMidia {
  switch (comando) {
    case "play_pause":
      return { ...e, tocando: !e.tocando };
    case "loop":
      return { ...e, loop: !e.loop };
    case "gravar_iniciar":
      return { ...e, gravando: true, segundos: 0 };
    case "gravar_parar":
      return { ...e, gravando: false, segundos: 0 };
    default:
      return e;
  }
}

/** 3725 → "01:02:05". */
export function formatarCronometro(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
}

export function modoDoValor(valor: number | undefined): ModoMidia | null {
  const achado = (Object.entries(INDICE_MODO) as Array<[ModoMidia, number]>).find(([, i]) => i === valor);
  return achado ? achado[0] : null;
}
