// Perfis e usuários: textos, resumos e regras de formulário. Só decide o que mostrar;
// o servidor valida tudo de novo.
import perfisPadrao from "../api/gerado/perfis-padrao.json";
import type { Lista, Permissoes } from "./permissoes";
import { pinCompleto } from "./pin";

export const ROTULO_PAPEL: Record<string, string> = {
  admin: "Administrador",
  tecnico: "Técnico",
  operador: "Operador",
  basico: "Voluntário",
  voluntario: "Voluntário",
  musico: "Músico",
  leitura: "Leitura",
};

export function rotuloPapel(papel: string | undefined): string {
  if (!papel) return "—";
  return ROTULO_PAPEL[papel] ?? papel;
}

/** Perfis que o administrador pode escolher ao criar um usuário (na ordem da tela). */
export const PAPEIS_ESCOLHA = ["admin", "operador", "basico", "musico", "leitura"] as const;

export const TEXTO_PERFIL: Record<string, [string, string]> = {
  admin: ["Administrador", "Tudo, inclusive usuários e perfis."],
  operador: ["Operador", "Culto inteiro: canais, retornos, EQ, cenas e grupos."],
  basico: ["Voluntário", "Só sobe e desce o volume e muta os canais. Vê o EQ, o gate e o compressor, sem mexer. Sem pan, atraso, envios, retornos, ganho, cenas nem configurações."],
  musico: ["Músico", "Só o próprio retorno (AUX)."],
  leitura: ["Leitura", "Só olha, sem mexer."],
};

export type CapacidadeBooleana = "master" | "equalizador" | "dinamica" | "preamp" | "mute_groups" | "cenas_carregar" | "cenas_salvar" | "ajustes_canal";

export const CAPACIDADES: ReadonlyArray<[CapacidadeBooleana, string]> = [
  ["master", "Master (volume geral)"],
  ["equalizador", "EQ do canal"],
  ["dinamica", "Compressor e gate"],
  ["preamp", "Ganho de entrada, fase, 48 V, Hi-Z"],
  ["mute_groups", "Grupos de mute"],
  ["cenas_carregar", "Carregar cenas"],
  ["cenas_salvar", "Salvar cenas"],
  ["ajustes_canal", "Ajustes do canal: pan, atraso e nomes"],
];

export const TOTAL_CANAIS = 24;
export const TOTAL_AUX = 8;

/** Permissões de fábrica do perfil (cópia do servidor, gerada por `npm run gerar`). */
export function permissoesPadraoDoPapel(papel: string): Permissoes {
  const base = (perfisPadrao as Record<string, Permissoes>)[papel];
  return base ? (JSON.parse(JSON.stringify(base)) as Permissoes) : {};
}

const textoLista = (v: Lista | undefined, item: (n: number) => string): string => (v === "*" ? "todos" : Array.isArray(v) ? (v.length ? v.map((n) => item(Number(n))).join(", ") : "nenhum") : "—");
const temLista = (v: Lista | undefined): boolean => v === "*" || (Array.isArray(v) && v.length > 0);

/** O que o perfil pode fazer, linha a linha: [texto, pode?, nota]. `canal` e `aux` dão "3 (Tom 1)". */
export function descreverPermissoes(p: Permissoes, canal: (c: number) => string = String, aux: (k: number) => string = String): Array<[string, boolean, string]> {
  return [
    ["Volume e mute dos canais", temLista(p.canais), `canais: ${textoLista(p.canais, canal)}`],
    ["Retornos (AUX)", temLista(p.retornos), `retornos: ${textoLista(p.retornos, aux)}`],
    ["Master (volume geral)", p.master === true, ""],
    ["EQ do canal", p.equalizador === true, ""],
    ["Compressor e gate", p.dinamica === true, ""],
    ["Ganho de entrada, fase, 48 V, Hi-Z", p.preamp === true, ""],
    ["Grupos de mute", p.mute_groups === true, ""],
    ["Ajustes do canal (pan, atraso, envios MAIN/FX, nomes)", p.ajustes_canal === true, ""],
    ["Carregar cenas", p.cenas_carregar === true, ""],
    ["Salvar cenas", p.cenas_salvar === true, ""],
    ["Usuários e perfis", p.admin === true, ""],
  ];
}

/** Resumo de uma linha para a lista de usuários. Sem colchetes e sem lista vazia. */
export function resumoPermissoes(papel: string, p: Permissoes, canal: (c: number) => string = String, aux: (k: number) => string = String): string {
  if (papel === "admin" || p.admin) return "Acesso irrestrito a todos os recursos";
  const partes: string[] = [];
  if (p.master) partes.push("Master");
  if (p.canais === "*") partes.push("Canais 1-24");
  else if (Array.isArray(p.canais) && p.canais.length) partes.push(`Canais ${p.canais.map((c) => canal(Number(c))).join(", ")}`);
  if (p.retornos === "*") partes.push("Todos os retornos");
  else if (Array.isArray(p.retornos) && p.retornos.length) partes.push(`AUX ${p.retornos.map((k) => aux(Number(k))).join(", ")}`);
  if (p.equalizador) partes.push("EQ");
  if (p.dinamica) partes.push("Dinâmica");
  if (p.mute_groups) partes.push("Grupos de mute");
  return partes.length ? `Pode mexer: ${partes.join(" · ")}` : "Apenas visualização";
}

/** Marcados → "*" (todos), ou a lista ordenada. Todos marcados vira "*". */
export function normalizarLista(marcados: number[], total: number): Lista {
  const unicos = Array.from(new Set(marcados)).filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  return unicos.length === total ? "*" : unicos;
}

export function listaParaMarcados(v: Lista | undefined, total: number): number[] {
  if (v === "*") return Array.from({ length: total }, (_, i) => i + 1);
  return Array.isArray(v) ? v.map(Number) : [];
}

/** Erro de formulário de PIN opcional (vazio é permitido). */
export function erroDoPin(pin: string): string | null {
  if (!pin) return null;
  return pinCompleto(pin) ? null : "O PIN rápido deve conter entre 4 e 6 números.";
}

export function erroDoIdentificador(id: string): string | null {
  return id.trim().length >= 3 ? null : "O identificador do usuário deve ter pelo menos 3 caracteres.";
}

/** Não deixa excluir o único administrador. */
export function podeExcluirUsuario(todos: ReadonlyArray<{ papel: string }>, alvo: { papel: string }): boolean {
  return alvo.papel !== "admin" || todos.filter((u) => u.papel === "admin").length > 1;
}

/** Permissões que o formulário envia: `admin` só se o papel for admin. */
export function montarPermissoes(base: Permissoes, papel: string): Permissoes {
  return { ...base, admin: papel === "admin" };
}
