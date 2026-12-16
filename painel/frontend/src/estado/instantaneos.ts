// "Configurações guardadas": uma foto de tudo o que o app leu da mesa (faders, mutes, EQ, dinâmica, envios, GEQ…),
// guardada neste aparelho e/ou em arquivo, para repor depois ou levar a outro aparelho. Nunca guarda nem repõe
// 48 V, Hi-Z, roteamento (origem), links nem o que é só leitura: esses mudam o caminho do sinal ou têm risco.
import parametros from "../api/gerado/parametros-protocolo.json";
import { definir } from "./comandos";
import { conexaoAberta } from "./controlador";
import { valoresLidos } from "./mesa";

export const CHAVE_INSTANTANEOS = "instantaneos_meus";
export const MAX_INSTANTANEOS = 30;
export const PAUSA_ENTRE_ESCRITAS_MS = 25;
const TIPOS_FORA = new Set(["48v", "hiz", "link", "origem", "status", "trava", "modo", "roteamento"]);

type Linha = [string, number, number, number, number];
const TABELA = parametros as unknown as Record<string, Linha>;

export interface Instantaneo {
  id: string;
  nome: string;
  criado: number;
  /** id da mesa -> valor */
  valores: Record<string, number>;
}

/** Só IDs que podem ser repostos com segurança. */
export function idRepoe(id: number): boolean {
  const l = TABELA[String(id)];
  return !!l && l[3] === 0 && !TIPOS_FORA.has(l[0]);
}

export function tirarFoto(nome: string, agora: number = Date.now()): Instantaneo {
  const valores: Record<string, number> = {};
  for (const [id, v] of valoresLidos()) if (idRepoe(id)) valores[String(id)] = v;
  return { id: `i-${agora.toString(36)}`, nome: nome.trim().slice(0, 40), criado: agora, valores };
}

export function instantaneoValido(x: unknown): x is Instantaneo {
  const i = x as Partial<Instantaneo> | null;
  if (!i || typeof i !== "object" || typeof i.id !== "string" || typeof i.nome !== "string" || typeof i.criado !== "number") return false;
  const v = i.valores;
  if (!v || typeof v !== "object") return false;
  return Object.entries(v).every(([k, n]) => /^\d+$/.test(k) && typeof n === "number" && Number.isFinite(n));
}

export function listar(): Instantaneo[] {
  try {
    const d = JSON.parse(localStorage.getItem(CHAVE_INSTANTANEOS) ?? "[]") as unknown;
    return Array.isArray(d) ? d.filter(instantaneoValido) : [];
  } catch {
    return [];
  }
}

function gravar(lista: Instantaneo[]): void {
  localStorage.setItem(CHAVE_INSTANTANEOS, JSON.stringify(lista));
}

export function guardar(i: Instantaneo): void {
  if (!i.nome) throw new Error("Dê um nome à configuração.");
  if (Object.keys(i.valores).length === 0) throw new Error("A mesa ainda não foi lida: nada para guardar.");
  const lista = listar().filter((x) => x.nome.toLowerCase() !== i.nome.toLowerCase());
  if (lista.length >= MAX_INSTANTANEOS) throw new Error(`Limite de ${MAX_INSTANTANEOS} configurações. Apague alguma antes.`);
  gravar([i, ...lista]);
}

export function apagar(id: string): void {
  gravar(listar().filter((x) => x.id !== id));
}

export function paraArquivo(i: Instantaneo): string {
  return JSON.stringify({ tipo: "mesa-instantaneo", versao: 1, ...i }, null, 1);
}

/** Lê o arquivo exportado. Lança erro se não for uma configuração guardada. */
export function deArquivo(texto: string): Instantaneo {
  let d: unknown;
  try {
    d = JSON.parse(texto);
  } catch {
    throw new Error("O arquivo não é uma configuração guardada.");
  }
  const x = d as { tipo?: string } & Partial<Instantaneo>;
  if (x?.tipo !== "mesa-instantaneo" || !instantaneoValido(x)) throw new Error("O arquivo não é uma configuração guardada.");
  return { id: `i-${Date.now().toString(36)}`, nome: x.nome as string, criado: x.criado as number, valores: x.valores as Record<string, number> };
}

/** Quantos valores `aplicar` escreveria (só os que mudam e que são seguros). */
export function contarMudancas(i: Instantaneo, atuais: Map<number, number> = valoresLidos()): number {
  return planejar(i, atuais).length;
}

function planejar(i: Instantaneo, atuais: Map<number, number>): Array<[number, number]> {
  const saida: Array<[number, number]> = [];
  for (const [k, v] of Object.entries(i.valores)) {
    const id = Number(k);
    const l = TABELA[k];
    if (!idRepoe(id) || !l) continue;
    if (v < l[1] || v > l[2]) continue; // fora da faixa conhecida: não escreve
    if (atuais.get(id) === v) continue;
    saida.push([id, v]);
  }
  return saida;
}

/** Repõe a configuração, um valor por vez. Devolve a foto de antes (para Desfazer). */
export async function aplicar(i: Instantaneo, aoProgresso?: (feitos: number, total: number) => void): Promise<{ escritos: number; anterior: Instantaneo }> {
  if (!conexaoAberta()) throw new Error("A mesa está desconectada.");
  const anterior = tirarFoto("Antes de repor", Date.now());
  const lista = planejar(i, valoresLidos());
  let n = 0;
  for (const [id, v] of lista) {
    if (!conexaoAberta()) throw new Error(`A mesa caiu no meio: ${n} de ${lista.length} valores foram repostos.`);
    definir(id, v);
    n++;
    aoProgresso?.(n, lista.length);
    if (n < lista.length) await new Promise<void>((r) => setTimeout(r, PAUSA_ENTRE_ESCRITAS_MS));
  }
  return { escritos: n, anterior };
}
