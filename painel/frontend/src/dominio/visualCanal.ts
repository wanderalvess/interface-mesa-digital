// Cor e ícone de instrumento por canal (tarefa H9). Só do painel: a mesa não recebe nada disto.

export type IconeId =
  | "voz" | "coro" | "violao" | "guitarra" | "baixo" | "teclado" | "bateria" | "bumbo"
  | "caixa" | "tons" | "pratos" | "percussao" | "di" | "playback" | "sopro" | "outro";

export interface InfoIcone {
  id: IconeId;
  rotulo: string;
  familia: "vozes" | "cordas" | "teclas" | "percussao" | "outros";
}

/** Mesma lista do servidor (`visual_canais.ICONES`). */
export const ICONES: ReadonlyArray<InfoIcone> = [
  { id: "voz", rotulo: "Voz", familia: "vozes" },
  { id: "coro", rotulo: "Coro", familia: "vozes" },
  { id: "violao", rotulo: "Violão", familia: "cordas" },
  { id: "guitarra", rotulo: "Guitarra", familia: "cordas" },
  { id: "baixo", rotulo: "Baixo", familia: "cordas" },
  { id: "teclado", rotulo: "Teclado", familia: "teclas" },
  { id: "bateria", rotulo: "Bateria", familia: "percussao" },
  { id: "bumbo", rotulo: "Bumbo", familia: "percussao" },
  { id: "caixa", rotulo: "Caixa", familia: "percussao" },
  { id: "tons", rotulo: "Tons", familia: "percussao" },
  { id: "pratos", rotulo: "Pratos", familia: "percussao" },
  { id: "percussao", rotulo: "Percussão", familia: "percussao" },
  { id: "di", rotulo: "Linha (DI)", familia: "outros" },
  { id: "playback", rotulo: "Playback", familia: "outros" },
  { id: "sopro", rotulo: "Sopro", familia: "outros" },
  { id: "outro", rotulo: "Outro", familia: "outros" },
];

const COR_DA_FAMILIA: Record<InfoIcone["familia"], string> = {
  vozes: "#f5b83d",
  cordas: "#3da9fc",
  teclas: "#a78bfa",
  percussao: "#ef6a6a",
  outros: "#4cc38a",
};

/** Cores para escolher à mão. */
export const PALETA: ReadonlyArray<string> = ["#f5b83d", "#ef6a6a", "#3da9fc", "#a78bfa", "#4cc38a", "#f07fb8", "#5fd3d3", "#b0b7c3"];

export interface VisualDoCanal {
  icone?: IconeId;
  cor?: string;
}
export type VisualDosCanais = Record<string, VisualDoCanal>;

export function infoDoIcone(id: string | undefined): InfoIcone | undefined {
  return ICONES.find((i) => i.id === id);
}

/** Cor usada no canal: a escolhida, senão a da família do ícone, senão nenhuma. */
export function corDoCanal(v: VisualDoCanal | undefined): string | undefined {
  if (!v) return undefined;
  if (v.cor) return v.cor;
  const info = infoDoIcone(v.icone);
  return info ? COR_DA_FAMILIA[info.familia] : undefined;
}

/** Novo mapa com o visual do canal trocado. Ícone e cor vazios apagam a entrada. */
export function comVisual(mapa: VisualDosCanais, canal: number, novo: VisualDoCanal): VisualDosCanais {
  const resto = { ...mapa };
  const item: VisualDoCanal = {};
  if (novo.icone) item.icone = novo.icone;
  if (novo.cor) item.cor = novo.cor;
  if (item.icone || item.cor) resto[String(canal)] = item;
  else delete resto[String(canal)];
  return resto;
}
