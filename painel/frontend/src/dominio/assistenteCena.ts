// Assistente de cena: a pessoa diz o que vai ter no palco e recebe uma cena pronta, com todos os canais mudos.
// Só funções puras: nada aqui fala com a mesa. A cena é guardada pelo mesmo caminho de "Importar cena" e só chega à mesa
// quando alguém toca em Carregar, com as proteções de sempre.
//
// O que a cena NUNCA traz: 48 V, ganho de entrada, Hi-Z, origem, roteamento, Master, volume dos retornos e ativação de
// grupo de mute. Mute da mesa é invertido (0 = mutado, ver PROTOCOLO.md).
import fabrica from "../api/gerado/presets-fabrica.json";
import type { AjustesCanal, Preset } from "../api/tipos";
import { paraEscritas } from "./ajustesCanal";
import { CANAIS, TOTAL_GRUPOS, canaisDoGrupo } from "./grupos";
import { idAux, idCanal, idDca, idEnvioAux, idHiz, idMuteGroup, idOrigem, ID_LINK_MAIN } from "./ids";
import { TOTAL_AUX, eSubgrupo, nomeDoPar, parLinkado } from "./retornos";
import type { IconeId } from "./visualCanal";

export const MUTADO = 0;
/** Fader do canal na cena: no mínimo. Quem abre o canal sobe o volume aos poucos. */
export const FADER_DO_CANAL = 0;
/** DCA em 0 dB: não soma nem tira volume. */
export const FADER_DO_DCA = 1200;
/** Envios iniciais, em valor da mesa: dB = (valor − 1200) / 10. */
export const ENVIO_DONO = 1050; // −15 dB
export const ENVIO_TODOS = 1000; // −20 dB
export const ENVIO_OUTROS = 950; // −25 dB
export const ENVIO_FORA = 0; // −∞
const MASCARA_CH17_24 = 0x00ff;

export type Familia = "vozes" | "pregacao" | "banda" | "bateria" | "midia";
export const FAMILIAS: ReadonlyArray<{ id: Familia; rotulo: string }> = [
  { id: "vozes", rotulo: "Vozes" },
  { id: "banda", rotulo: "Banda" },
  { id: "bateria", rotulo: "Bateria e percussão" },
  { id: "pregacao", rotulo: "Pregação" },
  { id: "midia", rotulo: "Computador e outros" },
];
export const rotuloDaFamilia = (f: Familia): string => FAMILIAS.find((x) => x.id === f)?.rotulo ?? f;

export type TipoItem =
  | "voz_m" | "voz_f" | "coral" | "pregador" | "violao" | "guitarra" | "baixo" | "teclado" | "sopro" | "bateria" | "percussao" | "computador" | "outro";

export interface InfoItem {
  id: TipoItem;
  rotulo: string;
  dica?: string;
  max: number;
}
export const ITENS: readonly InfoItem[] = [
  { id: "voz_m", rotulo: "Vozes masculinas", max: 8 },
  { id: "voz_f", rotulo: "Vozes femininas", max: 8 },
  { id: "coral", rotulo: "Coral", dica: "microfones para o grupo", max: 4 },
  { id: "pregador", rotulo: "Pregador", max: 4 },
  { id: "violao", rotulo: "Violão", max: 3 },
  { id: "guitarra", rotulo: "Guitarra", max: 3 },
  { id: "baixo", rotulo: "Baixo", max: 2 },
  { id: "teclado", rotulo: "Teclado", dica: "2 = estéreo", max: 4 },
  { id: "sopro", rotulo: "Sopro", max: 6 },
  { id: "bateria", rotulo: "Bateria", dica: "quantos microfones", max: 8 },
  { id: "percussao", rotulo: "Percussão", max: 4 },
  { id: "computador", rotulo: "Computador", dica: "2 = estéreo", max: 2 },
  { id: "outro", rotulo: "Outro", max: 6 },
];

export type Quantidades = Partial<Record<TipoItem, number>>;
export interface Modelo {
  id: string;
  rotulo: string;
  quantidades: Quantidades;
}
export const MODELOS: readonly Modelo[] = [
  { id: "pequeno", rotulo: "Culto pequeno", quantidades: { voz_m: 1, voz_f: 1, pregador: 1, violao: 1, teclado: 1, computador: 2 } },
  { id: "banda", rotulo: "Banda completa", quantidades: { voz_m: 2, voz_f: 2, pregador: 1, violao: 1, guitarra: 1, baixo: 1, teclado: 2, bateria: 5, computador: 2 } },
  { id: "palavra", rotulo: "Só palavra", quantidades: { pregador: 1, computador: 2 } },
];

/** Uma fonte de som do palco. `nome` e `precisa48` só existem quando a pessoa mudou a sugestão. */
export interface Linha {
  chave: string;
  canal: number;
  nome?: string;
  precisa48?: boolean;
}
export interface Fonte {
  chave: string;
  canal: number;
  nome: string;
  precisa48: boolean;
  familia: Familia;
  icone: IconeId;
  /** Id do preset de fábrica; "fabrica-neutro" quando não há um para o instrumento. */
  preset: string;
}

/** Para quem é o retorno: "" = não mexer, "todos", uma família ou `fonte:chave`. */
export type Destino = string;

export interface Respostas {
  versao: 1;
  passo: number;
  quantidades: Quantidades;
  linhas: Linha[];
  /** A pessoa já mudou algum canal: a sugestão não é mais refeita do zero. */
  canaisEditados: boolean;
  /** Índice 0 = AUX 1. `null` = ainda na sugestão. */
  retornos: Destino[] | null;
  /** Índice 0 = grupo 1. `null` = ainda na sugestão. */
  grupos: Array<Familia | ""> | null;
  usarDca: boolean;
  usarMute: boolean;
  nome: string;
  aplicarVisual: boolean;
}

export const PASSOS = ["Palco", "Canais", "Retornos", "Grupos", "Resumo"] as const;

export function respostasVazias(): Respostas {
  return { versao: 1, passo: 0, quantidades: {}, linhas: [], canaisEditados: false, retornos: null, grupos: null, usarDca: true, usarMute: true, nome: "", aplicarVisual: false };
}

// ---------- do palco para a lista de fontes ----------
interface Papel {
  chave: string;
  nome: string;
  familia: Familia;
  icone: IconeId;
  preset: string;
  precisa48: boolean;
}

const NEUTRO = "fabrica-neutro";
type Base = Omit<Papel, "chave">;
const BASE: Record<Exclude<TipoItem, "bateria">, Base> = {
  voz_m: { nome: "Voz masc.", familia: "vozes", icone: "voz", preset: "fabrica-voz-masculina", precisa48: false },
  voz_f: { nome: "Voz fem.", familia: "vozes", icone: "voz", preset: "fabrica-voz-feminina", precisa48: false },
  coral: { nome: "Coral", familia: "vozes", icone: "coro", preset: "fabrica-coral", precisa48: true },
  pregador: { nome: "Pregador", familia: "pregacao", icone: "voz", preset: "fabrica-pregacao", precisa48: false },
  violao: { nome: "Violão", familia: "banda", icone: "violao", preset: "fabrica-violao", precisa48: false },
  guitarra: { nome: "Guitarra", familia: "banda", icone: "guitarra", preset: "fabrica-guitarra", precisa48: false },
  baixo: { nome: "Baixo", familia: "banda", icone: "baixo", preset: "fabrica-baixo", precisa48: false },
  teclado: { nome: "Teclado", familia: "banda", icone: "teclado", preset: "fabrica-teclado", precisa48: false },
  sopro: { nome: "Sopro", familia: "banda", icone: "sopro", preset: NEUTRO, precisa48: false },
  percussao: { nome: "Percussão", familia: "bateria", icone: "percussao", preset: NEUTRO, precisa48: false },
  computador: { nome: "Computador", familia: "midia", icone: "playback", preset: NEUTRO, precisa48: false },
  outro: { nome: "Outro", familia: "midia", icone: "outro", preset: NEUTRO, precisa48: false },
};

const peca = (chave: string, nome: string, icone: IconeId, preset: string, precisa48 = false): Papel => ({ chave: `bateria-${chave}`, nome, familia: "bateria", icone, preset, precisa48 });
const BUMBO = peca("bumbo", "Bumbo", "bumbo", "fabrica-bumbo");
const CAIXA = peca("caixa", "Caixa", "caixa", "fabrica-caixa");
const CHIMBAL = peca("chimbal", "Chimbal", "pratos", "fabrica-overhead", true);
const TOM1 = peca("tom1", "Tom 1", "tons", "fabrica-tons");
const TOM2 = peca("tom2", "Tom 2", "tons", "fabrica-tons");
const SURDO = peca("surdo", "Surdo", "tons", "fabrica-tons");
const PRATOS = peca("pratos", "Pratos", "pratos", "fabrica-overhead", true);
const PRATOS2 = peca("pratos2", "Pratos 2", "pratos", "fabrica-overhead", true);
/** Um microfone pega a bateria inteira: o preset de pratos tiraria os graves, então fica neutro. */
const GERAL = peca("geral", "Bateria", "bateria", NEUTRO, true);
const KITS: ReadonlyArray<readonly Papel[]> = [
  [],
  [GERAL],
  [BUMBO, GERAL],
  [BUMBO, CAIXA, PRATOS],
  [BUMBO, CAIXA, TOM1, PRATOS],
  [BUMBO, CAIXA, TOM1, SURDO, PRATOS],
  [BUMBO, CAIXA, TOM1, SURDO, PRATOS, PRATOS2],
  [BUMBO, CAIXA, CHIMBAL, TOM1, SURDO, PRATOS, PRATOS2],
  [BUMBO, CAIXA, CHIMBAL, TOM1, TOM2, SURDO, PRATOS, PRATOS2],
];

const maximoDe = (id: TipoItem): number => ITENS.find((i) => i.id === id)?.max ?? 0;
const quantos = (q: Quantidades, id: TipoItem): number => {
  const n = q[id];
  return typeof n === "number" && Number.isInteger(n) ? Math.max(0, Math.min(maximoDe(id), n)) : 0;
};
export const totalDeFontes = (q: Quantidades): number => ITENS.reduce((s, i) => s + quantos(q, i.id), 0);

function papeis(q: Quantidades): Papel[] {
  return ITENS.flatMap(({ id }) => {
    const n = quantos(q, id);
    if (id === "bateria") return [...(KITS[n] ?? [])];
    const b = BASE[id];
    return Array.from({ length: n }, (_, i) => ({ ...b, chave: `${id}-${i + 1}`, nome: n === 1 ? b.nome : id === "computador" ? `${b.nome} ${i === 0 ? "E" : "D"}` : `${b.nome} ${i + 1}` }));
  });
}

/**
 * Canais na ordem da sugestão. Os canais 1 e 2 ficam para o fim: só eles têm Hi-Z e a troca entre a entrada e o som do USB
 * (docs/MAPA_AUDIO_USB.md). Por isso são os primeiros para o computador. Canal protegido só entra se faltar lugar.
 */
function ordemDeCanais(paraComputador: boolean, protegidos: readonly number[]): number[] {
  const do3 = Array.from({ length: CANAIS - 2 }, (_, i) => i + 3);
  const ordem = paraComputador ? [1, 2, ...do3] : [...do3, 1, 2];
  return [...ordem.filter((c) => !protegidos.includes(c)), ...ordem.filter((c) => protegidos.includes(c))];
}

const ehComputador = (p: { chave: string }): boolean => p.chave.startsWith("computador-");

/** Linhas para as quantidades de agora. Mantém o que a pessoa já escolheu e dá um canal livre a cada fonte nova. */
export function sugerirLinhas(q: Quantidades, antigas: readonly Linha[] = [], protegidos: readonly number[] = []): Linha[] {
  const lista = papeis(q).slice(0, CANAIS);
  const guardadas = new Map(antigas.map((l) => [l.chave, l]));
  const usados = new Set<number>();
  const feitas = new Map<string, Linha>();
  for (const p of lista) {
    const l = guardadas.get(p.chave);
    if (!l || !canalValido(l.canal) || usados.has(l.canal)) continue;
    usados.add(l.canal);
    feitas.set(p.chave, l);
  }
  // O computador escolhe primeiro, para ficar com o 1 e o 2.
  const novas = lista.filter((p) => !feitas.has(p.chave));
  for (const p of [...novas.filter(ehComputador), ...novas.filter((x) => !ehComputador(x))]) {
    const canal = ordemDeCanais(ehComputador(p), protegidos).find((c) => !usados.has(c));
    if (canal === undefined) break;
    usados.add(canal);
    feitas.set(p.chave, { ...guardadas.get(p.chave), chave: p.chave, canal });
  }
  return lista.flatMap((p) => feitas.get(p.chave) ?? []);
}

const canalValido = (c: unknown): c is number => Number.isInteger(c) && (c as number) >= 1 && (c as number) <= CANAIS;

/** Troca as quantidades e acerta as linhas. */
export function comQuantidades(r: Respostas, quantidades: Quantidades, protegidos: readonly number[] = []): Respostas {
  return { ...r, quantidades, linhas: sugerirLinhas(quantidades, r.canaisEditados ? r.linhas : [], protegidos) };
}

/** Muda o canal de uma fonte. Se o canal já era de outra, as duas trocam de lugar: nunca há canal repetido. */
export function comCanal(r: Respostas, chave: string, canal: number): Respostas {
  const antes = r.linhas.find((l) => l.chave === chave);
  if (!antes || !canalValido(canal)) return r;
  return { ...r, canaisEditados: true, linhas: r.linhas.map((l) => (l.chave === chave ? { ...l, canal } : l.canal === canal ? { ...l, canal: antes.canal } : l)) };
}

export function comLinha(r: Respostas, chave: string, mudanca: Pick<Linha, "nome" | "precisa48">): Respostas {
  return { ...r, canaisEditados: true, linhas: r.linhas.map((l) => (l.chave === chave ? { ...l, ...mudanca } : l)) };
}

/** As fontes com tudo resolvido (nome, família, preset), na ordem do palco. */
export function fontes(r: Pick<Respostas, "quantidades" | "linhas">): Fonte[] {
  const linhas = new Map(r.linhas.map((l) => [l.chave, l]));
  return papeis(r.quantidades).flatMap((p) => {
    const l = linhas.get(p.chave);
    if (!l) return [];
    return [{ ...p, canal: l.canal, nome: l.nome?.trim().slice(0, 30) || p.nome, precisa48: l.precisa48 ?? p.precisa48 }];
  });
}

export function familiasPresentes(lista: readonly Fonte[]): Familia[] {
  return FAMILIAS.map((f) => f.id).filter((f) => lista.some((x) => x.familia === f));
}

// ---------- retornos ----------
/** Sugestão: um retorno para as vozes, um para a banda e um para a bateria. Os outros ficam como estão. */
export function sugerirRetornos(lista: readonly Fonte[]): Destino[] {
  const donos = (["vozes", "banda", "bateria"] as const).filter((f) => lista.some((x) => x.familia === f));
  return Array.from({ length: TOTAL_AUX }, (_, i) => donos[i] ?? "");
}

function destinoValido(d: unknown, lista: readonly Fonte[]): Destino {
  if (typeof d !== "string") return "";
  if (d === "todos") return lista.length ? d : "";
  if (d.startsWith("fonte:")) return lista.some((f) => `fonte:${f.chave}` === d) ? d : "";
  return lista.some((f) => f.familia === d) ? d : "";
}

export function retornosDe(r: Respostas): Destino[] {
  const lista = fontes(r);
  const base = r.retornos ?? sugerirRetornos(lista);
  return Array.from({ length: TOTAL_AUX }, (_, i) => destinoValido(base[i], lista));
}

export function rotuloDoDestino(d: Destino, lista: readonly Fonte[]): string {
  if (d === "todos") return "Palco todo";
  if (d.startsWith("fonte:")) return lista.find((f) => `fonte:${f.chave}` === d)?.nome ?? "";
  return d ? rotuloDaFamilia(d as Familia) : "Não mexer";
}

/** Nível inicial da fonte no retorno: o dono mais alto, os outros mais baixo e a bateria fora do retorno dos outros. */
export function nivelNoRetorno(d: Destino, f: Pick<Fonte, "chave" | "familia">): number {
  if (d === "todos") return f.familia === "bateria" ? ENVIO_OUTROS : ENVIO_TODOS;
  if (d === f.familia || d === `fonte:${f.chave}`) return ENVIO_DONO;
  return f.familia === "bateria" ? ENVIO_FORA : ENVIO_OUTROS;
}

// ---------- grupos ----------
export function sugerirGrupos(lista: readonly Fonte[]): Array<Familia | ""> {
  const presentes = familiasPresentes(lista);
  return Array.from({ length: TOTAL_GRUPOS }, (_, i) => presentes[i] ?? "");
}

export function gruposDe(r: Respostas): Array<Familia | ""> {
  const presentes = familiasPresentes(fontes(r));
  const base = r.grupos ?? sugerirGrupos(fontes(r));
  return Array.from({ length: TOTAL_GRUPOS }, (_, i) => presentes.find((f) => f === base[i]) ?? "");
}

function mascaras(canais: readonly number[]): { baixa: number; alta: number } {
  let baixa = 0;
  let alta = 0;
  for (const c of canais) {
    if (c <= 16) baixa |= 1 << (c - 1);
    else alta |= 1 << (c - 17);
  }
  return { baixa, alta };
}

// ---------- a cena ----------
export interface Contexto {
  /** Valor atual da mesa, ou `undefined` se ainda não foi lido. */
  ler: (id: number) => number | undefined;
  protegidos: readonly number[];
  /** Nome dado pela pessoa ("aux1", "3", "dca1"), ou "": os avisos saem com número e nome. */
  nome?: (chave: string) => string;
}
/** "AUX 1 (Bateria)", ou só "AUX 1" se ninguém deu nome. */
const comNome = (ctx: Contexto, rotulo: string, chave: string): string => (ctx.nome?.(chave) ? `${rotulo} (${ctx.nome(chave)})` : rotulo);
export interface GrupoDaCena {
  numero: number;
  familia: Familia;
  canais: number[];
  dca: boolean;
  mute: boolean;
}
export interface CenaDoAssistente {
  valores: Record<string, number>;
  fontes: Fonte[];
  /** Canais fora do palco: a cena só deixa mudos. */
  soMudos: number[];
  retornos: Array<{ aux: number; destino: Destino; rotulo: string }>;
  grupos: GrupoDaCena[];
  /** Fontes que vão precisar de 48 V. A cena nunca liga. */
  precisam48: Array<{ fonte: Fonte; ligado: boolean | undefined }>;
  /** O que a pessoa precisa conferir, em frases curtas. */
  avisos: string[];
}

const PRESETS = new Map((fabrica as { presets: Preset[] }).presets.map((p) => [p.id, p.ajustes]));
function ajustesDoPreset(id: string): AjustesCanal {
  const a = PRESETS.get(id);
  if (!a) throw new Error(`Preset de fábrica inexistente: ${id}`);
  return a;
}
export const temPreset = (f: Fonte): boolean => f.preset !== NEUTRO;

const lista = (canais: readonly (number | string)[]): string => (canais.length <= 1 ? canais.join("") : `${canais.slice(0, -1).join(", ")} e ${canais[canais.length - 1]}`);
export const textoCanais = (canais: readonly number[], canal: (c: number) => string = String): string => `${canais.length === 1 ? "canal" : "canais"} ${lista(canais.map(canal))}`;

/** Monta a cena. Lança erro se houver canal repetido ou inválido: uma cena assim não pode ser salva. */
export function gerarCena(r: Respostas, ctx: Contexto): CenaDoAssistente {
  const fs = fontes(r);
  if (fs.length === 0) throw new Error("Diga o que vai ter no palco.");
  const canais = fs.map((f) => f.canal);
  if (!canais.every(canalValido)) throw new Error("Há uma fonte sem canal.");
  if (new Set(canais).size !== canais.length) throw new Error("Há dois itens no mesmo canal.");

  const valores: Record<string, number> = {};
  const por = (id: number, v: number): void => void (valores[String(id)] = v);
  const avisos: string[] = [];
  const presos = new Set(ctx.protegidos);

  for (let c = 1; c <= CANAIS; c++) por(idCanal(c, "mute"), MUTADO);
  for (const f of fs) {
    por(idCanal(f.canal, "fader"), FADER_DO_CANAL);
    for (const e of paraEscritas(f.canal, ajustesDoPreset(f.preset))) por(e.id, e.valor);
  }

  const protegidosNoPalco = canais.filter((c) => presos.has(c)).sort((a, b) => a - b);
  if (protegidosNoPalco.length) avisos.push(`O cadeado está ligado (${textoCanais(protegidosNoPalco)}): ao carregar, a cena não muda ${protegidosNoPalco.length === 1 ? "esse canal, nem deixa ele mudo" : "esses canais, nem deixa eles mudos"}.`);
  const protegidosFora = [...presos].filter((c) => !canais.includes(c)).sort((a, b) => a - b);
  if (protegidosFora.length) avisos.push(`O cadeado está ligado (${textoCanais(protegidosFora, (c) => comNome(ctx, String(c), String(c)))}): ao carregar, ${protegidosFora.length === 1 ? "esse canal fica como estiver" : "esses canais ficam como estiverem"}, mesmo se abertos.`);

  // Retornos: só o envio de quem está no palco. Volume e mute do AUX não entram.
  const destinos = retornosDe(r);
  const retornos: CenaDoAssistente["retornos"] = [];
  destinos.forEach((d, i) => {
    const aux = i + 1;
    if (!d) return;
    if (eSubgrupo(ctx.ler(idAux(aux, "modo_saida")))) {
      avisos.push(`O ${comNome(ctx, `AUX ${aux}`, `aux${aux}`)} está como subgrupo, não como retorno: ficou de fora da cena.`);
      return;
    }
    for (const f of fs) por(idEnvioAux(f.canal, aux), nivelNoRetorno(d, f));
    retornos.push({ aux, destino: d, rotulo: rotuloDoDestino(d, fs) });
  });
  for (let par = 1; par <= TOTAL_AUX / 2; par++) {
    if (parLinkado(ctx.ler(ID_LINK_MAIN), par) && destinos[2 * par - 2] !== destinos[2 * par - 1]) avisos.push(`${nomeDoPar(par)} estão ligados em estéreo na mesa: use a mesma escolha nos dois.`);
  }
  const auxMudos = retornos.map((x) => x.aux).filter((k) => ctx.ler(idAux(k, "mute")) === MUTADO);
  if (auxMudos.length) avisos.push(`${auxMudos.length === 1 ? "Retorno mudo" : "Retornos mudos"} agora: AUX ${lista(auxMudos.map((k) => comNome(ctx, String(k), `aux${k}`)))}. A cena não abre retorno.`);

  // Grupos. Canal protegido mantém o que tem: nem entra nem sai de grupo.
  const grupos: GrupoDaCena[] = [];
  const escolhidos = gruposDe(r);
  for (let k = 1; k <= TOTAL_GRUPOS; k++) {
    const familia = escolhidos[k - 1];
    const dcaBaixa = ctx.ler(idDca(k, "mask_baixa"));
    const dcaAlta = ctx.ler(idDca(k, "mask_alta"));
    const muteBaixa = ctx.ler(idMuteGroup(k, "mask_baixa"));
    const muteAlta = ctx.ler(idMuteGroup(k, "mask_alta"));
    const membrosDca = canaisDoGrupo(dcaBaixa, dcaAlta);
    const membrosMute = canaisDoGrupo(muteBaixa, muteAlta);
    const novos = familia ? fs.filter((f) => f.familia === familia && !presos.has(f.canal)).map((f) => f.canal).sort((a, b) => a - b) : [];
    let dca = false;
    let mute = false;
    if (familia && novos.length && r.usarDca) {
      // O DCA também pode ter mídia, efeitos, retornos ou um canal protegido, que continuam tocando: mudar o volume dele mudaria o som.
      const outros = dcaBaixa === undefined || dcaAlta === undefined || (dcaAlta & ~MASCARA_CH17_24) !== 0;
      if (outros || membrosDca.some((c) => presos.has(c))) {
        avisos.push(`O ${comNome(ctx, `DCA ${k}`, `dca${k}`)} já controla mais coisas além destes canais: ficou de fora da cena.`);
      } else {
        const m = mascaras(novos);
        por(idDca(k, "mask_baixa"), m.baixa);
        por(idDca(k, "mask_alta"), m.alta);
        por(idDca(k, "fader"), FADER_DO_DCA);
        por(idDca(k, "liga"), 1);
        dca = true;
      }
    }
    if (familia && novos.length && r.usarMute) {
      if (muteBaixa === undefined || muteAlta === undefined) {
        avisos.push(`O grupo de mute ${comNome(ctx, String(k), `mute${k}`)} ainda não foi lido da mesa: ficou de fora da cena.`);
      } else {
        const m = mascaras([...novos, ...membrosMute.filter((c) => presos.has(c))]);
        por(idMuteGroup(k, "mask_baixa"), m.baixa);
        // Os bits de cima são da mídia, dos efeitos e dos AUX 1 a 4: ficam como estão.
        por(idMuteGroup(k, "mask_alta"), (muteAlta & ~MASCARA_CH17_24) | m.alta);
        mute = true;
      }
    }
    if (dca || mute) grupos.push({ numero: k, familia: familia as Familia, canais: novos, dca, mute });

    // O que já estava na mesa e pode confundir quem for abrir os canais.
    const depoisMute = mute ? novos : membrosMute.filter((c) => canais.includes(c));
    if (ctx.ler(idMuteGroup(k, "ativar")) === 1 && depoisMute.length) avisos.push(`O grupo de mute ${comNome(ctx, String(k), `mute${k}`)} está ativado agora: desative em Grupos para ouvir ${depoisMute.length === 1 ? "o canal" : "os canais"} dele.`);
    if (!dca && ctx.ler(idDca(k, "liga")) === 1) {
      const presas = membrosDca.filter((c) => canais.includes(c));
      if (presas.length) avisos.push(`O ${comNome(ctx, `DCA ${k}`, `dca${k}`)} continua como está e já controla ${presas.length === 1 ? "o" : "os"} ${textoCanais(presas)}.`);
    }
  }

  // Canais 1 e 2: têm Hi-Z e a troca entre a entrada e o som do USB.
  for (const f of [...fs].sort((a, b) => a.canal - b.canal)) {
    const origem = idOrigem(f.canal);
    if (origem !== undefined) {
      const v = ctx.ler(origem);
      if (f.icone === "playback") avisos.push(`Canal ${f.canal} (${f.nome}): na tela do canal, escolha "Entrada analógica" se o computador usa cabo de áudio, ou "Retorno USB" se usa o cabo USB.${v === undefined ? "" : v === 0 ? " Agora está em Retorno USB." : " Agora está em Entrada analógica."}`);
      else if (v === 0) avisos.push(`Canal ${f.canal} (${f.nome}): está tocando o som do USB. Na tela do canal, mude para "Entrada analógica".`);
    }
    const hiz = idHiz(f.canal);
    if (hiz !== undefined && ctx.ler(hiz) === 1 && !["violao", "guitarra", "baixo"].includes(f.icone)) avisos.push(`Canal ${f.canal} (${f.nome}): o Hi-Z está ligado. Ele é só para violão, guitarra ou baixo ligado direto na mesa.`);
  }

  const ligado48 = (c: number): boolean | undefined => {
    const v = ctx.ler(idCanal(c, "48v"));
    return v === undefined ? undefined : v === 1;
  };
  const sobrando = fs.filter((f) => !f.precisa48 && ligado48(f.canal) === true).map((f) => f.canal).sort((a, b) => a - b);
  if (sobrando.length) avisos.push(`O 48 V está ligado agora em ${textoCanais(sobrando)}, mas você marcou que não precisa. Confira antes de ligar o cabo.`);

  return {
    valores,
    fontes: fs,
    soMudos: Array.from({ length: CANAIS }, (_, i) => i + 1).filter((c) => !canais.includes(c)),
    retornos,
    grupos,
    precisam48: fs.filter((f) => f.precisa48).map((fonte) => ({ fonte, ligado: ligado48(fonte.canal) })),
    avisos,
  };
}

// ---------- guardar as respostas ----------
/** Confere respostas guardadas no aparelho. Devolve `null` se não são deste formato; valores estranhos são descartados. */
export function normalizarRespostas(x: unknown): Respostas | null {
  const o = x as Partial<Respostas> | null;
  if (!o || typeof o !== "object" || o.versao !== 1 || !o.quantidades || typeof o.quantidades !== "object" || !Array.isArray(o.linhas)) return null;
  const quantidades: Quantidades = {};
  for (const { id } of ITENS) {
    const n = quantos(o.quantidades, id);
    if (n > 0) quantidades[id] = n;
  }
  const linhas = o.linhas.flatMap((l): Linha[] => {
    if (!l || typeof l.chave !== "string" || !canalValido(l.canal)) return [];
    return [{ chave: l.chave, canal: l.canal, ...(typeof l.nome === "string" ? { nome: l.nome.slice(0, 30) } : {}), ...(typeof l.precisa48 === "boolean" ? { precisa48: l.precisa48 } : {}) }];
  });
  const familias = FAMILIAS.map((f) => f.id);
  return {
    versao: 1,
    passo: Number.isInteger(o.passo) ? Math.max(0, Math.min(PASSOS.length - 1, o.passo as number)) : 0,
    quantidades,
    linhas: sugerirLinhas(quantidades, linhas),
    canaisEditados: o.canaisEditados === true,
    retornos: Array.isArray(o.retornos) ? Array.from({ length: TOTAL_AUX }, (_, i) => (typeof o.retornos![i] === "string" ? (o.retornos![i] as string) : "")) : null,
    grupos: Array.isArray(o.grupos) ? Array.from({ length: TOTAL_GRUPOS }, (_, i) => familias.find((f) => f === o.grupos![i]) ?? "") : null,
    usarDca: o.usarDca !== false,
    usarMute: o.usarMute !== false,
    nome: typeof o.nome === "string" ? o.nome.slice(0, 35) : "",
    aplicarVisual: o.aplicarVisual === true,
  };
}
