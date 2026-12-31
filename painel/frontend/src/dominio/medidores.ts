// Medidores de nível. O servidor manda a posição 0..1 na escala do app original
// (−30 dB embaixo, +14 dB em cima; ±2 dB). Aqui só há contas: quem desenha é o componente,
// fora do ciclo do Preact.

export const DB_MIN = -30;
export const DB_MAX = 14;
export const PICO_SEGURA_MS = 2000;
export const CLIP_SEGURA_MS = 2000;

export const limitar01 = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);

/** Texto do nível em dB (nunca %). 0 = sem sinal. */
export function nivelTexto(pos: number): string {
  if (pos <= 0) return "Sem sinal";
  const db = Math.round(DB_MIN + pos * (DB_MAX - DB_MIN));
  return `${db > 0 ? "+" : ""}${db} dB`.replace("-", "−");
}

export interface EstadoMedidor {
  nivel: number;
  pico: number;
  tempoPico: number;
  clipAte: number;
}

export const medidorVazio = (): EstadoMedidor => ({ nivel: 0, pico: 0, tempoPico: 0, clipAte: 0 });

/** Atualiza nível, pico (segura 2 s) e "estourou" (acende 2 s ao chegar no topo). */
export function atualizarMedidor(m: EstadoMedidor, valor: number, agora: number): EstadoMedidor {
  const nivel = limitar01(valor);
  let { pico, tempoPico, clipAte } = m;
  if (nivel >= pico || agora - tempoPico > PICO_SEGURA_MS) {
    pico = nivel;
    tempoPico = agora;
  }
  if (nivel >= 1) clipAte = agora + CLIP_SEGURA_MS;
  return { nivel, pico, tempoPico, clipAte };
}

/** Zonas do medidor: normal até −12 dB, atenção até 0 dB, perigo acima. Além da cor, a tela marca os dois limites com risquinhos. */
export type Zona = "normal" | "atencao" | "perigo";
export function zonaDoNivel(pos: number): Zona {
  const db = DB_MIN + limitar01(pos) * (DB_MAX - DB_MIN);
  return db > 0 ? "perigo" : db > -12 ? "atencao" : "normal";
}
/** Posição (0..1) de um nível em dB na escala do medidor. */
export const posDoDb = (db: number): number => (db - DB_MIN) / (DB_MAX - DB_MIN);

/** Silêncio na escala do gate e do compressor. */
export const SEM_SOM_DB = -80;
/** Byte "sem sinal" do medidor da mesa (181) em dB. */
const SEM_SINAL_DB = -71;

/**
 * Nível em dB de uma entrada (1..24 = canal, 25 = DIGI) sem o corte de −30 dB da barrinha: o gate trabalha abaixo disso.
 * Servidor antigo não manda `nivel_db`; aí vale a barrinha, que não enxerga abaixo de −30 dB.
 */
export function nivelDbDaEntrada(msg: { [chave: string]: unknown } | null, entrada: number): number {
  const lista = msg?.nivel_db;
  if (Array.isArray(lista)) {
    const v: unknown = lista[entrada - 1];
    return typeof v === "number" && v > SEM_SINAL_DB ? Math.min(0, v) : SEM_SOM_DB;
  }
  const pos = nivelDaFonte(msg, entrada === 25 ? "digi" : String(entrada));
  return pos <= 0 ? SEM_SOM_DB : Math.min(0, DB_MIN + pos * (DB_MAX - DB_MIN));
}

export const estourou = (m: EstadoMedidor, agora: number): boolean => agora < m.clipAte;

/** Lê o nível de uma fonte na mensagem "medidores": "1".."24", "aux1".."aux8", "digi" (maior entre L e R), "digi_l", "digi_r". */
export function nivelDaFonte(msg: { [chave: string]: unknown } | null, fonte: string): number {
  if (!msg) return 0;
  if (fonte.startsWith("digi")) {
    const d = Array.isArray(msg.digi) ? msg.digi : [0, 0];
    if (fonte === "digi_l") return limitar01(d[0]);
    if (fonte === "digi_r") return limitar01(d[1]);
    return Math.max(limitar01(d[0]), limitar01(d[1]));
  }
  if (fonte === "master_l" || fonte === "master_r") {
    const m = Array.isArray(msg.master) ? msg.master : [0, 0];
    return limitar01(m[fonte === "master_l" ? 0 : 1]);
  }
  if (fonte === "fx1" || fonte === "fx2") {
    const fx = (msg.fx ?? {}) as Record<string, unknown>;
    return limitar01(fx[fonte.slice(2)]);
  }
  if (/^aux[1-8]$/.test(fonte)) {
    const aux = (msg.aux ?? {}) as Record<string, unknown>;
    return limitar01(aux[fonte.slice(3)]);
  }
  const canais = (msg.canais ?? {}) as Record<string, unknown>;
  return limitar01(canais[fonte]);
}
