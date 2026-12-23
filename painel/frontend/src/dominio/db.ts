// Conversões de valores da mesa para texto/dB. Porta fiel do app.js antigo.
// Regra do projeto: nível sempre em dB, nunca em porcentagem.
// Calibração do fader e dos envios confirmada na mesa real: dB = (valor - 1200) / 10.

export const MENOS = "−"; // sinal de menos tipográfico (U+2212)
export const MENOS_INFINITO = `${MENOS}∞`;
export const ATRASO_CANAL_MAX = 100; // 10,0 ms: máximo real da mesa (confirmado)
export const BIT_PRE = 0x8000;

const ptBr = (n: number, casas: number): string => n.toFixed(casas).replace(".", ",");
const comSinal = (db: number, casas: number): string => `${db > 0 ? "+" : ""}${ptBr(db, casas)}`;
const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Fader de canal (0..1300): 0 = −∞, 1..499 = abaixo de −70 dB, 1200 = 0 dB, 1300 = +10 dB. */
export function faderParaDbTexto(valor: unknown): string {
  const v = num(valor);
  if (v <= 0) return MENOS_INFINITO;
  if (v < 500) return `< ${MENOS}70 dB`;
  const db = (Math.min(v, 1300) - 1200) / 10;
  return `${comSinal(db, 1)} dB`.replace("-", MENOS);
}

/** Envio para AUX/FX (0..1200). O bit 15 (PRE) não faz parte do nível. */
export function envioParaDbTexto(valor: unknown): string {
  const v = Math.max(0, Math.min(1200, num(valor) & 0x7fff));
  if (v === 0) return MENOS_INFINITO;
  if (v < 500) return `< ${MENOS}70 dB`;
  return `${ptBr((v - 1200) / 10, 1)} dB`.replace("-", MENOS);
}

/** Ganho de uma banda do EQ (centro 500 = 0 dB, passo 0,1 dB). */
export function eqGanhoParaDbTexto(valor: unknown = 500): string {
  const v = valor === undefined || valor === null ? 500 : num(valor);
  const db = (v - 500) / 10;
  return `${comSinal(db, 1)} dB`.replace("-", MENOS);
}

export function eqFreqParaHz(valor: unknown): number {
  return num(valor) & 0x7fff;
}

export function eqQParaTexto(valor: unknown): string {
  return ptBr((num(valor) || 100) / 100, 2);
}

/** Atraso do canal: unidade de 0,1 ms, faixa 0..100. */
export function atrasoParaMsTexto(valor: unknown): string {
  const v = Math.max(0, Math.min(ATRASO_CANAL_MAX, num(valor)));
  return `${ptBr(v / 10, 1)} ms`;
}

export function msParaAtraso(ms: string | number): number {
  const n = parseFloat(String(ms).replace(",", "."));
  if (Number.isNaN(n)) return 0;
  return Math.max(0, Math.min(ATRASO_CANAL_MAX, Math.round(n * 10)));
}

/** Ganho de make-up do compressor: 1200 = 0 dB. */
export function compGanhoParaDb(valor: unknown): number {
  const v = valor === undefined || valor === null ? 1200 : num(valor);
  return (v - 1200) / 10;
}

export function dbParaCompGanho(db: unknown): number {
  return Math.round(1200 + num(db) * 10);
}

/** Threshold do compressor: bit 15 ligado = negativo, magnitude em décimos de dB. */
export function compThresholdParaDb(valor: unknown): number {
  const v = num(valor);
  if (!v) return 0;
  if (v & BIT_PRE) return -(Math.round(v & 0x7fff) / 10);
  return Math.round(v) / 10;
}

/** `limiteDb`: piso aceito (60 nos canais; a saída principal chega a 80). */
export function dbParaCompThreshold(db: unknown, limiteDb = 60): number {
  const v = num(db);
  if (v >= 0) return 0;
  const mag = Math.max(0, Math.min(limiteDb * 10, Math.round(Math.abs(v) * 10)));
  return mag === 0 ? 0 : BIT_PRE | mag;
}

export function compRatioParaTexto(valor: number): string {
  if (valor >= 4000) return "∞"; // firmware 1.0.3: 4000 = Infinity (1.0.2: 6000)
  // "2,5:1", como nos presets: 2,5 dB acima do limiar viram 1 dB
  return `${String(Number((valor / 100).toFixed(2))).replace(".", ",")}:1`;
}

export function gateThresholdParaDb(valor: unknown): number {
  return -num(valor);
}

/** Canal pertence à máscara de grupo (mute group / DCA)? Canais 1..16 na baixa, 17..24 na alta. */
export function canalEstaNaMascara(canal: number, baixa: number, alta: number): boolean {
  if (canal >= 1 && canal <= 16) return Boolean((baixa || 0) & (1 << (canal - 1)));
  if (canal >= 17 && canal <= 24) return Boolean((alta || 0) & (1 << (canal - 17)));
  return false;
}
