// Retornos (AUX) e "Meu retorno": quem vê qual AUX, bancos de canais e textos do compressor do AUX.
import { MENOS, compGanhoParaDb, compRatioParaTexto, compThresholdParaDb } from "./db";
import { podeNoRetorno, type Permissoes } from "./permissoes";

export const TOTAL_AUX = 8;
export const CANAIS = 24;
export const SOLO_LIGADO = 1200;

export type Banco = "1" | "2" | "3" | "todos";
export const BANCOS: ReadonlyArray<{ id: Banco; rotulo: string }> = [
  { id: "1", rotulo: "1–8" },
  { id: "2", rotulo: "9–16" },
  { id: "3", rotulo: "17–24" },
  { id: "todos", rotulo: "Todos" },
];

/** Canais do banco escolhido. */
export function canaisDoBanco(banco: Banco): number[] {
  const [de, ate] = banco === "1" ? [1, 8] : banco === "2" ? [9, 16] : banco === "3" ? [17, 24] : [1, CANAIS];
  return Array.from({ length: ate - de + 1 }, (_, i) => de + i);
}

/** AUX que o perfil pode ajustar (admin: todos). */
export function auxPermitidos(perms: Permissoes, admin: boolean): number[] {
  const todos = Array.from({ length: TOTAL_AUX }, (_, i) => i + 1);
  return admin ? todos : todos.filter((k) => podeNoRetorno(perms, k));
}

/** O músico (e telas estreitas) começam com fader deitado; a escolha fica salva no aparelho. */
export function retornoDeitadoPadrao(papel: string | undefined, largura: number): boolean {
  return papel === "musico" || largura < 700;
}

/** Mute da mesa é invertido: 0 = mutado. */
export function textoMuteAux(valor: number | undefined): string {
  if (valor === undefined) return "Mute: —";
  return valor === 0 ? "Mutado" : "Mutar";
}

export function textoSolo(valor: number | undefined): string {
  if (valor === undefined) return "Solo: —";
  return (valor & 0x7fff) === SOLO_LIGADO ? "Solo: ligado" : "Solo: desligado";
}

const ptBr = (n: number, casas: number): string => n.toFixed(casas).replace(".", ",");
const comSinal = (db: number): string => (db === 0 ? "0,0 dB" : `${db > 0 ? "+" : MENOS}${ptBr(Math.abs(db), 1)} dB`);

export const textoMs = (v: number): string => `${ptBr(v / 10, 1)} ms`;
export const textoRatio = (v: number): string => compRatioParaTexto(v);
export const textoThreshold = (v: number): string => comSinal(compThresholdParaDb(v));
export const textoGanhoComp = (v: number): string => comSinal(compGanhoParaDb(v));
export const textoLigado = (v: number | undefined): string => (v === undefined ? "—" : v === 1 ? "ligado" : "desligado");
