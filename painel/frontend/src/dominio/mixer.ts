// Regras do mixer e do canal: bancos de faixas, textos de pan/ganho, quem pode mexer em quê.
import { podeNoCanal, podeNoRetorno, perfilSomenteLeitura, type Permissoes } from "./permissoes";

export const CANAIS = 24;

/** Quantas faixas cabem na tela: PC mostra as 24, tablet 8, celular 6 (M e S empilhados deixam a faixa estreita). */
export function tamanhoBanco(largura: number): number {
  if (largura >= 1151) return 24;
  if (largura >= 700) return 8; // tablet em pé (768) já comporta 8 faixas
  return 6;
}

/** Onde a escolha de "quantos canais ver" vale; cada lugar guarda a sua (quem quer 4 na Detalhada pode querer 24 na Geral). */
export type LugarNoMixer = "detalhada" | "geral" | "deitado";
export type LugarDasFaixas = LugarNoMixer | "retornos" | "meu_retorno";

/**
 * Quantidades que a pessoa pode escolher: só as que deixam a faixa com largura de toque nesta tela e as que fazem diferença
 * para os canais que ela vê (quem só tem 3 canais não escolhe nada).
 */
export function opcoesPorTela(lugar: LugarNoMixer, largura: number, visiveis: number): number[] {
  const cabem = lugar === "detalhada" ? [4, 8] : largura < 700 ? [4, 6] : lugar === "deitado" || largura >= 1000 ? [4, 8, 12, 24] : [4, 8, 12];
  const bastam = cabem.findIndex((n) => n >= visiveis);
  return bastam < 0 ? cabem : cabem.slice(0, bastam + 1);
}

/** A quantidade que vale: a escolhida, se couber aqui; senão a de fábrica (nunca mais que a maior opção). */
export function quantosPorTela(escolhida: number | undefined, deFabrica: number, opcoes: number[]): number {
  if (escolhida !== undefined && opcoes.includes(escolhida)) return escolhida;
  return Math.min(deFabrica, opcoes[opcoes.length - 1] ?? deFabrica);
}

/** Canais que aparecem no mixer: admin e "leitura" (só olha) veem todos; os outros, os liberados. */
export function canaisVisiveis(perms: Permissoes, admin: boolean): number[] {
  const todos = Array.from({ length: CANAIS }, (_, i) => i + 1);
  if (admin || perfilSomenteLeitura(perms, admin)) return todos;
  return todos.filter((c) => podeNoCanal(perms, c));
}

/** Divide os canais visíveis em bancos do tamanho da tela. */
export function bancosDeCanais(visiveis: number[], tamanho: number): number[][] {
  if (tamanho >= CANAIS) return [visiveis];
  const r: number[][] = [];
  for (let i = 0; i < visiveis.length; i += tamanho) r.push(visiveis.slice(i, i + tamanho));
  return r.length ? r : [[]];
}

export function rotuloBanco(lista: number[]): string {
  if (lista.length === 0) return "—";
  return lista.length === 1 ? `${lista[0]}` : `${lista[0]}–${lista[lista.length - 1]}`;
}

/** Pan: 0 = L 100, 100 = centro, 200 = R 100. */
export function panTexto(v: number | undefined): string {
  if (v === undefined) return "—";
  if (v === 100) return "C";
  return v < 100 ? `L ${100 - v}` : `R ${v - 100}`;
}

/** Ganho de entrada do pré (0..63, 1 dB por passo, como no app original). */
export function ganhoEntradaTexto(v: number | undefined): string {
  return v === undefined ? "—" : `${v} dB`;
}

/** Fase: 1 = normal (+), 0 = invertida (−). */
export function faseTexto(v: number | undefined): string {
  if (v === undefined) return "Fase: —";
  return v === 1 ? "Fase: normal (+)" : "Fase: invertida (−)";
}

/** Solo da mesa: 1200 = ligado, 0 = desligado, nos bits 0..14. O bit 15 é a fonte do fone (PHONES: 1 = PRE) no 1.0.3. */
export const SOLO_LIGADO = 1200;
export const soloLigado = (v: number | undefined): boolean => ((v ?? 0) & 0x7fff) > 0;
/** Novo valor do ID de solo para ligar ou desligar, sem apagar o PRE do fone (bit 15). */
export const valorDoSolo = (atual: number | undefined, ligar: boolean): number => ((atual ?? 0) & 0x8000) | (ligar ? SOLO_LIGADO : 0);

/** O que o perfil pode mexer em cada parte da tela do canal (o servidor confere de novo). */
export interface PodeNoCanal {
  ver: boolean;
  volume: boolean;
  preamp: boolean;
  ajustes: boolean;
  eq: boolean;
  dinamica: boolean;
  /** Ver o EQ, o gate e o compressor: todo canal liberado. Mexer continua sendo `eq` e `dinamica`. */
  verEq: boolean;
  verDinamica: boolean;
  master: boolean;
  muteGroups: boolean;
  aux: (k: number) => boolean;
}

export function podeNoCanalTela(perms: Permissoes, admin: boolean, c: number): PodeNoCanal {
  const canal = admin || podeNoCanal(perms, c);
  const cap = (k: keyof Permissoes) => admin || perms[k] === true;
  return {
    ver: canal,
    volume: canal,
    preamp: canal && cap("preamp"),
    ajustes: canal && cap("ajustes_canal"),
    eq: canal && cap("equalizador"),
    dinamica: canal && cap("dinamica"),
    verEq: canal,
    verDinamica: canal,
    master: cap("master"),
    muteGroups: cap("mute_groups"),
    aux: (k) => admin || podeNoRetorno(perms, k),
  };
}

/** Pode abrir a tela cheia do canal? (Leitura só olha: no mixer apenas seleciona.) */
export function podeAbrirCanal(perms: Permissoes, admin: boolean): boolean {
  if (admin) return true;
  if (perfilSomenteLeitura(perms, admin)) return false;
  return perms.canais === "*" || (Array.isArray(perms.canais) && perms.canais.length > 0);
}

/** Campos copiados por "copiar ajustes" (o 48 V nunca é colado: precisa da sequência segura). */
export const CAMPOS_COPIAR = ["ganho", "pan", "fase", "atraso", "gate", "gate_threshold", "compressor", "comp_threshold", "comp_ratio", "comp_attack", "comp_release", "comp_ganho"] as const;
export type CampoCopiar = (typeof CAMPOS_COPIAR)[number];

/** Qual permissão cada campo copiado exige ao colar. */
export function permissaoDoCampo(campo: CampoCopiar | "eq"): "preamp" | "ajustes" | "dinamica" | "eq" {
  if (campo === "ganho" || campo === "fase") return "preamp";
  if (campo === "pan" || campo === "atraso") return "ajustes";
  if (campo === "eq") return "eq";
  return "dinamica";
}
