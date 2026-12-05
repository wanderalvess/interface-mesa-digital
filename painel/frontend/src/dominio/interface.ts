// Modos de console e densidade (tarefa H7). Só texto e valores; o efeito vem do CSS ([data-densidade], [data-modo]).

export type Densidade = "auto" | "compacta" | "toque" | "ampla";
export type ModoConsole = "normal" | "palco" | "analogico";

export const DENSIDADES: ReadonlyArray<{ id: Densidade; rotulo: string; dica: string }> = [
  { id: "auto", rotulo: "Automática", dica: "O painel escolhe pelo tamanho da tela" },
  { id: "compacta", rotulo: "Compacta", dica: "Letras e espaços menores: cabe mais coisa" },
  { id: "toque", rotulo: "Toque", dica: "Botões de pelo menos 44 px, bons para o dedo" },
  { id: "ampla", rotulo: "Ampla", dica: "Letras maiores, mais fáceis de ler de longe" },
];

export const MODOS: ReadonlyArray<{ id: ModoConsole; rotulo: string; dica: string }> = [
  { id: "normal", rotulo: "Normal", dica: "Tudo à mostra: mini EQ, pan, 48 V" },
  { id: "analogico", rotulo: "Analógico", dica: "Só o essencial de cada canal: pan, fader e mute/solo" },
  { id: "palco", rotulo: "Palco", dica: "Faders e botões grandes, sem detalhes para atrapalhar" },
];

export function normalizarDensidade(v: string | null | undefined): Densidade {
  return DENSIDADES.some((d) => d.id === v) ? (v as Densidade) : "auto";
}

export function normalizarModo(v: string | null | undefined): ModoConsole {
  return MODOS.some((m) => m.id === v) ? (v as ModoConsole) : "normal";
}
