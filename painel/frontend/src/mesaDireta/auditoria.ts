// Registro de alterações do app direto: quem mexeu em quê e quando. Fica só neste aparelho (nada é enviado para fora).
// Mexidas seguidas no mesmo parâmetro (arrastar um fader) viram uma linha só.
import { signal } from "@preact/signals";
import type { MensagemCliente } from "../api/tipos";
import ids from "../api/gerado/ids-protocolo.json";
import { faderParaDbTexto } from "../dominio/db";
import { nomeEm, rotuloEm, type Nomes } from "../dominio/nomes";

export interface Registro {
  /** Quando (milissegundos desde 1970). */
  t: number;
  /** Nome do perfil que fez. */
  quem: string;
  /** O que foi feito, em português. */
  acao: string;
  /** Agrupa mexidas seguidas no mesmo parâmetro (não aparece na tela). */
  k?: string;
}

const CHAVE = "auditoria_app_direto";
export const LIMITE_REGISTROS = 500;
const JUNTAR_ATE_MS = 3000;

function ler(): Registro[] {
  try {
    const x = JSON.parse(localStorage.getItem(CHAVE) ?? "[]") as unknown;
    return Array.isArray(x)
      ? x.filter((r): r is Registro => !!r && typeof r.t === "number" && typeof r.quem === "string" && typeof r.acao === "string")
      : [];
  } catch {
    return [];
  }
}

function gravar(lista: Registro[]): void {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(lista));
  } catch {
    /* sem armazenamento: o registro vale só nesta sessão */
  }
}

/** Do mais antigo para o mais novo. */
export const registros = signal<Registro[]>(ler());

/** Anota uma ação. Com a mesma `chave` do último registro, do mesmo perfil e logo em seguida, só atualiza aquele. */
export function registrar(acao: string, quem: string, chave?: string, agora: number = Date.now()): void {
  const lista = registros.peek();
  const ultimo = lista[lista.length - 1];
  let nova: Registro[];
  if (chave && ultimo && ultimo.k === chave && ultimo.quem === quem && agora - ultimo.t <= JUNTAR_ATE_MS) {
    nova = [...lista.slice(0, -1), { t: agora, quem, acao, k: chave }];
  } else {
    nova = [...lista, { t: agora, quem, acao, ...(chave ? { k: chave } : {}) }];
    if (nova.length > LIMITE_REGISTROS) nova = nova.slice(nova.length - LIMITE_REGISTROS);
  }
  registros.value = nova;
  gravar(nova);
}

export function limparRegistros(): void {
  registros.value = [];
  gravar([]);
}

// ---------- Descrição dos parâmetros da mesa em português ----------

interface Desc {
  quem: string;
  /** Chave do nome dado pela pessoa ("3", "aux1", "dca1", "master"); vazia = não tem nome. */
  nome: string;
  campo: string;
}

let indice: Map<number, Desc> | null = null;

function montarIndice(): Map<number, Desc> {
  const m = new Map<number, Desc>();
  const lista = (nome: (i: number) => string, rotulo: (i: number) => string, grupo: Record<string, unknown>): void => {
    for (const [campo, valores] of Object.entries(grupo)) {
      if (!Array.isArray(valores)) continue;
      valores.forEach((id, i) => {
        if (typeof id === "number") m.set(id, { quem: rotulo(i), nome: nome(i), campo });
      });
    }
  };
  const g = ids as unknown as Record<string, Record<string, unknown>>;
  lista((i) => String(i + 1), (i) => `CH ${i + 1}`, g.canal!);
  lista((i) => `aux${i + 1}`, (i) => `AUX ${i + 1}`, g.aux!);
  lista((i) => `dca${i + 1}`, (i) => `DCA ${i + 1}`, g.dca!);
  lista(() => "", (i) => (i === 0 ? "DIGI L" : "DIGI R"), g.digi!);
  lista(() => "", (i) => `FX${i + 1}`, g.fx!);
  for (const [campo, id] of Object.entries(g.master!)) {
    const lado = campo.slice(-1); // "fader_l", "mute_r"
    if (typeof id === "number") m.set(id, { quem: `Master ${lado.toUpperCase()}`, nome: `master_${lado}`, campo });
  }
  return m;
}

/** Texto da alteração de um parâmetro: "CH 3 (Tom 1) volume −10,0 dB", "CH 3 mutado"... Parâmetro desconhecido: null. */
export function descreverAlteracao(id: number, valor: number, nomes: Nomes = {}): { texto: string; chave: string } | null {
  indice ??= montarIndice();
  const achado = indice.get(id);
  if (!achado) return null;
  // o lado da saída sem nome próprio usa o da saída inteira, como nas telas
  const chaveDoNome = achado.nome.startsWith("master_") && !nomeEm(nomes, achado.nome) ? "master" : achado.nome;
  const d = { ...achado, quem: rotuloEm(nomes, achado.quem, chaveDoNome) };
  const chave = String(id);
  const c = d.campo;
  if (c === "fader" || c === "master_fader" || c === "fader_l" || c === "fader_r") return { texto: `${d.quem} volume ${faderParaDbTexto(valor)}`, chave };
  if (c === "mute" || c === "mute_l" || c === "mute_r") return { texto: `${d.quem} ${valor === 0 ? "mutado" : "aberto"}`, chave };
  if (c === "solo") return { texto: `${d.quem} solo ${valor ? "ligado" : "desligado"}`, chave };
  if (c === "48v") return { texto: `${d.quem} 48 V ${valor ? "ligado" : "desligado"}`, chave };
  if (/^aux\d$/.test(c)) return { texto: `${d.quem} envio para ${rotuloEm(nomes, c.toUpperCase().replace("AUX", "AUX "), c)}`, chave };
  return { texto: `${d.quem} ajuste de ${c.replace(/_/g, " ")}`, chave };
}

/** Anota o que uma mensagem de comando faz, com os nomes dados até ali (as que não mudam nada, como "tela_ativa", são ignoradas). */
export function auditarMensagem(msg: MensagemCliente, quem: string, demo: boolean, nomes: Nomes = {}): void {
  const canal = (c: number) => rotuloEm(nomes, `CH ${c}`, String(c));
  const dca = (k: number) => rotuloEm(nomes, `DCA ${k}`, `dca${k}`);
  const grupo = (k: number) => rotuloEm(nomes, `Grupo de mute ${k}`, `mute${k}`);
  const marca = demo ? " (demonstração)" : "";
  switch (msg.tipo) {
    case "definir": {
      const d = descreverAlteracao(msg.id, msg.valor, nomes);
      registrar(`${d?.texto ?? `parâmetro 0x${msg.id.toString(16)}`}${marca}`, quem, d?.chave ?? String(msg.id));
      return;
    }
    case "silenciar_tudo":
      registrar(`Silenciar tudo${marca}`, quem);
      return;
    case "desmutar_tudo":
      registrar(`Desmutar tudo${marca}`, quem);
      return;
    case "eq_canal_zerar_ganhos":
      registrar(`${canal(msg.canal)} EQ: ganhos zerados${marca}`, quem);
      return;
    case "dca_alternar_canal":
      registrar(`${dca(msg.dca)}: ${canal(msg.canal)} adicionado/retirado${marca}`, quem);
      return;
    case "dca_limpar":
      registrar(`${dca(msg.dca)} esvaziado${marca}`, quem);
      return;
    case "mute_group_alternar_canal":
      registrar(`${grupo(msg.grupo)}: ${canal(msg.canal)} adicionado/retirado${marca}`, quem);
      return;
    case "mute_group_limpar":
      registrar(`${grupo(msg.grupo)} esvaziado${marca}`, quem);
      return;
    case "renomear_canal":
      registrar(`CH ${msg.canal} renomeado para "${msg.nome}"${marca}`, quem);
      return;
    case "comando_media":
      registrar(`Mídia: ${msg.comando}${marca}`, quem);
      return;
    default:
      return;
  }
}

export function formatarQuando(t: number): string {
  return new Date(t).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

/** Só para teste: volta ao começo. */
export function reiniciarAuditoria(): void {
  try {
    localStorage.removeItem(CHAVE);
  } catch {
    /* ignora */
  }
  registros.value = [];
  indice = null;
}
