// Presets de canal: textos para a tela e o arquivo de exportar/importar.
// A conversão para valores da mesa e as faixas ficam no servidor (painel/servidor/presets.py).
import type { AjustesCanal, Preset, PresetNovo } from "../api/tipos";
import { MENOS } from "./db";

export const TIPO_ARQUIVO = "preset-canal-axios24s";
export const VERSAO_ARQUIVO = 1;

const ptBr = (n: number, casas: number): string => n.toFixed(casas).replace(".", ",");
const comSinal = (db: number): string => (db === 0 ? "0 dB" : `${db > 0 ? "+" : MENOS}${ptBr(Math.abs(db), 1)} dB`);

export function textoFrequencia(hz: number): string {
  if (hz < 1000) return `${Math.round(hz)} Hz`;
  const k = hz / 1000;
  return `${Number.isInteger(k) ? k : ptBr(k, 1)} kHz`;
}

/** Linhas curtas que explicam o que o preset faz, para quem não é técnico de som. */
export function resumoPreset(a: AjustesCanal): string[] {
  const bandas = a.eq.filter((b) => b.ganho_db !== 0).map((b) => `${textoFrequencia(b.freq_hz)} ${comSinal(b.ganho_db)}`);
  const linhas = [bandas.length ? `EQ: ${bandas.join(" · ")}` : "EQ: reto (nenhuma banda mexida)"];
  const c = a.compressor;
  if (c.ligado) {
    const ratio = c.ratio_infinito ? "∞" : ptBr(c.ratio, Number.isInteger(c.ratio) ? 0 : 1);
    linhas.push(`Compressor: ${ratio}:1 a partir de ${comSinal(c.threshold_db)}${c.ganho_db ? `, ganho ${comSinal(c.ganho_db)}` : ""}`);
  } else {
    linhas.push("Compressor: desligado");
  }
  linhas.push(a.gate.ligado ? `Gate: corta o que ficar abaixo de ${comSinal(a.gate.threshold_db)}` : "Gate: desligado");
  if (a.corta_graves_sugerido_hz) {
    linhas.push(`Corta-graves: ajuste em ${textoFrequencia(a.corta_graves_sugerido_hz)} na aba HP do EQ do canal (o preset não mexe nele)`);
  }
  return linhas;
}

export type ParteDoPreset = "tudo" | "eq" | "dinamica";

export const PARTES_DO_PRESET: ReadonlyArray<{ id: ParteDoPreset; rotulo: string }> = [
  { id: "tudo", rotulo: "Tudo" },
  { id: "eq", rotulo: "Só o EQ" },
  { id: "dinamica", rotulo: "Só gate e compressor" },
];

/** Ajustes a escrever ao aplicar só uma parte do preset: o resto fica como o canal está agora. */
export function mesclarAjustes(atual: AjustesCanal, preset: AjustesCanal, parte: ParteDoPreset): AjustesCanal {
  if (parte === "tudo") return preset;
  if (parte === "eq") return { ...atual, eq: preset.eq };
  return { ...atual, gate: preset.gate, compressor: preset.compressor };
}

/** Filtro da busca: nome, categoria ou descrição, sem acento e sem diferenciar maiúsculas. */
export function combinaComBusca(p: Pick<Preset, "nome" | "categoria" | "descricao">, busca: string): boolean {
  const limpo = (t: string) => t.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const alvo = limpo(busca.trim());
  if (!alvo) return true;
  return limpo(`${p.nome} ${p.categoria} ${p.descricao ?? ""}`).includes(alvo);
}

/** Categorias na ordem em que aparecem (a lista de fábrica já vem ordenada). */
export function agruparPorCategoria(lista: Preset[]): Array<[string, Preset[]]> {
  const grupos = new Map<string, Preset[]>();
  for (const p of lista) {
    const g = grupos.get(p.categoria) ?? [];
    g.push(p);
    grupos.set(p.categoria, g);
  }
  return [...grupos.entries()];
}

export function nomeDoArquivo(p: Pick<Preset, "nome">): string {
  const base = p.nome
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `preset-${base || "canal"}.json`;
}

/** Conteúdo do arquivo de exportação (para mandar por WhatsApp, guardar no pendrive…). */
export function paraArquivo(p: Preset): string {
  const corpo = { tipo: TIPO_ARQUIVO, versao: VERSAO_ARQUIVO, nome: p.nome, categoria: p.categoria, descricao: p.descricao, ajustes: p.ajustes };
  return JSON.stringify(corpo, null, 2);
}

/** Lê um arquivo exportado. A validação de faixas é do servidor; aqui só confere o formato. */
export function lerArquivo(texto: string): PresetNovo {
  let dados: unknown;
  try {
    dados = JSON.parse(texto);
  } catch {
    throw new Error("Esse arquivo não é um preset (não é um JSON válido).");
  }
  const d = dados as Partial<PresetNovo> & { tipo?: string };
  if (!d || typeof d !== "object" || d.tipo !== TIPO_ARQUIVO) {
    throw new Error("Esse arquivo não é um preset de canal deste painel.");
  }
  if (typeof d.nome !== "string" || !d.nome.trim() || !d.ajustes || !Array.isArray(d.ajustes.eq)) {
    throw new Error("O arquivo de preset está incompleto.");
  }
  return {
    nome: d.nome.trim().slice(0, 40),
    categoria: typeof d.categoria === "string" && d.categoria.trim() ? d.categoria.trim().slice(0, 30) : "Meus",
    descricao: typeof d.descricao === "string" ? d.descricao.slice(0, 200) : "",
    ajustes: d.ajustes,
  };
}
