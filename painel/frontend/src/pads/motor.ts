// Pads: fundos sonoros contínuos (sintetizados no próprio aparelho, sem arquivos de áudio). Cada tom é um acorde aberto
// (fundamental, quinta e oitavas, sem terça: serve para tom maior e menor) com osciladores levemente desafinados, filtro
// que respira devagar e um pouco de reverberação. O som sai pela saída de áudio do aparelho (cabo, Bluetooth ou USB).

export const NOMES_NOTAS = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"] as const;

export const FADE_MIN = 1;
export const FADE_MAX = 10;
export const FADE_PADRAO = 4;
export const VOLUME_PADRAO = 0.5;

/** Frequência de uma nota: índice 0 = dó, 9 = lá; oitava 4 tem o lá de 440 Hz. Aceita índices acima de 11 (sobe de oitava). */
export function frequenciaDaNota(indice: number, oitava: number): number {
  return 440 * 2 ** ((indice - 9 + 12 * (oitava - 4)) / 12);
}

/** Curva do volume: perceptivelmente mais gradual que linear, e com teto baixo para nunca saturar a entrada da mesa. */
export function ganhoDoVolume(volume: number): number {
  const v = Math.min(1, Math.max(0, volume));
  return v * v * 0.5;
}

/** Cada parcial: quantos semitons acima da fundamental, em qual oitava e quanto pesa. */
const PARCIAIS: ReadonlyArray<{ extra: number; oitava: number; peso: number }> = [
  { extra: 0, oitava: 2, peso: 0.55 },
  { extra: 0, oitava: 3, peso: 0.45 },
  { extra: 7, oitava: 3, peso: 0.3 },
  { extra: 0, oitava: 4, peso: 0.25 },
  { extra: 7, oitava: 4, peso: 0.12 },
];
const DESAFINACAO_CENTS = 7;

interface Voz {
  saida: GainNode;
  fontes: OscillatorNode[];
}

export class MotorPads {
  private ctx: AudioContext | null = null;
  private entrada!: GainNode;
  private mestre!: GainNode;
  private atual: Voz | null = null;
  private volume = VOLUME_PADRAO;
  /** Índice do tom que está tocando (0 a 11) ou null. */
  notaAtiva: number | null = null;

  constructor(private readonly criar: () => AudioContext = () => new AudioContext()) {}

  private garantir(): AudioContext {
    if (this.ctx) return this.ctx;
    const ctx = this.criar();
    this.mestre = ctx.createGain();
    this.mestre.gain.value = ganhoDoVolume(this.volume);
    this.mestre.connect(ctx.destination);

    this.entrada = ctx.createGain();
    const seco = ctx.createGain();
    seco.gain.value = 0.75;
    const molhado = ctx.createGain();
    molhado.gain.value = 0.4;
    const reverb = ctx.createConvolver();
    reverb.buffer = this.impulso(ctx, 3.5);
    this.entrada.connect(seco);
    seco.connect(this.mestre);
    this.entrada.connect(reverb);
    reverb.connect(molhado);
    molhado.connect(this.mestre);

    this.ctx = ctx;
    return ctx;
  }

  /** Resposta de reverberação gerada na hora: ruído que decai. */
  private impulso(ctx: AudioContext, segundos: number): AudioBuffer {
    const n = Math.floor(ctx.sampleRate * segundos);
    const buffer = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const dados = buffer.getChannelData(c);
      for (let i = 0; i < n; i++) dados[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2.5;
    }
    return buffer;
  }

  private criarVoz(ctx: AudioContext, indice: number, fadeIn: number): Voz {
    const agora = ctx.currentTime;
    const saida = ctx.createGain();
    saida.gain.setValueAtTime(0, agora);
    saida.gain.linearRampToValueAtTime(1, agora + fadeIn);

    const filtro = ctx.createBiquadFilter();
    filtro.type = "lowpass";
    filtro.frequency.value = 1100;
    filtro.Q.value = 0.7;
    // o filtro "respira": a frequência de corte oscila devagar (uma volta a cada ~8 s)
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.12;
    const lfoGanho = ctx.createGain();
    lfoGanho.gain.value = 350;
    lfo.connect(lfoGanho);
    lfoGanho.connect(filtro.frequency);
    lfo.start(agora);

    filtro.connect(saida);
    saida.connect(this.entrada);

    const fontes: OscillatorNode[] = [lfo];
    for (const p of PARCIAIS) {
      const freq = frequenciaDaNota(indice + p.extra, p.oitava);
      for (const cents of [-DESAFINACAO_CENTS, DESAFINACAO_CENTS]) {
        const osc = ctx.createOscillator();
        osc.type = "sawtooth";
        osc.frequency.value = freq;
        osc.detune.value = cents;
        const g = ctx.createGain();
        g.gain.value = p.peso * 0.12;
        osc.connect(g);
        g.connect(filtro);
        osc.start(agora);
        fontes.push(osc);
      }
    }
    return { saida, fontes };
  }

  private encerrar(voz: Voz, fade: number): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    voz.saida.gain.cancelScheduledValues(t);
    voz.saida.gain.setValueAtTime(voz.saida.gain.value, t);
    voz.saida.gain.linearRampToValueAtTime(0, t + fade);
    for (const f of voz.fontes) f.stop(t + fade + 0.1);
    setTimeout(() => voz.saida.disconnect(), (fade + 0.4) * 1000);
  }

  /** Toca o tom. Se outro já tocava, os dois se cruzam em `fade` segundos (sem corte nem silêncio). */
  tocar(indice: number, fade: number): void {
    if (!Number.isInteger(indice) || indice < 0 || indice > 11) throw new Error(`Tom inválido: ${indice}`);
    const f = Math.min(FADE_MAX, Math.max(FADE_MIN, fade));
    const ctx = this.garantir();
    void ctx.resume?.(); // o navegador só libera o som depois de um toque da pessoa
    if (this.notaAtiva === indice) return;
    const antiga = this.atual;
    this.atual = this.criarVoz(ctx, indice, f);
    this.notaAtiva = indice;
    if (antiga) this.encerrar(antiga, f);
  }

  /** Para o pad com saída suave. */
  parar(fade: number): void {
    if (!this.atual || !this.ctx) return;
    this.encerrar(this.atual, Math.min(FADE_MAX, Math.max(FADE_MIN, fade)));
    this.atual = null;
    this.notaAtiva = null;
  }

  definirVolume(volume: number): void {
    this.volume = Math.min(1, Math.max(0, volume));
    if (this.ctx) this.mestre.gain.setTargetAtTime(ganhoDoVolume(this.volume), this.ctx.currentTime, 0.05);
  }
}
