// RTA no próprio aparelho: porta de painel/servidor/medicao.py (espectro de 1/3 de oitava e
// detecção de microfonia). Só cálculo, sem áudio: quem captura o microfone chama estas funções.
// Tudo em dBFS: uma senoide de amplitude 1 dá 0 dBFS.

export const FS_PADRAO = 48000;

/** Centros de 1/3 de oitava (série ISO), de 25 Hz a 20 kHz. */
export const CENTROS_TERCO: number[] = [
  25, 31.5, 40, 50, 63, 80, 100, 125, 160, 200, 250, 315, 400, 500, 630, 800,
  1000, 1250, 1600, 2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500,
  16000, 20000,
];

export const EXCESSO_MICROFONIA_DB = 20.0; // quanto o pico precisa se destacar do entorno
export const PISO_MICROFONIA_DBFS = -65.0; // abaixo disso é ruído, não microfonia
export const LEITURAS_PARA_AVISAR = 5; // o mesmo tom precisa persistir
export const TOLERANCIA_FREQ = 0.03; // 3 %: é o mesmo tom
export const LEITURAS_TOM_FIRME = 12; // tom estável por ≈ 3 s também é suspeito
export const LEITURAS_SEM_TOM = 3; // um tom pode sumir por até 3 leituras (alto-falante e sala oscilam) sem perder a contagem

/** Lê uma posição que já sabemos existir (os índices são calculados dentro do próprio array). */
function at(a: ArrayLike<number>, i: number): number {
  return a[i] ?? 0;
}

/** Janela de Hann simétrica, igual a numpy.hanning(n). */
function janelaHann(n: number): Float64Array {
  const w = new Float64Array(n);
  for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
  return w;
}

/**
 * FFT de raiz 2 (Cooley-Tukey, iterativa). O tamanho precisa ser potência de 2.
 * Trabalha no lugar: re e im são alterados.
 */
function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = at(re, i);
      re[i] = at(re, j);
      re[j] = tr;
      const ti = at(im, i);
      im[i] = at(im, j);
      im[j] = ti;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k;
        const b = a + len / 2;
        const rb = at(re, b);
        const ib = at(im, b);
        const tr = rb * cr - ib * ci;
        const ti = rb * ci + ib * cr;
        re[b] = at(re, a) - tr;
        im[b] = at(im, a) - ti;
        re[a] = at(re, a) + tr;
        im[a] = at(im, a) + ti;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
}

/** Potência por bin (mesma normalização de medicao.py), só da metade positiva do espectro. */
function potenciaPorBin(x: Float64Array, janela: Float64Array): Float64Array {
  const n = x.length;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let i = 0; i < n; i++) re[i] = at(x, i) * at(janela, i);
  fft(re, im);
  const somaJanela = janela.reduce((s, v) => s + v, 0);
  const metade = n / 2 + 1;
  const pot = new Float64Array(metade);
  for (let k = 0; k < metade; k++) {
    const mag = Math.hypot(at(re, k), at(im, k)) / (somaJanela / 2);
    pot[k] = mag * mag;
  }
  return pot;
}

function mediaSemDC(sinal: ArrayLike<number>): Float64Array {
  const x = Float64Array.from(sinal);
  let soma = 0;
  for (let i = 0; i < x.length; i++) soma += at(x, i);
  const media = soma / x.length;
  for (let i = 0; i < x.length; i++) x[i] = at(x, i) - media;
  return x;
}

export interface EspectroTerco {
  centros: number[];
  /** Nível por banda em dBFS; null quando a banda passa da metade da taxa de amostragem. */
  db: Array<number | null>;
  pico_dbfs: number;
}

/** Nível por banda de 1/3 de oitava. O tamanho do sinal precisa ser potência de 2 (ex.: 16384). */
export function espectroTercoOitava(sinal: ArrayLike<number>, fs = FS_PADRAO): EspectroTerco {
  if (sinal.length < 1024) throw new Error("Pouco áudio para analisar.");
  const n = sinal.length;
  if ((n & (n - 1)) !== 0) throw new Error("O tamanho do bloco precisa ser potência de 2.");
  const x = mediaSemDC(sinal);
  const janela = janelaHann(n);
  const pot = potenciaPorBin(x, janela);
  const somaJanela2 = janela.reduce((s, v) => s + v * v, 0);
  const somaJanela = janela.reduce((s, v) => s + v, 0);
  // Largura de banda equivalente da janela (em bins): sem isto a soma conta o vazamento duas vezes.
  const enbw = (n * somaJanela2) / (somaJanela * somaJanela);

  const db: Array<number | null> = CENTROS_TERCO.map((fc) => {
    const f1 = fc / 2 ** (1 / 6);
    const f2 = fc * 2 ** (1 / 6);
    if (f2 > fs / 2) return null;
    let p = 0;
    for (let k = 0; k < pot.length; k++) {
      const f = (k * fs) / n;
      if (f >= f1 && f < f2) p += at(pot, k);
    }
    p /= enbw;
    return Math.round(10 * Math.log10(p + 1e-14) * 10) / 10;
  });

  let pico = 0;
  for (let i = 0; i < n; i++) pico = Math.max(pico, Math.abs(at(x, i)));
  return {
    centros: CENTROS_TERCO,
    db,
    pico_dbfs: Math.round(20 * Math.log10(pico + 1e-9) * 10) / 10,
  };
}

export interface Tom {
  freq: number;
  db: number;
}

/** Tons que se destacam do entorno (candidatos a microfonia), de 100 Hz a 10 kHz. */
export function tonsDestacados(sinal: ArrayLike<number>, fs = FS_PADRAO): Tom[] {
  if (sinal.length < 4096) return [];
  const n = sinal.length;
  if ((n & (n - 1)) !== 0) throw new Error("O tamanho do bloco precisa ser potência de 2.");
  const x = mediaSemDC(sinal);
  const janela = janelaHann(n);
  const pot = potenciaPorBin(x, janela);
  const m = pot.length;
  const db = new Float64Array(m);
  for (let k = 0; k < m; k++) db[k] = 10 * Math.log10(at(pot, k) + 1e-14);

  // Mediana móvel de 41 bins, com borda replicada (igual ao np.pad mode="edge").
  const largura = 41;
  const meia = largura >> 1;
  const base = new Float64Array(m);
  const janelaTmp = new Float64Array(largura);
  for (let k = 0; k < m; k++) {
    for (let j = 0; j < largura; j++) {
      const idx = Math.min(m - 1, Math.max(0, k + j - meia));
      janelaTmp[j] = at(db, idx);
    }
    janelaTmp.sort();
    base[k] = at(janelaTmp, meia);
  }

  const achados: Tom[] = [];
  for (let i = 2; i < m - 2; i++) {
    const f = (i * fs) / n;
    if (f < 100 || f > 10000) continue;
    const nivel = at(db, i);
    const excesso = nivel - at(base, i);
    const maximoVizinho = Math.max(...[-2, -1, 0, 1, 2].map((d) => at(db, i + d)));
    if (excesso >= EXCESSO_MICROFONIA_DB && nivel >= PISO_MICROFONIA_DBFS && nivel === maximoVizinho) {
      achados.push({ freq: f, db: nivel });
    }
  }
  return achados;
}

/** Centro de 1/3 de oitava mais próximo da frequência (em escala logarítmica). */
export function centroTercoMaisProximo(freq: number): number {
  let melhor = CENTROS_TERCO[0] ?? 25;
  let menor = Infinity;
  for (const c of CENTROS_TERCO) {
    const d = Math.abs(Math.log2(freq / c));
    if (d < menor) {
      menor = d;
      melhor = c;
    }
  }
  return melhor;
}

export interface AvisoMicrofonia {
  freq: number;
  db: number;
  subindo: boolean;
  banda_eq: number;
}

interface Trilha {
  freq: number;
  db: number;
  db_inicio: number;
  leituras: number;
  /** Leituras seguidas em que o tom não apareceu. */
  faltas: number;
}

/** Acompanha os tons ao longo das leituras: um tom que fica e cresce é microfonia. */
export class DetectorMicrofonia {
  private trilhas: Trilha[] = [];

  reiniciar(): void {
    this.trilhas = [];
  }

  atualizar(sinal: ArrayLike<number>, fs = FS_PADRAO): AvisoMicrofonia[] {
    const novas: Trilha[] = [];
    const usadas = new Set<Trilha>();
    for (const pico of tonsDestacados(sinal, fs)) {
      const trilha = this.trilhas.find((t) => !usadas.has(t) && Math.abs(pico.freq / t.freq - 1) <= TOLERANCIA_FREQ);
      if (!trilha) {
        novas.push({ freq: pico.freq, db: pico.db, db_inicio: pico.db, leituras: 1, faltas: 0 });
      } else {
        usadas.add(trilha);
        trilha.freq = pico.freq;
        trilha.db = pico.db;
        trilha.leituras += 1;
        trilha.faltas = 0;
        novas.push(trilha);
      }
    }
    // Tom que sumiu nesta leitura continua por até LEITURAS_SEM_TOM leituras; depois disso, cai.
    for (const t of this.trilhas) {
      if (usadas.has(t)) continue;
      t.faltas += 1;
      if (t.faltas <= LEITURAS_SEM_TOM) novas.push(t);
    }
    this.trilhas = novas.slice(0, 20);
    const avisos: AvisoMicrofonia[] = [];
    for (const t of this.trilhas) {
      if (t.faltas > 0) continue; // só avisa o que está presente nesta leitura
      const subindo = t.db - t.db_inicio >= 3.0;
      if ((t.leituras >= LEITURAS_PARA_AVISAR && subindo) || t.leituras >= LEITURAS_TOM_FIRME) {
        avisos.push({
          freq: Math.round(t.freq * 10) / 10,
          db: Math.round(t.db * 10) / 10,
          subindo,
          banda_eq: centroTercoMaisProximo(t.freq),
        });
      }
    }
    return avisos.sort((a, b) => b.db - a.db).slice(0, 3);
  }
}
