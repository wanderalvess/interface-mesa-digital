// Mesa simulada que roda dentro do app: um "socket" que fala o protocolo da AXIOS 24S (leitura, escrita com eco,
// medidores animados). Serve para ver e testar o app inteiro sem a mesa real. Espelha painel/servidor/simulador.py.
import ids from "../api/gerado/ids-protocolo.json";
import { posicaoNoRoteamento } from "../dominio/ids";
import type { SocketMesa } from "./cliente";
import {
  calcularCrc,
  CABECALHO,
  decodificarQuadro,
  ehBatimento,
  ID_CANAL_SELECIONADO,
  ID_REDUCAO_GANHO,
  infoDe,
  lerQuadros,
  todosOsIds,
  TIPO_CONSULTA,
  TIPO_ESCRITA,
  validarParametro,
} from "./quadros";

const canais = ids.canal as Record<string, number[]>;
const FREQ_EQ_CANAL: Record<number, number> = { 1: 100, 2: 400, 3: 1000, 4: 3000, 5: 10000 };
const FREQ_EQ_MASTER: Record<number, number> = { 1: 63, 2: 150, 3: 400, 4: 1000, 5: 2500, 6: 6300, 7: 16000 };
const CANAIS_ATIVOS = 6;
const SEM_SINAL = 181;

function quadro(tipo: number, pares: Array<[number, number]>): Uint8Array {
  const corpo = [CABECALHO, 3 + 4 * pares.length, tipo, ...pares.flatMap(([i, v]) => [i >> 8, i & 0xff, v >> 8, v & 0xff])];
  const crc = calcularCrc(Uint8Array.from(corpo));
  return Uint8Array.from([...corpo, crc >> 8, crc & 0xff]);
}

/** Valores de uma mesa "recém-ligada com uma banda ensaiando": canais 1 a 6 abertos, o resto fechado. */
export function estadoInicialSimulado(): Map<number, number> {
  const estado = new Map<number, number>();
  for (const id of todosOsIds()) {
    const info = infoDe(id)!;
    const t = info.tipo;
    let v = 0;
    if (t === "pan") v = 100;
    else if (t === "fase" || t === "dca_liga" || t === "geq_on" || t === "eq_bypass") v = 1;
    else if (t === "main_l" || t === "main_r") v = 1200;
    else if (t.startsWith("eq_ganho_") || t.startsWith("peq_ganho_") || t === "geq_ganho") v = 500;
    else if (t.startsWith("peq_freq_")) v = FREQ_EQ_MASTER[Number(t.split("_")[2])] ?? 1000;
    else if (t.startsWith("peq_q_")) v = 100;
    // efeitos: FX1 em REVERB HALL e FX2 em DELAY 1, com o EQ do retorno plano (sem isso a janela mostrava "tipo 0" e −12 dB)
    else if (t === "fx_tipo") v = id < 2944 ? 1 : 24;
    else if (t === "fx_p1") v = id < 2944 ? 10 : 60;
    else if (t === "fx_p2") v = id < 2944 ? 20 : 30;
    else if (t === "peqfx_bypass") v = 1;
    else if (t.startsWith("peqfx_freq_")) v = [100, 500, 2000, 8000][Number(t.split("_")[2]) - 1] ?? 1000;
    else if (t.startsWith("peqfx_ganho_")) v = 500;
    else if (t.startsWith("peqfx_q_")) v = 100;
    else if (t.startsWith("eq_freq_")) v = (info.freqEqCanal ? FREQ_EQ_CANAL : FREQ_EQ_MASTER)[Number(t.split("_")[2])] ?? 1000;
    else if (t.startsWith("eq_q_")) v = 100;
    else if (t === "hp_freq") v = 80;
    else if (t === "hp_modo") v = 20;
    else if (t === "lp_modo") v = 21;
    else if (t === "lp_freq" || t === "peqfx_lp") v = 20600;
    else if (t === "peqfx_hp") v = 32964;
    else if (t === "eq_hp") v = 32964;
    else if (t === "eq_lp") v = 20600;
    else if (t === "gate_threshold") v = 80;
    else if (t === "gate_attack") v = 3;
    else if (t === "gate_decay") v = 2;
    else if (t === "comp_ratio") v = 100;
    else if (t === "comp_attack") v = 100;
    else if (t === "comp_release") v = 5000;
    else if (t === "comp_ganho") v = 1200;
    else if (t === "comp_gain") v = 1200;
    else if (t === "roteamento") v = posicaoNoRoteamento(id); // fábrica: identidade
    estado.set(id, Math.min(info.max, Math.max(info.min, v)));
  }
  for (let c = 0; c < CANAIS_ATIVOS; c++) {
    estado.set(canais.fader![c]!, 800);
    estado.set(canais.mute![c]!, 1);
    estado.set(canais.ganho![c]!, 20);
  }
  for (const id of [ids.master.fader_l, ids.master.fader_r]) estado.set(id, 850);
  for (const id of [ids.master.mute_l, ids.master.mute_r]) estado.set(id, 1);
  return estado;
}

/** Bytes de nível dos canais no instante `t` (segundos): canais ativos oscilam entre -35 e -7 dB; os outros, sem sinal. */
export function niveisSimulados(t: number): Map<number, number> {
  const bytes: number[] = [];
  for (let c = 1; c <= 24; c++) {
    if (c > CANAIS_ATIVOS) bytes.push(SEM_SINAL);
    else {
      const x = 0.5 + 0.5 * Math.sin(t * (1.3 + c * 0.45) + c) * (0.6 + 0.4 * Math.sin(t * 0.7 + c * 2));
      bytes.push(Math.round(217 + 28 * x));
    }
  }
  const medidores = new Map<number, number>();
  for (let i = 0; i < 12; i++) medidores.set(2 + i, bytes[2 * i]! | (bytes[2 * i + 1]! << 8));
  const m = Math.round(222 + 20 * (0.5 + 0.5 * Math.sin(t * 2.1)));
  medidores.set(14, m | (m << 8));
  return medidores;
}

/**
 * Valor de 0x0034 (byte alto = gate, byte baixo = compressor) calculado do nível e dos ajustes do canal selecionado.
 * Mesma conta de painel/servidor/simulador.py: gate fechado = 84 dB (como a mesa mostrou) e compressor = o que passa do
 * limiar × (1 − 1/razão).
 */
export function reducaoSimulada(estado: ReadonlyMap<number, number>, medidores: ReadonlyMap<number, number>): number {
  const canal = estado.get(ID_CANAL_SELECIONADO) ?? 0;
  if (canal < 1 || canal > 25) return 0;
  const proc = ids.digi.proc as Record<string, number[]>;
  const ler = (tipo: string, padrao = 0): number => {
    const id = canal === 25 ? proc[tipo]?.[0] : canais[tipo]?.[canal - 1];
    return (id === undefined ? undefined : estado.get(id)) ?? padrao;
  };
  const nivelDb = (sidechain: string): number => {
    const escuta = ler(sidechain);
    const fonte = escuta >= 1 && escuta <= 25 ? escuta : canal;
    const par = medidores.get(fonte === 25 ? 14 : 2 + Math.floor((fonte - 1) / 2)) ?? SEM_SINAL | (SEM_SINAL << 8);
    return (fonte % 2 === 1 ? par & 0xff : par >> 8) - 252;
  };
  if (ler("gate") === 1 && nivelDb("gate_sidechain") < -ler("gate_threshold", 80)) return 84 << 8; // fechado: nada chega ao compressor
  const razao = ler("comp_ratio", 100);
  if (ler("compressor") !== 1 || razao <= 100) return 0;
  const limiar = ler("comp_threshold");
  const acima = nivelDb("comp_sidechain") + (limiar & 0x8000 ? (limiar & 0x7fff) / 10 : 0);
  return Math.max(0, Math.min(255, Math.round(acima * (1 - (razao >= 4000 ? 0 : 100 / razao)))));
}

export class SocketSimulado implements SocketMesa {
  binaryType = "arraybuffer";
  readyState = 0;
  onopen: ((e: unknown) => void) | null = null;
  onmessage: ((e: { data: ArrayBuffer | string }) => void) | null = null;
  onclose: ((e: unknown) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  readonly estado = estadoInicialSimulado();
  private readonly inicio = Date.now();

  constructor(atrasoMs = 100) {
    setTimeout(() => {
      if (this.readyState !== 0) return;
      this.readyState = 1;
      this.onopen?.({});
    }, atrasoMs);
  }

  send(dados: Uint8Array): void {
    if (this.readyState !== 1) return;
    for (const q of lerQuadros(dados)) {
      if (q.tipo === TIPO_CONSULTA) {
        if (ehBatimento(q)) continue;
        const t = (Date.now() - this.inicio) / 1000;
        const medidores = niveisSimulados(t);
        const pares: Array<[number, number]> = [];
        for (const id of q.ids) {
          if (id >= 2 && id <= 14) pares.push([id, medidores.get(id) ?? SEM_SINAL | (SEM_SINAL << 8)]);
          else if (id === ID_REDUCAO_GANHO) pares.push([id, reducaoSimulada(this.estado, medidores)]);
          else if (this.estado.has(id)) pares.push([id, this.estado.get(id)!]);
        }
        if (pares.length) this.responder(quadro(TIPO_CONSULTA, pares));
      } else if (q.tipo === TIPO_ESCRITA) {
        for (const [id, valor] of decodificarQuadro(q.bruto).pares) {
          const info = infoDe(id);
          if (!info) continue;
          try {
            validarParametro(id, /^(aux|fx|envio_aux)/.test(info.tipo) ? valor & 0x7fff : valor);
          } catch {
            continue;
          }
          this.estado.set(id, valor);
        }
        this.responder(q.bruto); // a mesa real ecoa a escrita
      }
    }
  }

  private responder(bytes: Uint8Array): void {
    setTimeout(() => {
      if (this.readyState !== 1) return;
      this.onmessage?.({ data: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer });
    }, 5);
  }

  close(): void {
    this.readyState = 3;
  }
}
