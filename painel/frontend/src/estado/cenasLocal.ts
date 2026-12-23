// Cenas no app direto (sem o PC): ficam guardadas neste aparelho. Mesmas funções e mesmos formatos do servidor
// (api.cenas, api.salvarCena, api.carregarCena…), para a tela Cenas usar uma fonte ou outra sem diferença.
//
// Diferença de propósito: a cena do app NUNCA mexe em 48 V, Hi-Z, links nem roteamento (as mesmas exclusões das
// "Configurações guardadas"). O arquivo exportado é o mesmo do painel do PC; o que não é seguro é ignorado ao carregar.
import ids from "../api/gerado/ids-protocolo.json";
import parametros from "../api/gerado/parametros-protocolo.json";
import { ErroApi, api } from "../api/rest";
import type { Cena, RespostaCenas } from "../api/tipos";
import { definir } from "./comandos";
import { conexaoAberta } from "./controlador";
import { idRepoe } from "./instantaneos";
import { demoDireto, modoDireto } from "./modoDireto";
import { cenaAtiva, cenas, estadoLido, nomes, valoresLidos } from "./mesa";

export const CHAVE_CENAS = "cenas_app";
export const CHAVE_CENA_ATIVA = "cena_ativa_app";
export const CHAVE_PROTEGIDOS = "cenas_protegidas_app";
export const MAX_CENAS = 100;
/** Faders sobem aos poucos, como no servidor: 15 passos em 3 segundos. */
export const RAMPA_MS = 3000;
export const RAMPA_PASSOS = 15;
export const PAUSA_ENTRE_ESCRITAS_MS = 25;

type Linha = [string, number, number, number, number];
const TABELA = parametros as unknown as Record<string, Linha>;

export interface CenaGuardada {
  nome: string;
  criado_em: string;
  atualizado_em: string;
  meta: string;
  valores: Record<string, number>;
  nomes_canais: Record<string, string>;
}

// ---------- de qual canal é cada parâmetro (para os canais protegidos) ----------
let canalDoId: Map<number, number> | null = null;
function canalDe(id: number): number | undefined {
  if (!canalDoId) {
    canalDoId = new Map();
    for (const lista of Object.values((ids as unknown as { canal: Record<string, unknown> }).canal)) {
      if (Array.isArray(lista)) lista.forEach((pid, i) => typeof pid === "number" && canalDoId!.set(pid, i + 1));
    }
  }
  return canalDoId.get(id);
}

// ---------- guardar ----------
function valida(x: unknown): x is CenaGuardada {
  const c = x as Partial<CenaGuardada> | null;
  if (!c || typeof c !== "object" || typeof c.nome !== "string" || !c.nome.trim()) return false;
  if (!c.valores || typeof c.valores !== "object") return false;
  return Object.entries(c.valores).every(([k, v]) => /^\d+$/.test(k) && typeof v === "number" && Number.isInteger(v));
}

function ler(): CenaGuardada[] {
  try {
    const d = JSON.parse(localStorage.getItem(CHAVE_CENAS) ?? "[]") as unknown;
    return Array.isArray(d) ? d.filter(valida).map((c) => ({ ...c, nomes_canais: c.nomes_canais ?? {}, meta: c.meta ?? "", criado_em: c.criado_em ?? "", atualizado_em: c.atualizado_em ?? "" })) : [];
  } catch {
    return []; // dado estragado não derruba o app
  }
}

function gravar(lista: CenaGuardada[]): void {
  try {
    localStorage.setItem(CHAVE_CENAS, JSON.stringify(lista));
  } catch {
    throw new ErroApi(507, "Não foi possível guardar a cena neste aparelho (sem espaço).");
  }
}

/** Na demonstração, a cena em uso vale só até sair dela: a mesa simulada recomeça do zero e a marca não pode valer para a mesa real. */
let ativaNaDemo = "";
export function esquecerCenaDaDemo(): void {
  ativaNaDemo = "";
}

function lerAtiva(): string {
  if (demoDireto.peek()) return ativaNaDemo;
  try {
    return localStorage.getItem(CHAVE_CENA_ATIVA) ?? "";
  } catch {
    return "";
  }
}
function gravarAtiva(nome: string): void {
  if (demoDireto.peek()) {
    ativaNaDemo = nome;
    return;
  }
  try {
    if (nome) localStorage.setItem(CHAVE_CENA_ATIVA, nome);
    else localStorage.removeItem(CHAVE_CENA_ATIVA);
  } catch {
    /* vale só até fechar o app */
  }
}

function lerProtegidos(): number[] {
  try {
    const d = JSON.parse(localStorage.getItem(CHAVE_PROTEGIDOS) ?? "[]") as unknown;
    return Array.isArray(d) ? [...new Set(d.filter((c): c is number => Number.isInteger(c) && c >= 1 && c <= 24))].sort((a, b) => a - b) : [];
  } catch {
    return [];
  }
}

const igual = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

function resumo(c: CenaGuardada, ativa: string): Cena {
  return { nome: c.nome, meta: c.meta, ativo: c.nome === ativa, criado_em: c.criado_em, atualizado_em: c.atualizado_em };
}

/** "Salva sexta, 18h07 · 6 canais abertos" */
export function metaDaCena(valores: Record<string, number>, quando: Date): string {
  const canal = (ids as unknown as { canal: Record<string, number[]> }).canal;
  let abertos = 0;
  for (let i = 0; i < 24; i++) {
    const mute = valores[String(canal.mute?.[i])];
    const fader = valores[String(canal.fader?.[i])];
    if (mute === 1 && (fader ?? 0) > 0) abertos++;
  }
  const dia = quando.toLocaleDateString("pt-BR", { weekday: "long" }).replace("-feira", "");
  const hora = `${quando.getHours()}h${String(quando.getMinutes()).padStart(2, "0")}`;
  return `Salva ${dia}, ${hora} · ${abertos} ${abertos === 1 ? "canal aberto" : "canais abertos"}`;
}

/** A lista de cenas é a mesma na demonstração e na mesa real (dá para preparar em casa), então a origem fica escrita na cena. */
const comOrigem = (meta: string): string => (demoDireto.peek() ? `${meta} · feita na demonstração` : meta);

/** Atualiza a lista e a cena em uso que as telas mostram. */
function publicar(): RespostaCenas {
  const guardadas = ler();
  const marcada = lerAtiva();
  const ativa = guardadas.some((c) => c.nome === marcada) ? marcada : ""; // pode ter sido excluída ou renomeada na demonstração
  const lista = guardadas.map((c) => resumo(c, ativa));
  cenas.value = lista;
  cenaAtiva.value = ativa;
  return { cena_ativa: ativa, cenas: lista };
}

function exigirMesaLida(): void {
  if (!conexaoAberta()) throw new ErroApi(503, "A mesa está desconectada.");
  if (!estadoLido.peek()) throw new ErroApi(409, "A mesa ainda não foi lida por completo. Espere a conexão e tente de novo.");
}

const esperar = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** O que carregar a cena escreveria agora: só o que é seguro, está na faixa, não é de canal protegido e é diferente do que a mesa tem. */
export function planejarCena(
  valores: Record<string, number>,
  protegidos: number[],
  atuais: Map<number, number>,
): { faders: Array<[number, number, number]>; outros: Array<[number, number]>; preservados: number[] } {
  const presos = new Set(protegidos);
  const preservados = new Set<number>();
  const faders: Array<[number, number, number]> = [];
  const outros: Array<[number, number]> = [];
  for (const [k, v] of Object.entries(valores)) {
    const id = Number(k);
    const l = TABELA[k];
    if (!l || !idRepoe(id) || v < l[1] || v > l[2]) continue;
    const canal = canalDe(id);
    if (canal !== undefined && presos.has(canal)) {
      preservados.add(canal);
      continue;
    }
    const atual = atuais.get(id);
    if (atual === v) continue;
    if (l[0].includes("fader")) faders.push([id, atual ?? 0, v]);
    else outros.push([id, v]);
  }
  return { faders, outros, preservados: [...preservados].sort((a, b) => a - b) };
}

export const cenasLocal = {
  async cenas(): Promise<RespostaCenas> {
    return publicar();
  },

  async protecaoCenas(): Promise<{ canais: number[] }> {
    return { canais: lerProtegidos() };
  },

  async definirProtecaoCenas(canais: number[]): Promise<{ canais: number[] }> {
    const limpos = [...new Set(canais.filter((c) => Number.isInteger(c) && c >= 1 && c <= 24))].sort((a, b) => a - b);
    try {
      localStorage.setItem(CHAVE_PROTEGIDOS, JSON.stringify(limpos));
    } catch {
      throw new ErroApi(507, "Não foi possível guardar a proteção neste aparelho.");
    }
    return { canais: limpos };
  },

  /** Guarda a posição atual da mesa com este nome (regrava se já existe) e a marca como a cena em uso. */
  async salvarCena(nome: string): Promise<unknown> {
    const limpo = nome.trim().slice(0, 60);
    if (!limpo) throw new ErroApi(400, "Nome da cena não pode ser vazio.");
    exigirMesaLida();
    const valores: Record<string, number> = {};
    for (const [id, v] of valoresLidos()) if (idRepoe(id)) valores[String(id)] = v;
    const lista = ler();
    const antiga = lista.find((c) => igual(c.nome, limpo));
    if (!antiga && lista.length >= MAX_CENAS) throw new ErroApi(400, `Limite de ${MAX_CENAS} cenas. Exclua alguma antes.`);
    const agora = new Date();
    const cena: CenaGuardada = {
      nome: antiga?.nome ?? limpo,
      criado_em: antiga?.criado_em || agora.toISOString(),
      atualizado_em: agora.toISOString(),
      meta: comOrigem(metaDaCena(valores, agora)),
      valores,
      nomes_canais: Object.fromEntries(Object.entries(nomes.peek()).filter(([k]) => /^\d{1,2}$/.test(k))),
    };
    gravar(antiga ? lista.map((c) => (c === antiga ? cena : c)) : [...lista, cena]);
    gravarAtiva(cena.nome);
    publicar();
    return { nome: cena.nome, meta: cena.meta, ativo: true };
  },

  /** Aplica a cena: primeiro mutes, envios, EQ e o resto; depois os faders, subindo aos poucos. 48 V nunca muda. */
  async carregarCena(nome: string, confirmar48v = false, rampaMs: number = RAMPA_MS): Promise<{ canais_preservados?: number[] }> {
    exigirMesaLida();
    void confirmar48v; // a cena do app nunca muda o 48 V: não há o que confirmar (o parâmetro existe para igualar ao servidor)
    const cena = ler().find((c) => igual(c.nome, nome));
    if (!cena) throw new ErroApi(404, `Cena '${nome}' não encontrada.`);
    const plano = planejarCena(cena.valores, lerProtegidos(), valoresLidos());
    const cair = (n: number, total: number) => new ErroApi(503, `A mesa caiu no meio: ${n} de ${total} ajustes foram aplicados.`);
    const total = plano.outros.length + plano.faders.length;
    let n = 0;
    for (const [id, v] of plano.outros) {
      if (!conexaoAberta()) throw cair(n, total);
      definir(id, v);
      n++;
      if (rampaMs > 0) await esperar(PAUSA_ENTRE_ESCRITAS_MS);
    }
    const passos = rampaMs > 0 ? RAMPA_PASSOS : 1;
    for (let i = 1; i <= passos; i++) {
      if (!conexaoAberta()) throw cair(n, total);
      for (const [id, de, para] of plano.faders) definir(id, Math.round(de + ((para - de) * i) / passos));
      if (i < passos) await esperar(rampaMs / passos);
    }
    gravarAtiva(cena.nome);
    publicar();
    return { canais_preservados: plano.preservados };
  },

  async renomearCena(nome: string, novoNome: string): Promise<unknown> {
    const novo = novoNome.trim().slice(0, 60);
    if (!novo) throw new ErroApi(400, "Novo nome inválido.");
    const lista = ler();
    const cena = lista.find((c) => igual(c.nome, nome));
    if (!cena) throw new ErroApi(404, `Cena '${nome}' não encontrada.`);
    if (lista.some((c) => c !== cena && igual(c.nome, novo))) throw new ErroApi(400, `Já existe uma cena chamada "${novo}".`);
    const eraAtiva = lerAtiva() === cena.nome;
    gravar(lista.map((c) => (c === cena ? { ...c, nome: novo } : c)));
    if (eraAtiva) gravarAtiva(novo);
    publicar();
    return { sucesso: true, nome: novo };
  },

  async excluirCena(nome: string): Promise<unknown> {
    const lista = ler();
    const restantes = lista.filter((c) => !igual(c.nome, nome));
    if (restantes.length === lista.length) throw new ErroApi(404, `Cena '${nome}' não encontrada.`);
    gravar(restantes);
    if (igual(lerAtiva(), nome)) gravarAtiva("");
    publicar();
    return { sucesso: true, nome };
  },

  async exportarCena(nome: string): Promise<{ tipo: string; nome: string; valores: Record<string, number>; nomes_canais: Record<string, string> }> {
    const cena = ler().find((c) => igual(c.nome, nome));
    if (!cena) throw new ErroApi(404, `Cena '${nome}' não encontrada.`);
    return { tipo: "cena-mesa-axios24s", nome: cena.nome, valores: cena.valores, nomes_canais: cena.nomes_canais };
  },

  /** Guarda uma cena vinda de arquivo. Não mexe na mesa nem troca a cena em uso. */
  async importarCena(arq: { nome: string; valores: Record<string, number>; nomes_canais: Record<string, string>; substituir: boolean; doAssistente?: boolean }): Promise<{ nome: string; ajustes: number; descartados: number }> {
    const nome = arq.nome.trim().slice(0, 60);
    if (!nome) throw new ErroApi(400, "A cena do arquivo não tem nome.");
    const valores: Record<string, number> = {};
    let descartados = 0;
    for (const [k, v] of Object.entries(arq.valores)) {
      const l = TABELA[k];
      if (l && Number.isInteger(v) && v >= l[1] && v <= l[2]) valores[k] = v;
      else descartados++;
    }
    if (Object.keys(valores).length === 0) throw new ErroApi(400, "Este arquivo não tem nenhum ajuste que este app reconheça.");
    const lista = ler();
    const antiga = lista.find((c) => igual(c.nome, nome));
    if (antiga && !arq.substituir) throw new ErroApi(409, `Já existe uma cena chamada '${nome}'.`);
    if (!antiga && lista.length >= MAX_CENAS) throw new ErroApi(400, `Limite de ${MAX_CENAS} cenas. Exclua alguma antes.`);
    const agora = new Date();
    const cena: CenaGuardada = { nome, criado_em: antiga?.criado_em || agora.toISOString(), atualizado_em: agora.toISOString(), meta: comOrigem(metaDaCena(valores, agora).replace("Salva", arq.doAssistente ? "Criada" : "Importada")), valores, nomes_canais: arq.nomes_canais ?? {} };
    gravar(antiga ? lista.map((c) => (c === antiga ? cena : c)) : [...lista, cena]);
    publicar();
    return { nome, ajustes: Object.keys(valores).length, descartados };
  },

  /** Para o backup do app: tudo o que está guardado, e a volta. */
  tudo(): CenaGuardada[] {
    return ler();
  },
  repor(lista: unknown, substituir: boolean): number {
    const novas = Array.isArray(lista) ? lista.filter(valida) : [];
    const atuais = substituir ? [] : ler();
    const juntas = [...atuais];
    let n = 0;
    for (const c of novas) {
      if (juntas.some((x) => igual(x.nome, c.nome))) continue;
      juntas.push({ ...c, nomes_canais: c.nomes_canais ?? {}, meta: c.meta ?? "", criado_em: c.criado_em ?? "", atualizado_em: c.atualizado_em ?? "" });
      n++;
    }
    gravar(juntas.slice(0, MAX_CENAS));
    publicar();
    return n;
  },
};

/** De onde vêm as cenas: do servidor do PC ou, no app direto, deste aparelho. */
export const fonteCenas = () => (modoDireto.peek() ? cenasLocal : api);
