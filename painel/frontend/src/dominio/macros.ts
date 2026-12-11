// Macros: um toque, vários comandos. Aqui só texto e conversões; quem valida de verdade é o servidor.
import { MENOS, faderParaDbTexto, envioParaDbTexto } from "./db";

export type Passo =
  | { tipo: "mute"; canal: number; ligado: boolean }
  | { tipo: "fader"; canal: number; valor: number }
  | { tipo: "envio"; canal: number; aux: number; valor: number }
  | { tipo: "mute_group"; grupo: number; ligado: boolean }
  | { tipo: "silenciar_tudo" }
  | { tipo: "cena"; cena: string };

export interface MacroNova {
  nome: string;
  descricao: string;
  passos: Passo[];
}
export interface Macro extends MacroNova {
  id: string;
  cor?: string;
}
export interface RespostaMacros {
  macros: Macro[];
  desfazer: string | null;
}

export const MAX_PASSOS = 60;

/** dB digitado (−70..+10) para o valor da mesa: 0 dB = 1200, passo de 0,1 dB. */
export function dbParaFader(db: number): number {
  return Math.max(0, Math.min(1300, Math.round(1200 + db * 10)));
}
/** Para envios o teto é 0 dB (1200). */
export function dbParaEnvio(db: number): number {
  return Math.max(0, Math.min(1200, Math.round(1200 + db * 10)));
}
/** Aceita "-10", "−10", "-10,5". Devolve null se não for número. */
export function lerDb(texto: string): number | null {
  const n = Number(texto.trim().replace(MENOS, "-").replace(",", "."));
  return texto.trim() !== "" && Number.isFinite(n) ? n : null;
}

export function descreverPasso(p: Passo, nomeCanal: (n: number) => string, nomeAux: (n: number) => string): string {
  switch (p.tipo) {
    case "mute": return `${p.ligado ? "Mutar" : "Abrir"} ${nomeCanal(p.canal)}`;
    case "fader": return `Fader de ${nomeCanal(p.canal)} em ${faderParaDbTexto(p.valor)}`;
    case "envio": return `Envio de ${nomeCanal(p.canal)} para ${nomeAux(p.aux)} em ${envioParaDbTexto(p.valor)}`;
    case "mute_group": return `${p.ligado ? "Ativar" : "Desativar"} grupo de mute ${p.grupo}`;
    case "silenciar_tudo": return "Silenciar tudo (todos os canais e o mestre)";
    case "cena": return `Carregar a cena "${p.cena}"`;
  }
}

/** A cena é uma só por macro e vem sempre primeiro: os outros passos ajustam por cima dela. */
export function comCenaPrimeiro(passos: Passo[]): Passo[] {
  const cenas = passos.filter((p) => p.tipo === "cena");
  if (cenas.length === 0) return passos;
  return [cenas[cenas.length - 1]!, ...passos.filter((p) => p.tipo !== "cena")];
}

/** Confere antes de enviar; o servidor confere de novo. Devolve a mensagem de erro ou "". */
export function problemaDaMacro(m: MacroNova): string {
  if (!m.nome.trim()) return "Dê um nome à macro.";
  if (m.passos.length === 0) return "Adicione pelo menos um passo.";
  if (m.passos.length > MAX_PASSOS) return `No máximo ${MAX_PASSOS} passos.`;
  return "";
}

/** Modelos prontos (texto nosso). O operador ajusta canais e valores depois de adicionar. */
export const MODELOS: { nome: string; descricao: string; passos: Passo[] }[] = [
  { nome: "Silenciar tudo", descricao: "Muta todos os canais e o mestre de uma vez.", passos: [{ tipo: "silenciar_tudo" }] },
  { nome: "Mutar microfones 1 a 4", descricao: "Para o intervalo ou a oração.", passos: [1, 2, 3, 4].map((canal) => ({ tipo: "mute" as const, canal, ligado: true })) },
  { nome: "Abrir microfones 1 a 4", descricao: "Volta o som dos microfones.", passos: [1, 2, 3, 4].map((canal) => ({ tipo: "mute" as const, canal, ligado: false })) },
];

/** Arquivo de uma macro (para mandar a outro painel). */
export function macroParaJson(m: Macro): string {
  return JSON.stringify({ nome: m.nome, descricao: m.descricao, cor: m.cor, passos: m.passos }, null, 2);
}
export function macroDeJson(texto: string): MacroNova | null {
  try {
    const o = JSON.parse(texto) as Partial<MacroNova>;
    if (typeof o.nome !== "string" || !Array.isArray(o.passos)) return null;
    return { nome: o.nome, descricao: typeof o.descricao === "string" ? o.descricao : "", passos: o.passos as Passo[] };
  } catch {
    return null;
  }
}
