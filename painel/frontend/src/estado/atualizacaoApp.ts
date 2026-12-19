// Atualização do próprio app Android: confere a última release no GitHub e, se for mais nova que a versão instalada,
// oferece baixar e instalar por dentro do app (a ponte nativa AndroidAtualizacao faz o download e abre o instalador).
// Fora do app (navegador, PC) nada disso aparece.
import { signal } from "@preact/signals";

declare global {
  interface Window {
    /** Só existe dentro do app Android (MainActivity). */
    AndroidAtualizacao?: { versao: () => string; instalar: (url: string) => void };
    __atualizacaoEvento?: (tipo: string, dado: string) => void;
  }
}

export const REPOSITORIO = "wanderalvess/interface-mesa-digital";
const URL_ULTIMA = `https://api.github.com/repos/${REPOSITORIO}/releases/latest`;
const CHAVE_DISPENSADA = "atualizacao_app_dispensada";

export interface InfoAtualizacaoApp {
  atual: string;
  ultima: string;
  /** Endereço do .apk da release. */
  apk: string;
  /** Página da release com as novidades. */
  pagina: string;
}

export type FaseAtualizacaoApp = "ocioso" | "baixando" | "permissao" | "instalando" | "erro";

export const atualizacaoApp = signal<InfoAtualizacaoApp | null>(null);
export const faseAtualizacaoApp = signal<FaseAtualizacaoApp>("ocioso");
export const progressoAtualizacaoApp = signal(0);
export const erroAtualizacaoApp = signal("");

export function dentroDoApp(): boolean {
  return typeof window !== "undefined" && !!window.AndroidAtualizacao;
}

/** "v1.16.0" e "1.16" viram [1, 16, 0]; texto que não é versão vira null. */
export function numerosDaVersao(v: string): number[] | null {
  const m = /^v?(\d+(?:\.\d+)*)/.exec(v.trim());
  return m ? m[1]!.split(".").map(Number) : null;
}

/** true quando `candidata` é estritamente mais nova que `atual`. */
export function ehMaisNova(candidata: string, atual: string): boolean {
  const a = numerosDaVersao(candidata);
  const b = numerosDaVersao(atual);
  if (!a || !b) return false;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x > y;
  }
  return false;
}

export function versaoDispensadaApp(): string | null {
  try {
    return localStorage.getItem(CHAVE_DISPENSADA);
  } catch {
    return null;
  }
}

export function dispensarAtualizacaoApp(versao: string): void {
  try {
    localStorage.setItem(CHAVE_DISPENSADA, versao);
  } catch {
    /* sem armazenamento */
  }
  atualizacaoApp.value = atualizacaoApp.value ? { ...atualizacaoApp.value } : null; // redesenha
}

export function deveAvisarApp(info: InfoAtualizacaoApp | null, dispensada: string | null): boolean {
  return Boolean(info && info.ultima !== dispensada);
}

interface ReleaseGitHub {
  tag_name?: string;
  html_url?: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: Array<{ name?: string; browser_download_url?: string }>;
}

export async function conferirAtualizacaoApp(): Promise<InfoAtualizacaoApp | null> {
  if (!dentroDoApp()) return null;
  try {
    const atual = window.AndroidAtualizacao!.versao();
    const r = await fetch(URL_ULTIMA, { headers: { Accept: "application/vnd.github+json" } });
    if (!r.ok) return atualizacaoApp.value;
    const rel = (await r.json()) as ReleaseGitHub;
    const apk = (rel.assets ?? []).find((a) => a.name?.toLowerCase().endsWith(".apk") && a.browser_download_url);
    const ultima = (rel.tag_name ?? "").replace(/^v/, "");
    if (rel.draft || rel.prerelease || !apk || !ultima || !ehMaisNova(ultima, atual)) {
      atualizacaoApp.value = null;
      return null;
    }
    const info = { atual, ultima, apk: apk.browser_download_url!, pagina: rel.html_url ?? "" };
    atualizacaoApp.value = info;
    return info;
  } catch {
    return atualizacaoApp.value; // sem internet: mantém o que já sabia
  }
}

export function instalarAtualizacaoApp(): void {
  const info = atualizacaoApp.value;
  if (!info || !dentroDoApp() || faseAtualizacaoApp.value === "baixando") return;
  erroAtualizacaoApp.value = "";
  progressoAtualizacaoApp.value = 0;
  faseAtualizacaoApp.value = "baixando";
  window.AndroidAtualizacao!.instalar(info.apk);
}

/** A ponte nativa avisa o andamento por aqui. */
if (typeof window !== "undefined") {
  window.__atualizacaoEvento = (tipo, dado) => {
    if (tipo === "progresso") {
      progressoAtualizacaoApp.value = Number(dado) || 0;
    } else if (tipo === "permissao") {
      faseAtualizacaoApp.value = "permissao";
    } else if (tipo === "instalando") {
      faseAtualizacaoApp.value = "instalando";
    } else if (tipo === "erro") {
      erroAtualizacaoApp.value = dado;
      faseAtualizacaoApp.value = "erro";
    }
  };
}
