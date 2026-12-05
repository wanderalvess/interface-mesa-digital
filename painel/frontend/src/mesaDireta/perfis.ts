// Perfis do app direto (sem servidor): ficam guardados neste aparelho, cada um com PIN opcional.
// Atenção: o PIN protege contra mexida casual (um voluntário abrindo o app do operador), não contra quem tem acesso técnico ao aparelho.
import { signal } from "@preact/signals";
import { registrar } from "./auditoria";
import perfisPadrao from "../api/gerado/perfis-padrao.json";
import type { Usuario } from "../api/tipos";
import type { Permissoes } from "../dominio/permissoes";

export type PapelLocal = "admin" | "operador" | "basico" | "leitura";

export const PAPEIS_LOCAIS: ReadonlyArray<{ id: PapelLocal; rotulo: string; detalhe: string }> = [
  { id: "admin", rotulo: "Administrador", detalhe: "Tudo, inclusive as Configurações" },
  { id: "operador", rotulo: "Operador", detalhe: "Mixer, EQ, grupos, cenas e mídia" },
  { id: "basico", rotulo: "Voluntário", detalhe: "Só volume e mute dos canais" },
  { id: "leitura", rotulo: "Só olhar", detalhe: "Vê o mixer, mas não muda nada" },
];

export interface PerfilLocal {
  id: string;
  nome: string;
  papel: PapelLocal;
  pin?: { sal: string; hash: string };
}

const CHAVE = "perfis_app_direto";
const NOME_MAX = 24;

/** Perfil de quem já usava o app antes dos perfis existirem: administrador sem PIN. */
export const PERFIL_INICIAL: PerfilLocal = { id: "app-direto", nome: "Operador", papel: "admin" };

// ---------- SHA-256 (próprio: funciona também fora de contexto seguro e nos testes) ----------

function primeiros(n: number): number[] {
  const saida: number[] = [];
  for (let c = 2; saida.length < n; c++) if (saida.every((p) => c % p !== 0)) saida.push(c);
  return saida;
}
const PRIMOS = primeiros(64);
const K = PRIMOS.map((p) => Math.floor((Math.cbrt(p) % 1) * 2 ** 32));
const H0 = PRIMOS.slice(0, 8).map((p) => Math.floor((Math.sqrt(p) % 1) * 2 ** 32));
const rotd = (x: number, n: number) => (x >>> n) | (x << (32 - n));

export function sha256Hex(texto: string): string {
  const bytes = new TextEncoder().encode(texto);
  const tam = bytes.length;
  const total = ((tam + 9 + 63) >> 6) << 6;
  const m = new Uint8Array(total);
  m.set(bytes);
  m[tam] = 0x80;
  const dv = new DataView(m.buffer);
  dv.setUint32(total - 8, Math.floor((tam * 8) / 2 ** 32));
  dv.setUint32(total - 4, (tam * 8) >>> 0);
  const h = Uint32Array.from(H0);
  const w = new Uint32Array(64);
  for (let i = 0; i < total; i += 64) {
    for (let t = 0; t < 16; t++) w[t] = dv.getUint32(i + t * 4);
    for (let t = 16; t < 64; t++) {
      const a = w[t - 15]!;
      const b = w[t - 2]!;
      const s0 = rotd(a, 7) ^ rotd(a, 18) ^ (a >>> 3);
      const s1 = rotd(b, 17) ^ rotd(b, 19) ^ (b >>> 10);
      w[t] = (w[t - 16]! + s0 + w[t - 7]! + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h as unknown as number[] as [number, number, number, number, number, number, number, number];
    for (let t = 0; t < 64; t++) {
      const S1 = rotd(e, 6) ^ rotd(e, 11) ^ rotd(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + K[t]! + w[t]!) >>> 0;
      const S0 = rotd(a, 2) ^ rotd(a, 13) ^ rotd(a, 22);
      const mj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + mj) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    [a, b, c, d, e, f, g, hh].forEach((v, k) => (h[k] = (h[k]! + v) >>> 0));
  }
  return Array.from(h, (x) => x.toString(16).padStart(8, "0")).join("");
}

// ---------- PIN ----------

export function pinValido(pin: string): boolean {
  return /^\d{4,8}$/.test(pin);
}

function novoSal(): string {
  const b = new Uint8Array(12);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) crypto.getRandomValues(b);
  else for (let i = 0; i < b.length; i++) b[i] = Math.floor(Math.random() * 256);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

function fazerPin(pin: string): { sal: string; hash: string } {
  const sal = novoSal();
  return { sal, hash: sha256Hex(`${sal}:${pin}`) };
}

export function verificarPin(perfil: PerfilLocal, pin: string): boolean {
  if (!perfil.pin) return true;
  return sha256Hex(`${perfil.pin.sal}:${pin}`) === perfil.pin.hash;
}

// ---------- Armazenamento ----------

const PAPEIS = new Set<string>(PAPEIS_LOCAIS.map((p) => p.id));

function valido(p: unknown): p is PerfilLocal {
  const o = p as PerfilLocal;
  return (
    !!o &&
    typeof o.id === "string" &&
    typeof o.nome === "string" &&
    PAPEIS.has(o.papel) &&
    (o.pin === undefined || (typeof o.pin.sal === "string" && typeof o.pin.hash === "string"))
  );
}

function ler(): PerfilLocal[] {
  let lista: PerfilLocal[] = [];
  try {
    const bruto = localStorage.getItem(CHAVE);
    const x = bruto ? (JSON.parse(bruto) as unknown) : [];
    if (Array.isArray(x)) lista = x.filter(valido);
  } catch {
    /* guardado corrompido ou sem armazenamento: recomeça com o perfil inicial */
  }
  if (!lista.some((p) => p.papel === "admin")) lista = [PERFIL_INICIAL, ...lista];
  return lista;
}

function gravar(lista: PerfilLocal[]): void {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(lista));
  } catch {
    /* sem armazenamento: vale só nesta sessão */
  }
}

export const perfis = signal<PerfilLocal[]>(ler());
/** Perfil com que a sessão atual foi aberta. */
export const perfilAtivo = signal<PerfilLocal>(perfis.value.find((p) => p.papel === "admin") ?? PERFIL_INICIAL);

function atualizar(lista: PerfilLocal[]): void {
  perfis.value = lista;
  gravar(lista);
}

export function escolherPerfil(p: PerfilLocal): void {
  perfilAtivo.value = p;
}

export function adicionarPerfil(nome: string, papel: PapelLocal, pin?: string): PerfilLocal {
  if (papel === "admin" && !pin) throw new Error("O administrador precisa ter PIN.");
  const n = nome.trim();
  if (!n) throw new Error("Escreva um nome para o perfil.");
  if (n.length > NOME_MAX) throw new Error(`O nome pode ter no máximo ${NOME_MAX} letras.`);
  if (perfis.value.some((p) => p.nome.toLowerCase() === n.toLowerCase())) throw new Error("Já existe um perfil com esse nome.");
  if (!PAPEIS.has(papel)) throw new Error("Perfil de tipo desconhecido.");
  if (pin && !pinValido(pin)) throw new Error("O PIN precisa ter de 4 a 8 números.");
  const perfil: PerfilLocal = { id: `p-${Date.now().toString(36)}${novoSal().slice(0, 4)}`, nome: n, papel, ...(pin ? { pin: fazerPin(pin) } : {}) };
  atualizar([...perfis.value, perfil]);
  registrar(`Perfil "${n}" criado (${PAPEIS_LOCAIS.find((x) => x.id === papel)?.rotulo ?? papel}${pin ? ", com PIN" : ""})`, perfilAtivo.value.nome);
  return perfil;
}

export function removerPerfil(id: string): void {
  const alvo = perfis.value.find((p) => p.id === id);
  if (!alvo) return;
  const restantes = perfis.value.filter((p) => p.id !== id);
  if (!restantes.some((p) => p.papel === "admin")) throw new Error("É preciso manter pelo menos um administrador.");
  atualizar(restantes);
  registrar(`Perfil "${alvo.nome}" removido`, perfilAtivo.value.nome);
  if (perfilAtivo.value.id === id) perfilAtivo.value = restantes.find((p) => p.papel === "admin")!;
}

/** `null` tira o PIN. */
export function definirPinDoPerfil(id: string, pin: string | null): void {
  if (pin !== null && !pinValido(pin)) throw new Error("O PIN precisa ter de 4 a 8 números.");
  if (pin === null && perfis.value.find((p) => p.id === id)?.papel === "admin") throw new Error("O administrador precisa ter PIN.");
  atualizar(
    perfis.value.map((p) => {
      if (p.id !== id) return p;
      if (pin !== null) return { ...p, pin: fazerPin(pin) };
      const resto = { ...p };
      delete resto.pin;
      return resto;
    }),
  );
  const dono = perfis.value.find((p) => p.id === id);
  if (dono) registrar(`PIN de "${dono.nome}" ${pin === null ? "retirado" : "definido ou trocado"}`, perfilAtivo.value.nome);
}

/** Administrador sem PIN (caso de quem já usava o app antes): precisa criar o PIN antes de entrar. */
export function precisaCriarPin(p: PerfilLocal): boolean {
  return p.papel === "admin" && !p.pin;
}

// ---------- Sessão lembrada: a pessoa não digita o PIN a cada vez, só quando ela escolher ----------

export type PoliticaPin = "nunca" | "12h" | "abrir";

export const POLITICAS_PIN: ReadonlyArray<{ id: PoliticaPin; rotulo: string }> = [
  { id: "nunca", rotulo: "Nunca pedir" },
  { id: "12h", rotulo: "Depois de 12 horas" },
  { id: "abrir", rotulo: "Sempre que abrir o app" },
];

const CHAVE_SESSAO = "sessao_perfil_app_direto";
const CHAVE_POLITICA = "politica_pin_app_direto";
const DOZE_HORAS_MS = 12 * 60 * 60 * 1000;

interface SessaoSalva {
  id: string;
  quando: number;
}

function lerPolitica(): PoliticaPin {
  try {
    const v = localStorage.getItem(CHAVE_POLITICA);
    if (v === "12h" || v === "abrir") return v;
  } catch {
    /* ignora */
  }
  return "nunca";
}

/** "Pedir o PIN de novo": padrão = nunca (a sessão fica até a pessoa tocar em Sair). */
export const politicaPin = signal<PoliticaPin>(lerPolitica());

export function mudarPoliticaPin(p: PoliticaPin): void {
  politicaPin.value = p;
  registrar(`Pedir o PIN de novo: ${POLITICAS_PIN.find((x) => x.id === p)?.rotulo ?? p}`, perfilAtivo.value.nome);
  try {
    localStorage.setItem(CHAVE_POLITICA, p);
  } catch {
    /* ignora */
  }
  if (p === "abrir") apagarSessaoDoDisco();
}

let sessaoEmMemoria: SessaoSalva | null = null;

function lerSessaoDoDisco(): SessaoSalva | null {
  try {
    const x = JSON.parse(localStorage.getItem(CHAVE_SESSAO) ?? "null") as SessaoSalva | null;
    return x && typeof x.id === "string" && typeof x.quando === "number" ? x : null;
  } catch {
    return null;
  }
}

function apagarSessaoDoDisco(): void {
  try {
    localStorage.removeItem(CHAVE_SESSAO);
  } catch {
    /* ignora */
  }
}

/** Chamado quando a pessoa entra (com PIN, se o perfil tem). */
export function lembrarSessao(p: PerfilLocal): void {
  sessaoEmMemoria = { id: p.id, quando: Date.now() };
  if (politicaPin.value === "abrir") return; // só vale com o app aberto
  try {
    localStorage.setItem(CHAVE_SESSAO, JSON.stringify(sessaoEmMemoria));
  } catch {
    /* ignora */
  }
}

/** Perfil que ainda está com a sessão válida (pula a escolha e o PIN), ou null. */
export function perfilDaSessao(agora: number = Date.now()): PerfilLocal | null {
  const s = sessaoEmMemoria ?? (politicaPin.value === "abrir" ? null : lerSessaoDoDisco());
  if (!s) return null;
  if (politicaPin.value === "12h" && agora - s.quando > DOZE_HORAS_MS) return null;
  const p = perfis.value.find((x) => x.id === s.id);
  if (!p || precisaCriarPin(p)) return null;
  return p;
}

/** "Sair": esquece a sessão; da próxima vez pergunta quem é e pede o PIN. */
export function esquecerSessao(): void {
  sessaoEmMemoria = null;
  apagarSessaoDoDisco();
}

export function usuarioDoPerfil(p: PerfilLocal): Usuario {
  const modelo = (perfisPadrao as unknown as Record<string, Permissoes>)[p.papel]!;
  return { id: p.id, nome: p.nome, papel: p.papel, permissoes: modelo };
}

/** Só para teste: volta ao estado de fábrica. */
export function reiniciarPerfis(): void {
  esquecerSessao();
  politicaPin.value = "nunca";
  try {
    localStorage.removeItem(CHAVE_POLITICA);
    localStorage.removeItem(CHAVE);
  } catch {
    /* ignora */
  }
  perfis.value = ler();
  perfilAtivo.value = perfis.value[0]!;
}
