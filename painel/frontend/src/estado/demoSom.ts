import { effect, signal } from "@preact/signals";
import { idCanal, ID_MASTER } from "../dominio/ids";
import {
  CANAIS_COM_SOM, COMPASSOS, PASSOS_POR_COMPASSO, PASSOS_TOTAL, PROGRESSAO, SEGUNDOS_POR_PASSO, VOLUME_INICIAL,
  frequenciaDaNota, ganhoDoCanal, ganhoDoFader, ganhoDoMute, nivelDbDe, passosDaVoz, posicaoDoMedidor, rmsDe, vozDoCanal, type Voz,
} from "../dominio/demoSom";
import { gateThresholdParaDb } from "../dominio/db";
import { FECHADO_DB, andarGate, portaAberta, type PortaDoGate } from "../dominio/gate";
import { gruposQueMutam } from "./gruposMute";
import { publicarMedidores, zerarMedidores } from "./medidores";
import { modoDemo, valorDe } from "./mesa";

// Demonstração com som: no Modo Demonstração o navegador toca uma música de treino sintetizada,
// um instrumento por canal. Fader, mute e gate de cada canal (e o mestre) mudam o que se ouve, e os
// medidores seguem o som que está saindo (depois do fader e do mute). Nada vai para a mesa.

/** Volume do canal na demonstração: fader, mute do canal e grupos de mute ativos. */
export function ganhoDemoDoCanal(n: number): number {
  const mute = gruposQueMutam(n).length > 0 ? 0 : valorDe(idCanal(n, "mute")).value;
  return ganhoDoCanal(valorDe(idCanal(n, "fader")).value, mute, 1);
}

/** Tocando agora. O controlador ignora os medidores do servidor enquanto isto for verdadeiro. */
export const somDemoTocando = signal(false);
export const volumeDemo = signal(VOLUME_INICIAL);

interface Canal {
  numero: number;
  voz: Voz;
  entrada: GainNode;
  /** Escuta o som antes do fader: é por ele que o gate decide. */
  escuta: AnalyserNode;
  escutado: number;
  gate: GainNode;
  porta: PortaDoGate;
  nivel: GainNode;
  analisador: AnalyserNode;
  amostras: Float32Array<ArrayBuffer>;
  /** Último nível mostrado (0..1): o medidor sobe na hora e desce devagar, como o de uma mesa. */
  mostrado: number;
}

interface Motor {
  ctx: AudioContext;
  saida: GainNode;
  mestre: GainNode;
  canais: Canal[];
  ruido: AudioBuffer;
  passo: number;
  proximoPasso: number;
  relogio: ReturnType<typeof setInterval>;
  medidor: ReturnType<typeof setInterval>;
  gates: ReturnType<typeof setInterval>;
  pararEfeito: () => void;
}

let motor: Motor | null = null;

/** Medidores a 20 Hz; cada leitura mantém 80% do nível anterior (cai em ~0,5 s). */
const INTERVALO_MEDIDOR_MS = 50;
const QUEDA_DO_MEDIDOR = 0.8;

export const somDemoDisponivel = (): boolean =>
  typeof window !== "undefined" && (typeof AudioContext !== "undefined" || "webkitAudioContext" in window);

function criarRuido(ctx: AudioContext): AudioBuffer {
  const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

function envelope(ctx: AudioContext, destino: AudioNode, t: number, pico: number, ataque: number, duracao: number): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(pico, t + ataque);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duracao);
  g.connect(destino);
  return g;
}

function tom(ctx: AudioContext, destino: AudioNode, t: number, tipo: OscillatorType, f0: number, f1: number, pico: number, dur: number): void {
  const o = ctx.createOscillator();
  o.type = tipo;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.6);
  o.connect(envelope(ctx, destino, t, pico, 0.005, dur));
  o.start(t);
  o.stop(t + dur + 0.05);
}

function rajada(m: Motor, destino: AudioNode, t: number, filtro: BiquadFilterType, freq: number, pico: number, dur: number): void {
  const fonte = m.ctx.createBufferSource();
  fonte.buffer = m.ruido;
  const f = m.ctx.createBiquadFilter();
  f.type = filtro;
  f.frequency.value = freq;
  fonte.connect(f);
  f.connect(envelope(m.ctx, destino, t, pico, 0.002, dur));
  fonte.start(t, Math.random() * 0.5);
  fonte.stop(t + dur + 0.05);
}

function nota(m: Motor, destino: AudioNode, t: number, midi: number, tipo: OscillatorType, pico: number, dur: number, corte: number): void {
  const o = m.ctx.createOscillator();
  o.type = tipo;
  o.frequency.value = frequenciaDaNota(midi);
  const f = m.ctx.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = corte;
  o.connect(f);
  f.connect(envelope(m.ctx, destino, t, pico, 0.01, dur));
  o.start(t);
  o.stop(t + dur + 0.05);
}

/** Toca um passo da música no canal indicado. */
function tocarVoz(m: Motor, c: Canal, t: number, compasso: number, passo: number): void {
  const acorde = PROGRESSAO[compasso % PROGRESSAO.length]!;
  const d = c.entrada;
  const pulso = SEGUNDOS_POR_PASSO;
  switch (c.voz) {
    case "bumbo": tom(m.ctx, d, t, "sine", 150, 45, 0.9, 0.22); break;
    case "caixa": rajada(m, d, t, "bandpass", 1800, 2.2, 0.18); tom(m.ctx, d, t, "triangle", 190, 140, 0.4, 0.1); break;
    case "tom": tom(m.ctx, d, t, "sine", 180, 100, 1.6, 0.3); break;
    case "tom_chao": tom(m.ctx, d, t, "sine", 120, 65, 1.8, 0.4); break;
    case "prato_e":
    case "prato_d": rajada(m, d, t, "highpass", 6500, 1.0, 1.2); break;
    case "chimbal": rajada(m, d, t, "highpass", 8500, passo % 4 === 0 ? 1.0 : 0.6, 0.07); break;
    case "baixo_di": nota(m, d, t, acorde.raiz, "sawtooth", 0.55, pulso * 3, 500); break;
    case "baixo_amp": nota(m, d, t, acorde.raiz, "square", 0.4, pulso * 3, 280); break;
    case "violao": acorde.acorde.forEach((n, i) => nota(m, d, t + i * 0.012, n, "triangle", 0.22, pulso * 3.5, 2500)); break;
    case "guitarra_e": nota(m, d, t, acorde.acorde[passo % 3 === 0 ? 0 : 2]! + 12, "sawtooth", 0.16, pulso * 1.6, 1800); break;
    case "guitarra_d": acorde.acorde.forEach((n) => nota(m, d, t, n + 12, "sawtooth", 0.1, pulso * 7, 1400)); break;
    case "teclado_e": acorde.acorde.forEach((n) => nota(m, d, t, n, "sine", 0.18, pulso * 15, 1800)); break;
    case "teclado_d": acorde.acorde.forEach((n) => nota(m, d, t, n + 12, "sine", 0.14, pulso * 15, 2200)); break;
    case "voz_lider": nota(m, d, t, acorde.acorde[passo === 6 ? 1 : 2]! + 12, "triangle", 0.28, pulso * (passo === 8 ? 6 : 3), 1500); break;
    case "voz_apoio": acorde.acorde.slice(0, 2).forEach((n) => nota(m, d, t, n + 12, "triangle", 0.14, pulso * 7, 1200)); break;
  }
}

function agendar(m: Motor): void {
  while (m.proximoPasso < m.ctx.currentTime + 0.15) {
    const compasso = Math.floor(m.passo / PASSOS_POR_COMPASSO) % COMPASSOS;
    const dentro = m.passo % PASSOS_POR_COMPASSO;
    for (const c of m.canais) {
      if (passosDaVoz(c.voz, compasso).includes(dentro)) tocarVoz(m, c, m.proximoPasso, compasso, dentro);
    }
    m.proximoPasso += SEGUNDOS_POR_PASSO;
    m.passo = (m.passo + 1) % PASSOS_TOTAL;
  }
}

/** O gate olha o som a cada 20 ms; o som sai 25 ms depois, para o começo da batida não ser comido. */
const INTERVALO_GATE_MS = 20;
const ATRASO_DO_GATE_S = 0.025;
const QUEDA_DO_GATE_DB = 1.6;

function andarGates(m: Motor): void {
  for (const c of m.canais) {
    c.escuta.getFloatTimeDomainData(c.amostras);
    c.escutado = Math.max(nivelDbDe(rmsDe(c.amostras)), c.escutado - QUEDA_DO_GATE_DB, FECHADO_DB);
  }
  for (const c of m.canais) {
    const v = (campo: Parameters<typeof idCanal>[1]) => valorDe(idCanal(c.numero, campo)).peek();
    const lado = v("gate_sidechain") ?? 0;
    const nivel = lado === 0 ? c.escutado : (m.canais.find((o) => o.numero === lado)?.escutado ?? FECHADO_DB);
    c.porta =
      v("gate") === 1
        ? andarGate(c.porta, nivel, gateThresholdParaDb(v("gate_threshold") ?? 80), { ataque: v("gate_attack") ?? 0, espera: v("gate_hold") ?? 0, decaimento: v("gate_decay") ?? 0 }, INTERVALO_GATE_MS)
        : portaAberta();
    c.gate.gain.setTargetAtTime(c.porta.ganhoDb <= FECHADO_DB ? 0 : Math.pow(10, c.porta.ganhoDb / 20), m.ctx.currentTime, 0.003);
  }
}

/** Quantos dB o gate da demonstração está cortando neste canal, ou null se a música não está tocando nele. */
export function gateDaDemo(canal: number): number | null {
  const c = motor?.canais.find((x) => x.numero === canal);
  return c ? Math.round(-c.porta.ganhoDb) : null;
}

function lerMedidores(m: Motor): void {
  const canais: Record<string, number> = {};
  for (const c of m.canais) {
    c.analisador.getFloatTimeDomainData(c.amostras);
    c.mostrado = Math.max(posicaoDoMedidor(rmsDe(c.amostras)), c.mostrado * QUEDA_DO_MEDIDOR);
    if (c.mostrado < 0.01) c.mostrado = 0;
    canais[String(c.numero)] = c.mostrado;
  }
  const nivel_db = Array.from({ length: 25 }, (_, i) => Math.round(m.canais.find((c) => c.numero === i + 1)?.escutado ?? FECHADO_DB));
  publicarMedidores({ tipo: "medidores", canais, digi: [0, 0], nivel_db });
}

function criarMotor(): Motor {
  const Ctx = (window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext);
  const ctx = new Ctx();
  const saida = ctx.createGain();
  saida.gain.value = volumeDemo.value;
  saida.connect(ctx.destination);
  const mestre = ctx.createGain();
  mestre.connect(saida);

  const canais: Canal[] = [];
  for (let n = 1; n <= CANAIS_COM_SOM; n++) {
    const voz = vozDoCanal(n);
    if (!voz) continue;
    const entrada = ctx.createGain();
    const nivel = ctx.createGain();
    const analisador = ctx.createAnalyser();
    analisador.fftSize = 1024;
    const escuta = ctx.createAnalyser();
    escuta.fftSize = 1024;
    entrada.connect(escuta);
    const atraso = ctx.createDelay(0.1);
    atraso.delayTime.value = ATRASO_DO_GATE_S;
    const gate = ctx.createGain();
    entrada.connect(atraso);
    atraso.connect(gate);
    gate.connect(nivel);
    nivel.connect(analisador); // o medidor lê depois do fader e do mute
    nivel.connect(mestre);
    canais.push({ numero: n, voz, entrada, escuta, escutado: FECHADO_DB, gate, porta: portaAberta(), nivel, analisador, amostras: new Float32Array(new ArrayBuffer(analisador.fftSize * 4)), mostrado: 0 });
  }

  const m: Motor = {
    ctx, saida, mestre, canais, ruido: criarRuido(ctx), passo: 0, proximoPasso: ctx.currentTime + 0.1,
    relogio: setInterval(() => agendar(m), 25),
    medidor: setInterval(() => lerMedidores(m), INTERVALO_MEDIDOR_MS),
    gates: setInterval(() => andarGates(m), INTERVALO_GATE_MS),
    pararEfeito: () => undefined,
  };

  // Fader, mute, grupos de mute e mestre vêm dos mesmos signals da tela: mexeu na tela, mudou o som.
  m.pararEfeito = effect(() => {
    const faderMestre = valorDe(ID_MASTER.fader_l).value;
    const gMestre = faderMestre === undefined ? 1 : ganhoDoFader(faderMestre);
    m.mestre.gain.setTargetAtTime(gMestre * ganhoDoMute(valorDe(ID_MASTER.mute_l).value), ctx.currentTime, 0.03);
    for (const c of m.canais) {
      c.nivel.gain.setTargetAtTime(ganhoDemoDoCanal(c.numero), ctx.currentTime, 0.03);
    }
  });
  return m;
}

/** Liga o som. Precisa vir de um toque do usuário (regra de autoplay do navegador). */
export async function iniciarSomDemo(): Promise<boolean> {
  if (motor || !somDemoDisponivel() || !modoDemo.value) return false;
  try {
    motor = criarMotor();
    await motor.ctx.resume();
  } catch {
    pararSomDemo();
    return false;
  }
  somDemoTocando.value = true;
  return true;
}

export function pararSomDemo(): void {
  const m = motor;
  motor = null;
  if (m) {
    clearInterval(m.relogio);
    clearInterval(m.medidor);
    clearInterval(m.gates);
    m.pararEfeito();
    void m.ctx.close().catch(() => undefined);
  }
  if (somDemoTocando.value) zerarMedidores();
  somDemoTocando.value = false;
}

export function definirVolumeDemo(v: number): void {
  const vol = Math.max(0, Math.min(1, v));
  volumeDemo.value = vol;
  if (motor) motor.saida.gain.setTargetAtTime(vol, motor.ctx.currentTime, 0.03);
}

// Saiu do Modo Demonstração: o som para junto.
effect(() => {
  if (!modoDemo.value && somDemoTocando.peek()) pararSomDemo();
});
