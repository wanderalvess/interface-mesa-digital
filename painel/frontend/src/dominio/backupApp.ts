// Backup do app direto: tudo o que fica guardado neste aparelho, num arquivo só, para levar a outro aparelho
// ou guardar fora dele. Nunca leva perfis, PINs, sessão nem o registro de alterações.

export const TIPO_BACKUP_APP = "backup-app-mesa-axios24s";

export interface GrupoDoBackup {
  id: string;
  rotulo: string;
  descricao: string;
  /** Chaves do armazenamento do aparelho que entram neste grupo. */
  chaves: string[];
}

export const GRUPOS: ReadonlyArray<GrupoDoBackup> = [
  { id: "cenas", rotulo: "Cenas e canais protegidos", descricao: "As cenas guardadas e quais canais têm cadeado.", chaves: ["cenas_app", "cenas_protegidas_app"] },
  { id: "macros", rotulo: "Macros", descricao: "Os botões de um toque.", chaves: ["macros_app"] },
  { id: "presets", rotulo: "Presets de canal", descricao: "Os presets que você salvou (os de fábrica já vêm no app).", chaves: ["presets_meus"] },
  { id: "nomes", rotulo: "Nomes, cores e ícones", descricao: "Nomes dos canais e dos retornos, cor e ícone de cada canal.", chaves: ["nomes_mesa_direta", "visual_canais_app_direto"] },
  { id: "guardadas", rotulo: "Configurações guardadas da mesa", descricao: "As fotos completas da mesa (Configurações > Mesa).", chaves: ["instantaneos_meus"] },
  { id: "aparencia", rotulo: "Visões do mixer e aparência", descricao: "Visões personalizadas, tema, modo do mixer, tamanho dos elementos e trava do canal mutado.", chaves: ["mixer_visoes", "tema_painel", "interface_modo", "interface_densidade", "interface_travar_mutado"] },
];

const TODAS = new Set(GRUPOS.flatMap((g) => g.chaves));

export interface ArquivoDeBackup {
  tipo: typeof TIPO_BACKUP_APP;
  versao: 1;
  criado: number;
  app: string;
  /** chave do armazenamento -> texto guardado (do jeito que estava) */
  itens: Record<string, string>;
}

type Armazem = Pick<Storage, "getItem" | "setItem">;

export function montarBackup(armazem: Armazem, versaoDoApp: string, agora: number = Date.now()): ArquivoDeBackup {
  const itens: Record<string, string> = {};
  for (const chave of TODAS) {
    const v = armazem.getItem(chave);
    if (v !== null && v !== "") itens[chave] = v;
  }
  return { tipo: TIPO_BACKUP_APP, versao: 1, criado: agora, app: versaoDoApp, itens };
}

/** Lê o arquivo. Devolve null se não for um backup do app. Chaves que não são do backup (PIN, sessão…) são descartadas. */
export function lerBackup(texto: string): ArquivoDeBackup | null {
  try {
    const o = JSON.parse(texto) as Partial<ArquivoDeBackup> | null;
    if (!o || o.tipo !== TIPO_BACKUP_APP || !o.itens || typeof o.itens !== "object") return null;
    const itens: Record<string, string> = {};
    for (const [k, v] of Object.entries(o.itens)) if (TODAS.has(k) && typeof v === "string" && v.length < 5_000_000) itens[k] = v;
    return { tipo: TIPO_BACKUP_APP, versao: 1, criado: typeof o.criado === "number" ? o.criado : 0, app: typeof o.app === "string" ? o.app : "", itens };
  } catch {
    return null;
  }
}

const json = (t: string | null): unknown => {
  try {
    return t === null ? undefined : JSON.parse(t);
  } catch {
    return undefined;
  }
};

/** Quantas coisas há num valor guardado (itens de uma lista, chaves de um objeto, 1 para um texto solto). */
export function contar(texto: string | null | undefined): number {
  if (texto === null || texto === undefined || texto === "") return 0;
  const v = json(texto);
  if (Array.isArray(v)) return v.length;
  if (v && typeof v === "object") return Object.keys(v).length;
  return 1;
}

/** Quantos itens de cada grupo o arquivo traz (grupos vazios ficam de fora). */
export function resumoDoBackup(b: ArquivoDeBackup): Array<{ grupo: GrupoDoBackup; quantos: number }> {
  return GRUPOS.map((grupo) => ({ grupo, quantos: grupo.chaves.reduce((n, c) => n + contar(b.itens[c]), 0) })).filter((x) => x.quantos > 0);
}

const nomeDe = (x: unknown): string => (x && typeof x === "object" && typeof (x as { nome?: unknown }).nome === "string" ? (x as { nome: string }).nome.trim().toLowerCase() : "");

/** Junta o valor do arquivo com o que já existe: o que já está no aparelho fica; entra só o que falta. */
export function juntar(atual: string | null, doArquivo: string): string {
  const a = json(atual);
  const b = json(doArquivo);
  if (atual === null || atual === "") return doArquivo;
  if (Array.isArray(a) && Array.isArray(b)) {
    const nomes = new Set(a.map(nomeDe).filter(Boolean));
    const simples = new Set(a.filter((x) => typeof x !== "object"));
    const novos = b.filter((x) => (typeof x === "object" && x !== null ? !nomes.has(nomeDe(x)) : !simples.has(x)));
    return JSON.stringify([...a, ...novos]);
  }
  if (a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(a) && !Array.isArray(b)) {
    return JSON.stringify({ ...(b as object), ...(a as object) });
  }
  return atual ?? doArquivo; // texto solto (tema, modo): quem já escolheu fica com o seu
}

/** Grava no aparelho os grupos escolhidos. Devolve quantas chaves mudaram. */
export function restaurarBackup(b: ArquivoDeBackup, idsDosGrupos: string[], modo: "juntar" | "substituir", armazem: Armazem): number {
  let mudou = 0;
  for (const grupo of GRUPOS) {
    if (!idsDosGrupos.includes(grupo.id)) continue;
    for (const chave of grupo.chaves) {
      const novo = b.itens[chave];
      if (novo === undefined) continue;
      const atual = armazem.getItem(chave);
      const final = modo === "substituir" ? novo : juntar(atual, novo);
      if (final !== atual) {
        armazem.setItem(chave, final);
        mudou++;
      }
    }
  }
  return mudou;
}

export function nomeDoArquivoDeBackup(agora: number = Date.now()): string {
  const d = new Date(agora);
  const dois = (n: number) => String(n).padStart(2, "0");
  return `backup-mesa-app-${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}.json`;
}
