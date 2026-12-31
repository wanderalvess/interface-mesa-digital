// Equalizador: curva de resposta e conversão entre a tela (x, y) e os valores da mesa.
// Mesma fórmula do app.js antigo (aproximação visual; a mesa é quem processa o som).

export const EQ_GANHO_MIN = 380; // −12,0 dB
export const EQ_GANHO_MAX = 620; // +12,0 dB
export const EQ_GANHO_ZERO = 500; // 0,0 dB
export const EQ_Q_MIN = 10;
export const EQ_Q_MAX = 1000;
export const EQ_FREQ_MIN = 20;
export const EQ_FREQ_MAX = 20000;
export const BIT_DESLIGADA = 0x8000;

/** Frequências padrão quando a mesa ainda não informou (só para desenhar). */
export const FREQ_PADRAO_CANAL = [100, 400, 1000, 3000, 10000];
export const FREQ_PADRAO_MASTER = [63, 150, 400, 1000, 2500, 6300, 16000];

/** Bandas do GEQ (15, de 25 Hz a 12 kHz). */
export const GEQ_FREQS = ["25", "40", "63", "100", "163", "250", "400", "630", "1k", "1,6k", "2,5k", "4k", "6,3k", "10k", "12k"];
export const GEQ_BANDAS = 15;

export interface BandaEq {
  /** Número da banda (1..N). */
  b: number;
  f: number;
  gDb: number;
  q: number;
  desligada?: boolean;
  /** Formato do filtro (firmware 1.0.3): sino (padrão), prateleira de graves (banda 1) ou de agudos (banda 5). */
  forma?: FormaBanda;
}

export type FormaBanda = "sino" | "prateleira-graves" | "prateleira-agudos";

/** Valor do tipo da banda na mesa: 7 = sino; 6 = prateleira de graves (banda 1); 5 = prateleira de agudos (banda 5). */
export const TIPO_BANDA_SINO = 7;
export const TIPO_PRATELEIRA: Readonly<Record<number, number>> = { 1: 6, 5: 5 };

export function formaDoTipo(banda: number, tipo: number | undefined): FormaBanda {
  if (tipo === undefined || tipo === TIPO_BANDA_SINO) return "sino";
  if (banda === 1 && tipo === TIPO_PRATELEIRA[1]) return "prateleira-graves";
  if (banda === 5 && tipo === TIPO_PRATELEIRA[5]) return "prateleira-agudos";
  return "sino";
}

/** A banda aceita o formato prateleira? Só a 1 (graves) e a 5 (agudos). */
export const bandaTemPrateleira = (banda: number): boolean => banda in TIPO_PRATELEIRA;

/** Ganho (dB) da curva na frequência f, somando as bandas e o corta-graves (HP). */
export function ganhoEqEm(f: number, bandas: BandaEq[], hp = 20, lp = 20000): number {
  let g = 0;
  for (const b of bandas) {
    if (!b.desligada && b.gDb !== 0 && b.f > 0) {
      if (b.forma === "prateleira-graves" || b.forma === "prateleira-agudos") {
        // Prateleira: o ganho vale de um lado da frequência e some do outro, de forma suave (a inclinação segue o Q).
        const e = 4 * Math.max(0.5, Math.min(2, b.q));
        g += b.forma === "prateleira-graves" ? b.gDb / (1 + Math.pow(f / b.f, e)) : b.gDb / (1 + Math.pow(b.f / f, e));
      } else {
        const r = b.q * (f / b.f - b.f / f);
        g += b.gDb / (1 + r * r);
      }
    }
  }
  if (hp > 20 && f < hp) g -= 24 * Math.log2(hp / f);
  if (lp < 20000 && f > lp) g -= 24 * Math.log2(f / lp);
  return g;
}

export const ganhoParaDb = (v: number): number => (v - EQ_GANHO_ZERO) / 10;
export const dbParaGanho = (db: number): number => Math.round(Math.max(EQ_GANHO_MIN, Math.min(EQ_GANHO_MAX, EQ_GANHO_ZERO + db * 10)));

/** Posição horizontal (0..largura) de uma frequência, em escala logarítmica de 20 Hz a 20 kHz. */
export function xDaFreq(f: number, largura: number): number {
  const p = (Math.log10(Math.max(EQ_FREQ_MIN, f)) - Math.log10(EQ_FREQ_MIN)) / 3;
  return Math.max(0, Math.min(largura, p * largura));
}

/** Igual a `freqDoX`, sem arredondar para Hz inteiro: os sliders usam esta e deixam `valorDeHz` arredondar (décimos de Hz abaixo de 100 Hz). Com Hz inteiro, um passo do teclado perto de 74 Hz voltava ao mesmo valor e o controle não saía do lugar. */
export function hzDoX(x: number, largura: number): number {
  const p = Math.max(0, Math.min(1, x / largura));
  return Math.pow(10, Math.log10(EQ_FREQ_MIN) + p * 3);
}

export function freqDoX(x: number, largura: number): number {
  const p = Math.max(0, Math.min(1, x / largura));
  return Math.round(Math.pow(10, Math.log10(EQ_FREQ_MIN) + p * 3));
}

/** Escala vertical: ±faixaDb ocupa a altura entre topo e base. */
export function yDoDb(db: number, topo: number, base: number, faixaDb = 15): number {
  const meio = (topo + base) / 2;
  return meio - (db / faixaDb) * ((base - topo) / 2);
}

export function dbDoY(y: number, topo: number, base: number, faixaDb = 15): number {
  const meio = (topo + base) / 2;
  return ((meio - y) / ((base - topo) / 2)) * faixaDb;
}

/**
 * Frequência de uma banda do EQ (canal, AUX e retorno FX). Abaixo de 100 Hz a mesa guarda o valor com o bit 15 ligado e em
 * décimos de hertz (33568 = 80,0 Hz, conferido arrastando o fader do app em 2026-12-14); de 100 Hz para cima, em Hz inteiros
 * (400, 2500, 12000). O bit 15 NÃO quer dizer "banda desligada" (a banda tem só o bypass geral do EQ).
 */
export function hzDaMesa(valor: number): number {
  return valor & BIT_DESLIGADA ? (valor & 0x7fff) / 10 : valor;
}

/** Valor a escrever na mesa para uma frequência em Hz (20 a 20000), no mesmo formato que o app original usa. */
export function valorDeHz(hz: number): number {
  const h = Math.max(EQ_FREQ_MIN, Math.min(EQ_FREQ_MAX, hz));
  return h < 100 ? BIT_DESLIGADA | Math.round(h * 10) : Math.round(h);
}

/** Só para o HP/LP: frequência nova preservando o bit 15 que a mesa já tinha (nas bandas use `valorDeHz`). */
export function freqComBit(hz: number, atual: number | undefined): number {
  const f = Math.round(Math.max(EQ_FREQ_MIN, Math.min(EQ_FREQ_MAX, hz)));
  return (f & 0x7fff) | ((atual ?? 0) & BIT_DESLIGADA);
}

export function bandaDesligada(valorFreq: number | undefined): boolean {
  return Boolean((valorFreq ?? 0) & BIT_DESLIGADA);
}

const limitarGeq = (v: number): number => Math.max(EQ_GANHO_MIN, Math.min(EQ_GANHO_MAX, Math.round(v)));

/**
 * Fader do GEQ: o valor muda pelo quanto o dedo andou, a partir de onde estava (nunca pula para onde se tocou).
 * O curso inteiro da trilha vale os 24 dB; `deltaPx` positivo = para cima (vertical) ou para a direita (horizontal).
 */
export function geqValorArrastado(inicial: number, deltaPx: number, comprimentoPx: number): number {
  if (comprimentoPx <= 0) return limitarGeq(inicial);
  return limitarGeq(inicial + (deltaPx / comprimentoPx) * (EQ_GANHO_MAX - EQ_GANHO_MIN));
}

/** Teclado no fader do GEQ: setas 0,5 dB, Page Up/Down 3 dB, Home = +12, End = −12, 0 ou Delete = 0 dB. null = tecla sem uso. */
export function geqValorTecla(valor: number, tecla: string): number | null {
  switch (tecla) {
    case "ArrowUp":
    case "ArrowRight":
      return limitarGeq(valor + 5);
    case "ArrowDown":
    case "ArrowLeft":
      return limitarGeq(valor - 5);
    case "PageUp":
      return limitarGeq(valor + 30);
    case "PageDown":
      return limitarGeq(valor - 30);
    case "Home":
      return EQ_GANHO_MAX;
    case "End":
      return EQ_GANHO_MIN;
    case "0":
    case "Delete":
    case "Backspace":
      return EQ_GANHO_ZERO;
    default:
      return null;
  }
}

/** Posição do GEQ na trilha, de 0 (−12 dB) a 1 (+12 dB). */
export const geqFracao = (valor: number): number => (limitarGeq(valor) - EQ_GANHO_MIN) / (EQ_GANHO_MAX - EQ_GANHO_MIN);

/** Texto do GEQ: "+1,5", "0,0", "−3,0" (sem "dB", cabe embaixo da barrinha). */
export function geqTextoDb(valor: number): string {
  const db = (valor - EQ_GANHO_ZERO) / 10;
  const t = Math.abs(db).toFixed(1).replace(".", ",");
  return db === 0 ? "0,0" : (db > 0 ? "+" : "−") + t;
}

export function hzTexto(hz: number): string {
  if (hz >= 1000) return `${(hz / 1000).toFixed(hz % 1000 === 0 ? 0 : 1).replace(".", ",")} kHz`;
  return `${Number.isInteger(hz) ? hz : hz.toFixed(1).replace(".", ",")} Hz`;
}

/** Caminho SVG da curva (d), com `passos` pontos. */
export function caminhoCurva(bandas: BandaEq[], largura: number, topo: number, base: number, hp = 20, lp = 20000, passos = 120): string {
  let d = "";
  for (let i = 0; i <= passos; i++) {
    const x = (i / passos) * largura;
    const f = hzDoX(x, largura); // sem arredondar: em Hz inteiro o corte dos graves saía em degraus
    const y = Math.max(topo - 6, Math.min(base + 6, yDoDb(ganhoEqEm(f, bandas, hp, lp), topo, base)));
    d += `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)} `;
  }
  return d.trim();
}
