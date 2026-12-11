// Macros no app direto (sem o PC): guardadas neste aparelho, com as mesmas funções do servidor (api.macros…).
// Mesmas regras: um passo que o perfil não pode cancela a macro inteira antes de a mesa receber qualquer comando;
// o valor de antes fica guardado para o Desfazer (um nível); fader sobe em rampa; não existe passo de 48 V nem de ganho.
import { ErroApi, api } from "../api/rest";
import { ID_MASTER, idCanal, idEnvioAux, idMuteGroup } from "../dominio/ids";
import { comCenaPrimeiro, type Macro, type MacroNova, type Passo, type RespostaMacros, MAX_PASSOS } from "../dominio/macros";
import { podeNoCanal, podeNoRetorno } from "../dominio/permissoes";
import { cenasLocal, planejarCena } from "./cenasLocal";
import { definir } from "./comandos";
import { conexaoAberta } from "./controlador";
import { estadoLido, valoresLidos } from "./mesa";
import { modoDireto } from "./modoDireto";
import { admin, permissoes } from "./sessao";

export const CHAVE_MACROS = "macros_app";
export const MAX_MACROS = 100;
const MUTADO = 0;
const ABERTO = 1;
const RAMPA_PASSOS = 10;
const RAMPA_MS = 500;

interface Desfazer {
  macro_id: string;
  nome: string;
  valores: Array<[number, number]>;
}
let ultimoDesfazer: Desfazer | null = null;

const esperar = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const inteiroEntre = (v: unknown, min: number, max: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;

/** Confere o formato do passo (arquivo importado ou dado guardado estragado). */
export function passoValido(p: unknown): p is Passo {
  const x = p as { tipo?: string; canal?: unknown; aux?: unknown; grupo?: unknown; ligado?: unknown; valor?: unknown; cena?: unknown } | null;
  if (!x || typeof x !== "object") return false;
  switch (x.tipo) {
    case "mute": return inteiroEntre(x.canal, 1, 24) && typeof x.ligado === "boolean";
    case "fader": return inteiroEntre(x.canal, 1, 24) && inteiroEntre(x.valor, 0, 1300);
    case "envio": return inteiroEntre(x.canal, 1, 24) && inteiroEntre(x.aux, 1, 8) && inteiroEntre(x.valor, 0, 1200);
    case "mute_group": return inteiroEntre(x.grupo, 1, 4) && typeof x.ligado === "boolean";
    case "silenciar_tudo": return true;
    case "cena": return typeof x.cena === "string" && x.cena.trim() !== "";
    default: return false;
  }
}

function conferir(m: MacroNova): MacroNova {
  const nome = (m.nome ?? "").trim().slice(0, 40);
  if (!nome) throw new ErroApi(400, "Dê um nome à macro.");
  if (!Array.isArray(m.passos) || m.passos.length === 0) throw new ErroApi(400, "Adicione pelo menos um passo.");
  if (m.passos.length > MAX_PASSOS) throw new ErroApi(400, `No máximo ${MAX_PASSOS} passos.`);
  if (!m.passos.every(passoValido)) throw new ErroApi(400, "A macro tem um passo inválido (canal, retorno, grupo ou valor fora da faixa).");
  return { nome, descricao: (m.descricao ?? "").trim().slice(0, 200), passos: comCenaPrimeiro(m.passos) };
}

function ler(): Macro[] {
  try {
    const d = JSON.parse(localStorage.getItem(CHAVE_MACROS) ?? "[]") as unknown;
    return Array.isArray(d)
      ? d.filter((m): m is Macro => !!m && typeof m.id === "string" && typeof m.nome === "string" && Array.isArray(m.passos) && m.passos.every(passoValido))
      : [];
  } catch {
    return [];
  }
}
function gravar(lista: Macro[]): void {
  try {
    localStorage.setItem(CHAVE_MACROS, JSON.stringify(lista));
  } catch {
    throw new ErroApi(507, "Não foi possível guardar a macro neste aparelho (sem espaço).");
  }
}

const igual = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Parâmetros e valores que o passo escreve (o passo "cena" é tratado à parte). */
export function paresDoPasso(p: Passo): Array<[number, number]> {
  switch (p.tipo) {
    case "mute": return [[idCanal(p.canal, "mute"), p.ligado ? MUTADO : ABERTO]];
    case "fader": return [[idCanal(p.canal, "fader"), p.valor]];
    case "envio": return [[idEnvioAux(p.canal, p.aux), p.valor]];
    case "mute_group": return [[idMuteGroup(p.grupo, "ativar"), p.ligado ? 1 : 0]];
    case "silenciar_tudo": {
      const ids = Array.from({ length: 24 }, (_, i) => idCanal(i + 1, "mute"));
      return [...ids, ID_MASTER.mute_l, ID_MASTER.mute_r].map((id) => [id, MUTADO] as [number, number]);
    }
    case "cena": return [];
  }
}

/** Mensagem de recusa se o perfil atual não pode dar este passo; "" se pode. */
function recusa(p: Passo, i: number): string {
  if (admin.peek()) return "";
  const perms = permissoes.peek();
  const n = `Passo ${i}: `;
  switch (p.tipo) {
    case "mute":
    case "fader": return podeNoCanal(perms, p.canal) ? "" : `${n}você não tem permissão para alterar este controle.`;
    case "envio": return podeNoRetorno(perms, p.aux) ? "" : `${n}você não tem permissão para alterar este controle.`;
    case "mute_group": return perms.mute_groups === true ? "" : `${n}seu perfil não pode usar grupos de mute.`;
    case "silenciar_tudo": return perms.mute_groups === true ? "" : `${n}seu perfil não pode usar Silenciar tudo.`;
    case "cena": return perms.cenas_carregar === true ? "" : `${n}seu perfil não pode carregar cenas.`;
  }
}

/** Escreve os pares; faders que saltam muito sobem em rampa (10 passos em meio segundo), todos juntos. */
async function escrever(pares: Array<[number, number]>, ehFader: (id: number) => boolean): Promise<void> {
  const atuais = valoresLidos();
  const rampas: Array<[number, number, number]> = [];
  for (const [id, v] of pares) {
    const de = (atuais.get(id) ?? 0) & 0x7fff;
    if (ehFader(id) && Math.abs(v - de) > 325) rampas.push([id, de, v]);
    else definir(id, v);
  }
  if (rampas.length === 0) return;
  for (let i = 1; i <= RAMPA_PASSOS; i++) {
    if (!conexaoAberta()) throw new ErroApi(503, "A mesa caiu no meio da macro.");
    for (const [id, de, para] of rampas) definir(id, Math.round(de + ((para - de) * i) / RAMPA_PASSOS));
    if (i < RAMPA_PASSOS) await esperar(RAMPA_MS / RAMPA_PASSOS);
  }
}

const idsDeFader = new Set(Array.from({ length: 24 }, (_, i) => idCanal(i + 1, "fader")));

export const macrosLocal = {
  async macros(): Promise<RespostaMacros> {
    return { macros: ler(), desfazer: ultimoDesfazer?.nome ?? null };
  },

  async criarMacro(m: MacroNova): Promise<{ macro: Macro }> {
    if (!admin.peek()) throw new ErroApi(403, "Só o administrador cria macros.");
    const nova = conferir(m);
    const lista = ler();
    if (lista.length >= MAX_MACROS) throw new ErroApi(400, `Limite de ${MAX_MACROS} macros atingido.`);
    if (lista.some((x) => igual(x.nome, nova.nome))) throw new ErroApi(400, "Já existe uma macro com esse nome.");
    const usados = new Set(lista.map((x) => x.id));
    let n = 1;
    while (usados.has(`macro${n}`)) n++;
    const macro: Macro = { id: `macro${n}`, ...nova };
    gravar([...lista, macro]);
    return { macro };
  },

  async editarMacro(id: string, m: MacroNova): Promise<{ macro: Macro }> {
    if (!admin.peek()) throw new ErroApi(403, "Só o administrador edita macros.");
    const nova = conferir(m);
    const lista = ler();
    if (!lista.some((x) => x.id === id)) throw new ErroApi(404, "Macro não encontrada.");
    if (lista.some((x) => x.id !== id && igual(x.nome, nova.nome))) throw new ErroApi(400, "Já existe uma macro com esse nome.");
    const macro: Macro = { id, ...nova };
    gravar(lista.map((x) => (x.id === id ? macro : x)));
    return { macro };
  },

  async excluirMacro(id: string): Promise<unknown> {
    if (!admin.peek()) throw new ErroApi(403, "Só o administrador exclui macros.");
    const lista = ler();
    if (!lista.some((x) => x.id === id)) throw new ErroApi(404, "Macro não encontrada.");
    gravar(lista.filter((x) => x.id !== id));
    if (ultimoDesfazer?.macro_id === id) ultimoDesfazer = null;
    return { sucesso: true };
  },

  /** Confere tudo, guarda o "antes" e só então escreve. */
  async executarMacro(id: string): Promise<{ executada: string; comandos: number }> {
    const macro = ler().find((x) => x.id === id);
    if (!macro) throw new ErroApi(404, "Macro não encontrada.");
    if (!conexaoAberta()) throw new ErroApi(503, "A mesa está desconectada.");
    let cena: string | null = null;
    const pares: Array<[number, number]> = [];
    macro.passos.forEach((p, i) => {
      const motivo = recusa(p, i + 1);
      if (motivo) throw new ErroApi(403, motivo);
      if (p.tipo === "cena") cena = p.cena.trim();
      else pares.push(...paresDoPasso(p));
    });

    const atuais = valoresLidos();
    const antes = new Map<number, number>();
    let ajustesDaCena = 0;
    if (cena !== null) {
      if (!estadoLido.peek()) throw new ErroApi(409, "A mesa ainda não foi lida por completo. Espere a conexão e tente de novo.");
      const guardada = cenasLocal.tudo().find((c) => igual(c.nome, cena!));
      if (!guardada) throw new ErroApi(400, `A cena '${cena}' não existe mais. Edite a macro e escolha outra.`);
      const plano = planejarCena(guardada.valores, (await cenasLocal.protecaoCenas()).canais, atuais);
      for (const [pid, de] of plano.faders) antes.set(pid, de);
      for (const [pid] of plano.outros) if (atuais.has(pid)) antes.set(pid, atuais.get(pid)!);
      ajustesDaCena = plano.faders.length + plano.outros.length;
    }
    // Mute nunca lido conta como mutado no Desfazer (o mais seguro), como no servidor.
    for (const [pid] of pares) if (!antes.has(pid)) antes.set(pid, (atuais.get(pid) ?? MUTADO) & 0x7fff);

    if (cena !== null) await cenasLocal.carregarCena(cena);
    await escrever(pares, (pid) => idsDeFader.has(pid));
    ultimoDesfazer = { macro_id: macro.id, nome: macro.nome, valores: [...antes] };
    return { executada: macro.nome, comandos: ajustesDaCena + pares.length };
  },

  async desfazerMacro(): Promise<{ desfeita: string }> {
    const r = ultimoDesfazer;
    if (!r) throw new ErroApi(400, "Não há macro para desfazer.");
    if (!conexaoAberta()) throw new ErroApi(503, "A mesa está desconectada.");
    await escrever(r.valores, (pid) => idsDeFader.has(pid));
    ultimoDesfazer = null;
    return { desfeita: r.nome };
  },

  /** Para o backup do app. */
  tudo(): Macro[] {
    return ler();
  },
  repor(lista: unknown, substituir: boolean): number {
    const novas = Array.isArray(lista) ? lista.filter((m): m is Macro => !!m && typeof m.nome === "string" && Array.isArray(m.passos) && m.passos.every(passoValido)) : [];
    const juntas = substituir ? [] : ler();
    let n = 0;
    for (const m of novas) {
      if (juntas.some((x) => igual(x.nome, m.nome))) continue;
      const usados = new Set(juntas.map((x) => x.id));
      let k = 1;
      while (usados.has(`macro${k}`)) k++;
      juntas.push({ id: `macro${k}`, nome: m.nome.slice(0, 40), descricao: typeof m.descricao === "string" ? m.descricao : "", passos: comCenaPrimeiro(m.passos) });
      n++;
    }
    gravar(juntas.slice(0, MAX_MACROS));
    return n;
  },
  /** Só para teste. */
  esquecerDesfazer(): void {
    ultimoDesfazer = null;
  },
};

/** De onde vêm as macros: do servidor do PC ou, no app direto, deste aparelho. */
export const fonteMacros = () => (modoDireto.peek() ? macrosLocal : api);
