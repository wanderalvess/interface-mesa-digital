// Presets de canal no app direto (sem o PC): os de fábrica vêm do código (gerados do servidor) e os do usuário
// ficam neste aparelho. Mesmas funções e mesmos formatos do servidor (api.presets, api.salvarPreset…), para a
// tela do canal usar uma ou outra sem diferença.
import fabrica from "../api/gerado/presets-fabrica.json";
import { ErroApi } from "../api/rest";
import type { AjustesCanal, Preset, PresetNovo, RespostaPresets } from "../api/tipos";
import { deLeitura, paraEscritas } from "../dominio/ajustesCanal";
import { conexaoAberta } from "./controlador";
import { definir } from "./comandos";
import { lerValor } from "./mesa";

export const CHAVE_PRESETS = "presets_meus";
export const MAX_PRESETS_DO_USUARIO = 200;
/** Pausa entre uma escrita e outra: a mesa recebe 20 mensagens por segundo, como o servidor do PC faz. */
export const PAUSA_ENTRE_ESCRITAS_MS = 55;

const PRESETS_FABRICA = (fabrica as { presets: Preset[] }).presets;

const ehNumero = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

/** Confere o formato (as faixas são limitadas na hora de escrever). Protege contra arquivo importado estragado. */
export function ajustesValidos(a: unknown): a is AjustesCanal {
  const x = a as Partial<AjustesCanal> | null;
  if (!x || typeof x !== "object" || !Array.isArray(x.eq) || x.eq.length !== 5) return false;
  if (!x.eq.every((b) => b && ehNumero(b.freq_hz) && ehNumero(b.ganho_db) && ehNumero(b.q))) return false;
  const g = x.gate;
  const c = x.compressor;
  if (!g || typeof g.ligado !== "boolean" || !ehNumero(g.threshold_db)) return false;
  return !!c && typeof c.ligado === "boolean" && [c.threshold_db, c.ratio, c.attack_ms, c.release_ms, c.ganho_db].every(ehNumero) && (c.ratio_infinito === undefined || typeof c.ratio_infinito === "boolean");
}

function lerMeus(): Preset[] {
  try {
    const dados = JSON.parse(localStorage.getItem(CHAVE_PRESETS) ?? "[]") as unknown;
    if (!Array.isArray(dados)) return [];
    return dados.filter((p): p is Preset => !!p && typeof p.id === "string" && typeof p.nome === "string" && ajustesValidos(p.ajustes));
  } catch {
    return []; // arquivo estragado não derruba o app; o próximo salvar regrava
  }
}

function gravarMeus(lista: Preset[]): void {
  try {
    localStorage.setItem(CHAVE_PRESETS, JSON.stringify(lista));
  } catch {
    throw new ErroApi(507, "Não foi possível guardar o preset neste aparelho (sem espaço).");
  }
}

const slug = (t: string): string =>
  t
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30) || "preset";

export const presetsLocal = {
  async presets(): Promise<RespostaPresets> {
    return { fabrica: PRESETS_FABRICA, meus: lerMeus() };
  },

  async salvarPreset(novo: PresetNovo): Promise<{ sucesso: boolean; preset: Preset }> {
    const nome = novo.nome.trim().slice(0, 40);
    if (!nome) throw new ErroApi(400, "Dê um nome ao preset.");
    if (!ajustesValidos(novo.ajustes)) throw new ErroApi(400, "O preset está incompleto ou com valores inválidos.");
    const meus = lerMeus();
    if (meus.length >= MAX_PRESETS_DO_USUARIO) throw new ErroApi(400, `Limite de ${MAX_PRESETS_DO_USUARIO} presets atingido. Exclua algum antes.`);
    if (meus.some((p) => p.nome.trim().toLowerCase() === nome.toLowerCase())) throw new ErroApi(400, `Já existe um preset chamado "${nome}".`);
    const base = `meu-${slug(nome)}`;
    const ids = new Set(meus.map((p) => p.id));
    let id = base;
    for (let n = 2; ids.has(id); n++) id = `${base}-${n}`;
    const preset: Preset = {
      id,
      fabrica: false,
      nome,
      categoria: (novo.categoria ?? "").trim().slice(0, 30) || "Meus",
      descricao: (novo.descricao ?? "").trim().slice(0, 200),
      ajustes: novo.ajustes,
    };
    gravarMeus([...meus, preset]);
    return { sucesso: true, preset };
  },

  async excluirPreset(id: string): Promise<{ sucesso: boolean }> {
    const meus = lerMeus();
    const restantes = meus.filter((p) => p.id !== id);
    if (restantes.length === meus.length) throw new ErroApi(404, "Preset não encontrado.");
    gravarMeus(restantes);
    return { sucesso: true };
  },

  async ajustesDoCanal(canal: number): Promise<{ canal: number; ajustes: AjustesCanal }> {
    const ajustes = deLeitura(canal, lerValor);
    if (!ajustes) throw new ErroApi(409, "A mesa ainda não foi lida por completo. Espere a conexão e tente de novo.");
    return { canal, ajustes };
  },

  /** Escreve os ajustes no canal, um a um, e devolve o que estava antes (para o Desfazer). */
  async aplicarAjustes(
    canal: number,
    ajustes: AjustesCanal,
    pausaMs: number = PAUSA_ENTRE_ESCRITAS_MS,
  ): Promise<{ sucesso: boolean; escritos: number; anterior: AjustesCanal | null }> {
    if (!ajustesValidos(ajustes)) throw new ErroApi(400, "Ajustes inválidos.");
    if (!conexaoAberta()) throw new ErroApi(503, "A mesa está desconectada.");
    const anterior = deLeitura(canal, lerValor);
    const escritas = paraEscritas(canal, ajustes);
    let escritos = 0;
    for (const e of escritas) {
      if (!conexaoAberta()) throw new ErroApi(503, `A mesa caiu no meio: ${escritos} de ${escritas.length} ajustes foram aplicados.`);
      definir(e.id, e.valor);
      escritos++;
      if (pausaMs > 0 && escritos < escritas.length) await new Promise<void>((r) => setTimeout(r, pausaMs));
    }
    return { sucesso: true, escritos, anterior };
  },
};
