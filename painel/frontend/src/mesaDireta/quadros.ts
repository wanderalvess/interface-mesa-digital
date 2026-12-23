// Protocolo binário da mesa AXIOS 24S, versão TypeScript (para o app que fala direto com a mesa, sem o PC).
// Espelha painel/servidor/protocolo.py; os testes comparam byte a byte com quadros gerados pelo Python
// (src/api/gerado/vetores-protocolo.json). Mudou o Python? Rode `npm run gerar`.
import parametros from "../api/gerado/parametros-protocolo.json";

export const CABECALHO = 0x80;
export const TIPO_ESCRITA = 0x03;
export const TIPO_CONSULTA = 0x06;
export const TIPO_MUDANCA = 0x25;
export const TIPO_METERS = 0x71;
export const TIPO_MEDIA = 0xf2;
/** Firmware 1.0.3: pedido do RTA (cliente) e resposta com as 31 bandas (mesa). Calibrado em 2026-12-19. */
export const TIPO_RTA = 0x46;
export const NUM_BANDAS_RTA = 31;
/** 1 = RTA ligado, 0 = desligado. */
export const ID_RTA_LIGA = 0x0cd7;
/** Canal que a mesa analisa no RTA (0 = nenhum, 1..24 = CH, 25 = DIGI). */
export const ID_CANAL_SELECIONADO = 0x003a;
/** Redução de ganho do canal selecionado: byte alto = gate, byte baixo = compressor, em dB. Só leitura (fora da lista permitida). */
export const ID_REDUCAO_GANHO = 0x0034;

/** Frequência em Hz de um valor de EQ/filtro (abaixo de 100 Hz: bit 15 + décimos de hertz). */
const hzDaMesa = (v: number): number => (v & 0x8000 ? (v & 0x7fff) / 10 : v);

export type Par = [id: number, valor: number];

export interface Quadro {
  tipo: number;
  dados: Uint8Array;
  bruto: Uint8Array;
  /** Pares (ID, valor) de escritas, mudanças e respostas de leitura. */
  pares: Par[];
  /** IDs pedidos, num pedido de leitura. */
  ids: number[];
}

/** CRC-16/MODBUS (polinômio 0xA001, início 0xFFFF). */
export function calcularCrc(dados: Uint8Array): number {
  let crc = 0xffff;
  for (const byte of dados) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = crc & 1 ? (crc >> 1) ^ 0xa001 : crc >> 1;
  }
  return crc;
}

export function validarCrc(quadro: Uint8Array): boolean {
  if (quadro.length < 5 || quadro[0] !== CABECALHO || quadro[1] !== quadro.length - 2) return false;
  const crc = calcularCrc(quadro.subarray(0, quadro.length - 2));
  return quadro[quadro.length - 2] === crc >> 8 && quadro[quadro.length - 1] === (crc & 0xff);
}

function comCrc(corpo: number[]): Uint8Array {
  const crc = calcularCrc(Uint8Array.from(corpo));
  return Uint8Array.from([...corpo, crc >> 8, crc & 0xff]);
}

export function paraHex(b: Uint8Array): string {
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

export function deHex(hex: string): Uint8Array {
  const saida = new Uint8Array(hex.length / 2);
  for (let i = 0; i < saida.length; i++) saida[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return saida;
}

type Info = [tipo: string, min: number, max: number, somenteLeitura: number, freqEqCanal: number];
const PERMITIDOS = parametros as unknown as Record<string, Info>;

export const COMP_RATIO_MIN = 100;
export const COMP_RATIO_MAX_NUMERICO = 5999;
export const COMP_RATIO_INFINITY = 6000;
export const EQ_CANAL_FREQ_MIN = 20;
export const EQ_CANAL_FREQ_MAX = 20000;
/** Corta-graves do canal: mesma faixa conservadora do servidor (protocolo.py). */
export const HP_CANAL_FREQ_MIN = 20;
export const HP_CANAL_FREQ_MAX = 400;
/** Valores que a mesa usa para "filtro desligado" (confirmado na mesa real em 2026-12-14). */
export const HP_MODOS_VALIDOS: readonly number[] = [8, 10, 12, 20, 22, 24];
export const LP_MODOS_VALIDOS: readonly number[] = [9, 11, 13, 21, 23, 25];
export const HP_DESLIGADO = 0x8000 | 196;
export const LP_DESLIGADO = 20600;

export interface InfoParametro {
  tipo: string;
  min: number;
  max: number;
  somenteLeitura: boolean;
  freqEqCanal: boolean;
}

export function infoDe(id: number): InfoParametro | undefined {
  const i = PERMITIDOS[String(id)];
  return i ? { tipo: i[0], min: i[1], max: i[2], somenteLeitura: i[3] === 1, freqEqCanal: i[4] === 1 } : undefined;
}

/** Todos os IDs permitidos, em ordem (os que a leitura inicial pede à mesa). */
export function todosOsIds(): number[] {
  return Object.keys(PERMITIDOS).map(Number).sort((a, b) => a - b);
}

export function idPermitido(id: number): boolean {
  return String(id) in PERMITIDOS;
}

/** Mesma regra de segurança do servidor: só ID conhecido, que não seja só de leitura, com valor na faixa. */
export function validarParametro(id: number, valor: number): void {
  const info = PERMITIDOS[String(id)];
  if (!info) throw new Error(`ID 0x${id.toString(16).padStart(4, "0")} não está na lista permitida. Operação rejeitada por segurança.`);
  const [tipo, min, max, somenteLeitura, freqEq] = info;
  if (!Number.isInteger(valor) || valor < 0 || valor > 0xffff) throw new Error(`Valor ${valor} não cabe em 16 bits.`);
  if (somenteLeitura) throw new Error(`O parâmetro ${id} é somente leitura.`);
  if (freqEq) {
    const hz = valor & 0x7fff;
    if (hz < EQ_CANAL_FREQ_MIN || hz > EQ_CANAL_FREQ_MAX) throw new Error(`Frequência ${hz} Hz fora da faixa permitida.`);
    return;
  }
  if (tipo === "hp_freq" || tipo === "peqfx_hp" || tipo === "eq_hp") {
    const hz = hzDaMesa(valor);
    if (valor !== HP_DESLIGADO && (hz < HP_CANAL_FREQ_MIN || hz > HP_CANAL_FREQ_MAX)) throw new Error(`Frequência ${hz} Hz fora da faixa permitida para o corta-graves.`);
    return;
  }
  if (tipo === "lp_freq" || tipo === "peqfx_lp" || tipo === "eq_lp") {
    const hz = hzDaMesa(valor);
    if (valor !== LP_DESLIGADO && (hz < EQ_CANAL_FREQ_MIN || hz > EQ_CANAL_FREQ_MAX)) throw new Error(`Frequência ${hz} Hz fora da faixa permitida para o corta-agudos.`);
    return;
  }
  if (tipo === "hp_modo" || tipo === "lp_modo") {
    const validos = tipo === "hp_modo" ? HP_MODOS_VALIDOS : LP_MODOS_VALIDOS;
    if (!validos.includes(valor)) throw new Error(`Valor ${valor} inválido para tipo/inclinação do filtro.`);
    return;
  }
  if (tipo === "modo_saida") {
    if (valor & 0xc000) throw new Error("Modo do AUX inválido (bits 14 e 15 devem ficar em 0).");
    return;
  }
  if (tipo === "geq_insert_par") {
    // Dois ganhos por ID, cada byte com sinal em décimos de dB (0..120 ou 136..255 = -120..-1).
    for (const b of [valor & 0xff, valor >> 8]) if (b > 120 && b < 136) throw new Error(`Ganho do GEQ do insert fora de ±12 dB (byte ${b}).`);
    return;
  }
  if (tipo === "eq_tipo_1" || tipo === "eq_tipo_5") {
    // Firmware 1.0.3: banda 1 = sino (7) ou prateleira de graves (6); banda 5 = sino (7) ou prateleira de agudos (5).
    const prateleira = tipo === "eq_tipo_1" ? 6 : 5;
    if (valor !== 7 && valor !== prateleira) throw new Error(`Tipo ${valor} inválido para a banda do EQ (7 = sino, ${prateleira} = prateleira).`);
    return;
  }
  if (tipo === "solo") {
    if (valor !== 0 && valor !== 1200) throw new Error("Solo aceita apenas 0 ou 1200.");
  } else if (tipo === "comp_ratio") {
    if (!((valor >= COMP_RATIO_MIN && valor <= COMP_RATIO_MAX_NUMERICO) || valor === COMP_RATIO_INFINITY)) throw new Error(`Ratio ${valor} fora da faixa.`);
  } else if (tipo === "comp_threshold") {
    if (valor !== 0 && !((valor & 0x8000) !== 0 && (valor & 0x7fff) >= 1 && (valor & 0x7fff) <= 800)) throw new Error(`Threshold 0x${valor.toString(16)} inválido.`);
  } else if (valor < min || valor > max) {
    throw new Error(`Valor ${valor} fora da faixa permitida (${min} a ${max}).`);
  }
}

const dois = (n: number) => [(n >> 8) & 0xff, n & 0xff];

/** Escrita de 1 parâmetro: 80 07 03 ID VALOR CRC. */
export function quadroSet(id: number, valor: number, validar = true): Uint8Array {
  if (validar) validarParametro(id, valor);
  return comCrc([CABECALHO, 0x07, TIPO_ESCRITA, ...dois(id), ...dois(valor)]);
}

/** Pedido de leitura de vários parâmetros: 80 LEN 06 ID1 ID2 ... CRC. */
export function quadroLeitura(ids: number[]): Uint8Array {
  if (ids.length === 0) throw new Error("A lista de IDs para leitura não pode estar vazia.");
  const len = 3 + 2 * ids.length;
  if (len > 255) throw new Error("Lista de IDs grande demais para um quadro.");
  return comCrc([CABECALHO, len, TIPO_CONSULTA, ...ids.flatMap(dois)]);
}

/** Comandos de transporte de mídia (tipo 0xF2, 3 bytes de payload); espelha COMANDOS_MEDIA do protocolo.py. */
export const COMANDOS_MEDIA: Readonly<Record<string, readonly [number, number, number]>> = {
  play_pause: [0x00, 0x00, 0xa8],
  proximo: [0x00, 0x00, 0xc8],
  anterior: [0x00, 0x00, 0xc7],
  loop: [0x00, 0x00, 0xb5],
  nav_voltar: [0x00, 0x00, 0xa0],
  nav_pgup: [0x00, 0x00, 0xa1],
  nav_pgdn: [0x00, 0x00, 0xa2],
  refresh: [0x00, 0x00, 0xa4],
  gravar_iniciar: [0x00, 0x00, 0xa6],
  gravar_parar: [0x00, 0x00, 0xaa],
};

export function comandoDeMidiaValido(comando: string): boolean {
  return Object.prototype.hasOwnProperty.call(COMANDOS_MEDIA, comando.toLowerCase().trim());
}

/** Quadro de mídia: 80 06 F2 PAYLOAD(3) CRC. */
export function quadroMedia(comando: string): Uint8Array {
  const cmd = comando.toLowerCase().trim();
  if (!comandoDeMidiaValido(cmd)) throw new Error(`Comando de mídia desconhecido: '${cmd}'.`);
  return comCrc([CABECALHO, 0x06, TIPO_MEDIA, ...COMANDOS_MEDIA[cmd]!]);
}

/** Redução em dB a partir do valor de 0x0034. */
export function reducaoGanho(valor: number): { gate: number; comp: number } {
  return { gate: (valor >> 8) & 0xff, comp: valor & 0xff };
}

/** Pedido do RTA: 80 05 46 00 1F + CRC (0F85). O 0x1F é o número de bandas; o pedido não leva o canal. */
export function quadroRtaPedido(): Uint8Array {
  return comCrc([CABECALHO, 0x05, TIPO_RTA, 0x00, NUM_BANDAS_RTA]);
}

/** As 31 bandas de uma resposta do RTA (00 1F + 31 bytes), ou null se o quadro não for essa resposta. */
export function bandasRta(q: Quadro): number[] | null {
  if (q.tipo !== TIPO_RTA || q.dados.length !== 2 + NUM_BANDAS_RTA || q.dados[0] !== 0x00 || q.dados[1] !== NUM_BANDAS_RTA) return null;
  return Array.from(q.dados.subarray(2));
}

/** Batimento (keep-alive): 80 07 06 00 00 00 00 7f 13. */
export function quadroBatimento(): Uint8Array {
  return deHex("800706000000007f13");
}

export function decodificarQuadro(bruto: Uint8Array): Quadro {
  const tipo = bruto[2]!;
  const dados = bruto.subarray(3, bruto.length - 2);
  const q: Quadro = { tipo, dados, bruto, pares: [], ids: [] };
  const par = (i: number): Par => [(dados[i]! << 8) | dados[i + 1]!, (dados[i + 2]! << 8) | dados[i + 3]!];
  if (tipo === TIPO_ESCRITA || tipo === TIPO_MUDANCA) {
    for (let i = 0; i + 3 < dados.length; i += 4) q.pares.push(par(i));
  } else if (tipo === TIPO_CONSULTA) {
    for (let i = 0; i + 1 < dados.length; i += 2) q.ids.push((dados[i]! << 8) | dados[i + 1]!);
    // Resposta da mesa a um pedido de leitura: mesmo tipo, mas com pares (ID, valor).
    if (dados.length >= 4 && dados.length % 4 === 0) for (let i = 0; i + 3 < dados.length; i += 4) q.pares.push(par(i));
  }
  return q;
}

export function ehBatimento(q: Quadro): boolean {
  return q.tipo === TIPO_CONSULTA && q.dados.length === 4 && q.dados.every((b) => b === 0);
}

/** Tira o primeiro quadro válido do buffer; descarta lixo antes do cabeçalho e CRC inválido. */
export function lerUmQuadro(buffer: Uint8Array): { quadro: Quadro | null; resto: Uint8Array } {
  let i = 0;
  while (i < buffer.length) {
    if (buffer[i] !== CABECALHO) {
      i += 1;
      continue;
    }
    if (buffer.length < i + 2) return { quadro: null, resto: buffer.subarray(i) };
    const total = buffer[i + 1]! + 2;
    if (buffer.length < i + total) return { quadro: null, resto: buffer.subarray(i) };
    const candidato = buffer.subarray(i, i + total);
    if (validarCrc(candidato)) return { quadro: decodificarQuadro(candidato), resto: buffer.subarray(i + total) };
    i += 1;
  }
  return { quadro: null, resto: new Uint8Array(0) };
}

export function lerQuadros(dados: Uint8Array): Quadro[] {
  const saida: Quadro[] = [];
  let resto = dados;
  while (resto.length) {
    const r = lerUmQuadro(resto);
    if (!r.quadro) break;
    saida.push(r.quadro);
    resto = r.resto;
  }
  return saida;
}
