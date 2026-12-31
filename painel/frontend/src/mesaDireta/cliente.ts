// Cliente da mesa AXIOS 24S que roda no navegador/app, falando direto com ws://IP:8088, sem o PC do painel.
// Espelha painel/servidor/mesa.py (ClienteMesa): batimento de 1 s, medidores a 10 Hz, leitura inicial em lotes
// de 30 IDs com repetição, reconexão com espera dobrando, limite de 20 escritas por segundo por ID, e a regra
// de ouro: NUNCA escrever ao conectar (só ler).
import type { FamiliaFirmware } from "../api/tipos";
import { MOTIVO_FIRMWARE_ANTIGO } from "../dominio/firmware";
import { modeloPeloEndereco, motivoOutroModelo } from "../dominio/modelo";
import ids from "../api/gerado/ids-protocolo.json";
import { ID_LINK_MAIN } from "../dominio/ids";
import { CODIGO_MOTOR_AUSENTE, CODIGO_SEM_CONFIRMACAO } from "./motorDuonn";
import { temPonteRede, tituloDaPagina } from "./rede";
import { criarSocketPadrao } from "./socketPadrao";
import {
  bandasRta,
  ID_CANAL_SELECIONADO,
  ID_REDUCAO_GANHO,
  ID_RTA_LIGA,
  infoDe,
  lerQuadros,
  quadroBatimento,
  quadroLeitura,
  quadroMedia,
  quadroRtaPedido,
  quadroSet,
  reducaoGanho,
  todosOsIds,
  TIPO_CONSULTA,
  TIPO_ESCRITA,
  TIPO_MUDANCA,
  TIPO_RTA,
  validarParametro,
} from "./quadros";

export const PORTA_MESA = 8088;
export const MUTE_MUTADO = 0; // na mesa real: 0 = mutado, 1 = aberto
export const MUTE_ABERTO = 1;
const OFFSET_MASTER_R = 0x6d;
/** LINK L&R do Master dentro da máscara ID_LINK_MAIN (os bits 0 a 3 são os pares de AUX). */
const BIT_LINK_MAIN = 16;
const EQ_GANHO_ZERO = 500;
const LIMIAR_RAMPA_FADER = 325; // 25% de 1300

const canais = ids.canal as Record<string, number[]>;
const eqL = ids.eq_master.l;
const eqR = ids.eq_master.r;
/** EQ da saída: o que se escreve em L vale também em R (e vice-versa), sempre juntos. */
const ESPELHADOS_L = new Set<number>([eqL.bypass, ...eqL.ganho]);
const ESPELHADOS_R = new Set<number>([eqR.bypass, ...eqR.ganho]);
/** Medidores: canais e DIGI em 0x0002..0x000E; AUX 1..8 em 0x002B..0x002E (dois por ID: ímpar = byte baixo; confirmado em 2026-12-14). */
export const IDS_MEDIDORES = [...Array.from({ length: 13 }, (_, i) => 2 + i), 0x29, 0x2a, 0x2b, 0x2c, 0x2d, 0x2e, 0x2f];
const ehIdMedidor = (id: number): boolean => (id >= 2 && id <= 14) || (id >= 0x29 && id <= 0x2f);
const ABERTO = 1;

export class MesaDesconectadaError extends Error {
  constructor() {
    super("A mesa está desconectada: o comando não foi enviado.");
    this.name = "MesaDesconectadaError";
  }
}

/** Mesa com firmware anterior ao 1.0.3: o mapa do app é do 1.0.3, então nada é escrito (igual ao servidor do PC). */
export class FirmwareAntigoError extends Error {
  constructor() {
    super(MOTIVO_FIRMWARE_ANTIGO);
    this.name = "FirmwareAntigoError";
  }
}

/** Mesa de outro modelo (ou modelo ainda não conferido): o app só olha, igual ao servidor do PC. */
export class OutroModeloError extends Error {
  constructor(motivo: string) {
    super(motivo);
    this.name = "OutroModeloError";
  }
}

/** A mesa mede um canal por vez (0x003A) e já está medindo outro: o pedido novo não toma o lugar dele. */
export class CanalEmMedicaoError extends Error {
  constructor(readonly canal: number) {
    super(`A mesa já está medindo outro canal (${canal === 25 ? "DIGI" : canal}).`);
    this.name = "CanalEmMedicaoError";
  }
}

/**
 * Códigos de fechamento com que a mesa recusa ou derruba um controle. A interface nova da Duonn (2027) espera 2 s
 * depois de 1008 e 3 s depois de 1013: sinal de que o firmware novo fecha assim quando outro aparelho já está no
 * controle. Mesmo texto e mesma espera do servidor (painel/servidor/mesa.py).
 */
export const CODIGOS_MESA_OCUPADA: ReadonlySet<number> = new Set([1008, 1013]);
export const ESPERA_MESA_OCUPADA_MS = 3000;
export const MOTIVO_MESA_OCUPADA =
  "A mesa recusou a conexão: outro aparelho está no controle (app original, celular ou outro painel). Feche o outro e espere alguns segundos.";

export const MOTIVO_MOTOR_AUSENTE =
  "Faltam os arquivos do motor de conexão (Duonn) dentro do app. Gere o app de novo com o PC que tem a pasta software-original.";
export const MOTIVO_SEM_CONFIRMACAO =
  "A mesa não completou a verificação de conexão (firmware 1.0.3 ou mais novo). Desligue e ligue o Wi-Fi do celular e tente de novo.";

/** Texto para a pessoa quando o código de fechamento diz algo útil; null nos demais. */
export function motivoDoFechamento(codigo: number | undefined): string | null {
  if (codigo === undefined) return null;
  if (CODIGOS_MESA_OCUPADA.has(codigo)) return MOTIVO_MESA_OCUPADA;
  if (codigo === CODIGO_MOTOR_AUSENTE) return MOTIVO_MOTOR_AUSENTE;
  if (codigo === CODIGO_SEM_CONFIRMACAO) return MOTIVO_SEM_CONFIRMACAO;
  return null;
}

export interface SocketMesa {
  binaryType: string;
  readyState: number;
  onopen: ((e: unknown) => void) | null;
  onmessage: ((e: { data: ArrayBuffer | string }) => void) | null;
  onclose: ((e: unknown) => void) | null;
  onerror: ((e: unknown) => void) | null;
  send(dados: Uint8Array): void;
  close(): void;
  /** Família do firmware vista no handshake (só o socket do app sabe). Ausente = não identificado. */
  firmware?: FamiliaFirmware | null;
}

export interface OpcoesClienteMesa {
  ip: string;
  porta?: number;
  criarSocket?: (url: string) => SocketMesa;
  aoMudanca?: (id: number, valor: number) => void;
  /** RTA da mesa: a cada leitura (canal, 31 bandas) e, ao desligar, (null, null). */
  aoRta?: (canal: number | null, bandas: number[] | null) => void;
  /** Redução do gate e do compressor em dB, a cada leitura; ao parar, tudo null. */
  aoGr?: (canal: number | null, gate: number | null, comp: number | null) => void;
  /** `motivo`: por que caiu, quando a mesa disse (ex.: outro aparelho no controle). */
  aoConexao?: (conectado: boolean, motivo?: string | null) => void;
  /** Lê o modelo na página da mesa. Padrão: pela ponte do Android; sem ela (navegador, demonstração) não confere. */
  lerModelo?: (ip: string) => Promise<string | null>;
  /** O modelo acabou de ser conferido (ver `motivoSoLeitura`). */
  aoModelo?: () => void;
  log?: (msg: string) => void;
  intervaloBatimentoMs?: number;
  intervaloMedidoresMs?: number;
  /** Intervalo entre pedidos do RTA da mesa (padrão 50 ms, como o app oficial). */
  intervaloRtaMs?: number;
  /** Intervalo entre leituras da redução de ganho (padrão 100 ms). */
  intervaloGrMs?: number;
  reconexaoInicialMs?: number;
  reconexaoMaxMs?: number;
  taxaMaxPorSegundo?: number;
  /** Espera das sequências (48 V, rampa). Nos testes, troque por uma espera instantânea. */
  esperar?: (ms: number) => Promise<void>;
}

const dormir = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** IDs de fader e mute (24 canais e Master) que precisam estar lidos para o estado valer. */
function idsEssenciais(): number[] {
  const canal = ids.canal as Record<string, number[]>;
  return [...canal.fader!, ...canal.mute!, ids.master.fader_l, ids.master.fader_r, ids.master.mute_l, ids.master.mute_r];
}

export class ClienteMesaDireta {
  readonly estado = new Map<number, number>();
  readonly conhecidos = new Set<number>();
  readonly medidores = new Map<number, number>();
  conectado = false;
  ip: string;
  porta: number;

  private socket: SocketMesa | null = null;
  private ativo = false;
  private geracao = 0;
  private espera: number;
  /** Por que a última conexão caiu, em texto para a pessoa (null = sem motivo conhecido). */
  motivoDesconexao: string | null = null;
  /** Firmware da mesa desta conexão ("novo" = 1.0.3+, "antigo" = anterior, null = não identificado). */
  firmware: FamiliaFirmware | null = null;
  ultimoCodigoFechamento: number | undefined;
  private motivoModelo: string | null = null;
  private conferindoModelo = false;
  /** O administrador confirmou que pode escrever mesmo assim (vale até desconectar pela tela ou fechar o app). */
  private modeloLiberado = false;
  private timers: Array<ReturnType<typeof setTimeout> | ReturnType<typeof setInterval>> = [];
  private reconexao: ReturnType<typeof setTimeout> | null = null;
  private ultimoEnvio = new Map<number, number>();
  private pendente = new Map<number, number>();
  /** Escritas que a mesa ainda não ecoou. */
  private aCaminho = new Map<number, number>();
  /** Quantas vezes o "Silenciar tudo" foi acionado. */
  private silencios = 0;
  /** Máscaras de DCA/grupo de mute já escritas: cliques rápidos somam sobre elas, sem esperar o eco da mesa. */
  private mascarasPendentes = new Map<number, number>();
  private agendado = new Map<number, ReturnType<typeof setTimeout>>();

  constructor(private readonly op: OpcoesClienteMesa) {
    this.ip = op.ip;
    this.porta = op.porta ?? PORTA_MESA;
    this.espera = op.reconexaoInicialMs ?? 1000;
  }

  private get intervaloMinEnvio(): number {
    return 1000 / Math.max(1, this.op.taxaMaxPorSegundo ?? 20);
  }

  private log(msg: string): void {
    this.op.log?.(msg);
  }

  iniciar(): void {
    if (this.ativo) return;
    this.ativo = true;
    this.abrir();
  }

  parar(): void {
    this.ativo = false;
    this.geracao += 1;
    if (this.reconexao) clearTimeout(this.reconexao);
    this.reconexao = null;
    this.limparTarefas();
    this.limparEscritas();
    const s = this.socket;
    this.socket = null;
    if (s) {
      s.onopen = s.onmessage = s.onclose = s.onerror = null;
      try {
        s.close();
      } catch {
        /* já fechado */
      }
    }
    this.marcarDesconectado();
  }

  /** Troca o endereço e reconecta já. */
  reconectarEm(ip: string, porta?: number): void {
    if (ip !== this.ip) this.modeloLiberado = false; // a liberação é daquela mesa
    this.ip = ip;
    if (porta) this.porta = porta;
    if (!this.ativo) return;
    this.parar();
    this.iniciar();
  }

  estadoLido(): boolean {
    return this.idsNaoLidos().length === 0;
  }

  idsNaoLidos(): number[] {
    return idsEssenciais().filter((id) => !this.conhecidos.has(id));
  }

  obter(id: number): number | undefined {
    return this.estado.get(id);
  }

  /**
   * Escreve um parâmetro, com as mesmas proteções do servidor: ID permitido, valor na faixa, bit 15 preservado
   * (filtro do EQ e PRE/POS dos envios) e no máximo 20 envios por segundo por ID (junta os valores intermediários).
   */
  definir(id: number, valor: number, espelhar = true, pre?: number): void {
    const info = infoDe(id);
    let v = valor;
    // Solo: no 1.0.3 o bit 15 é a fonte do fone (PHONES: 1 = PRE). Mesmo tratamento do PRE/POS dos envios.
    const ehEnvio = info !== undefined && /^(aux|fx|envio_aux|solo)/.test(info.tipo);
    if (ehEnvio) {
      if (pre !== undefined) v = (valor & 0x7fff) | (pre ? 0x8000 : 0);
      else v = (valor & 0x7fff) | ((this.estado.get(id) ?? 0) & 0x8000);
    }
    validarParametro(id, ehEnvio ? v & 0x7fff : v);
    this.checarEscrita();

    // Com o LINK L&R ligado na mesa, o EQ dos dois lados anda junto. Desligado, vale só o lado pedido.
    if (espelhar && ((this.estado.get(ID_LINK_MAIN) ?? 0) & BIT_LINK_MAIN) !== 0) {
      if (ESPELHADOS_L.has(id)) this.definir(id + OFFSET_MASTER_R, valor, false);
      else if (ESPELHADOS_R.has(id)) this.definir(id - OFFSET_MASTER_R, valor, false);
    }

    const agora = Date.now();
    const decorrido = agora - (this.ultimoEnvio.get(id) ?? 0);
    if (decorrido >= this.intervaloMinEnvio && !this.agendado.has(id)) {
      this.ultimoEnvio.set(id, agora);
      this.enviarEscrita(id, v);
      return;
    }
    this.pendente.set(id, v); // junta: só o último valor interessa
    if (!this.agendado.has(id)) {
      const espera = Math.max(1, this.intervaloMinEnvio - decorrido);
      this.agendado.set(
        id,
        setTimeout(() => {
          this.agendado.delete(id);
          const final = this.pendente.get(id);
          this.pendente.delete(id);
          if (final !== undefined && this.conectado) {
            this.ultimoEnvio.set(id, Date.now());
            this.enviarEscrita(id, final);
          }
        }, espera),
      );
    }
  }

  // --- sequências de segurança (iguais às do servidor) -------------------------------------------

  private mutesAntesDeSilenciar: Map<number, number> | null = null;

  private esperar(ms: number): Promise<void> {
    return (this.op.esperar ?? dormir)(ms);
  }

  /** Pode escrever agora? Desconectada, com firmware anterior ao 1.0.3 ou de outro modelo, recusa (nada é enviado). */
  private checarEscrita(): void {
    if (!this.conectado) throw new MesaDesconectadaError();
    if (this.firmware === "antigo") throw new FirmwareAntigoError();
    if (this.modeloLiberado) return;
    if (this.motivoModelo) throw new OutroModeloError(this.motivoModelo);
    if (this.conferindoModelo) throw new OutroModeloError("Conferindo o modelo da mesa. Espere um instante e tente de novo.");
  }

  /** Por que o app só olha esta mesa (null = pode escrever). */
  get motivoSoLeitura(): string | null {
    if (this.firmware === "antigo") return MOTIVO_FIRMWARE_ANTIGO;
    return this.modeloLiberado ? null : this.motivoModelo;
  }

  /**
   * O administrador quer escrever numa mesa de outro modelo. Só vale se o que ela respondeu cabe no mapa do app: as rotas de
   * entrada e saída guardam números de canal, os faders vão até 1300 e os mutes são 0 ou 1. Num mapa diferente esses mesmos
   * números guardam outras coisas (frequências, por exemplo) e a conta não fecha.
   */
  liberarModelo(): void {
    if (!this.conectado) throw new MesaDesconectadaError();
    if (this.firmware === "antigo") throw new FirmwareAntigoError();
    const conferir: Array<[number[], number]> = [[ids.roteamento.entrada, 26], [ids.roteamento.saida, 10], [canais.fader!, 1300], [canais.mute!, 1]];
    for (const [lista, maximo] of conferir) {
      if (lista.some((id) => !this.conhecidos.has(id))) throw new OutroModeloError("Ainda estou lendo a mesa. Espere alguns segundos e tente de novo.");
      if (lista.some((id) => this.estado.get(id)! > maximo)) {
        throw new OutroModeloError("Não liberei: os valores desta mesa não batem com os que o app conhece. Use a página dela no navegador.");
      }
    }
    this.modeloLiberado = true;
    this.op.aoModelo?.();
  }

  /** Lê o modelo na página da mesa (duas tentativas). Sem resposta, vale o endereço de fábrica; sem pista, não bloqueia. */
  private async conferirModelo(ler: (ip: string) => Promise<string | null>, minha: number): Promise<void> {
    let modelo: string | null = null;
    for (let i = 0; i < 2 && modelo === null; i++) modelo = await ler(this.ip).catch(() => null);
    if (minha !== this.geracao) return;
    this.motivoModelo = motivoOutroModelo(modelo ?? modeloPeloEndereco(this.ip));
    this.conferindoModelo = false;
    if (this.motivoModelo) this.log(this.motivoModelo);
    this.op.aoModelo?.();
  }

  /** "Silenciar tudo": muta os 24 canais e o Master, guardando o mute de antes para o "desfazer". */
  silenciarTudo(): void {
    this.checarEscrita();
    const idsMute = [...canais.mute!, ids.master.mute_l, ids.master.mute_r];
    // Sem leitura real do canal, o "antes" vale como mutado (o mais seguro).
    this.mutesAntesDeSilenciar ??= new Map(idsMute.map((id) => [id, this.conhecidos.has(id) ? (this.estado.get(id) ?? MUTE_MUTADO) : MUTE_MUTADO]));
    this.silencios++;
    for (const id of idsMute) this.definir(id, MUTE_MUTADO);
  }

  /** Desfaz o "Silenciar tudo". Sem um "Silenciar tudo" antes, não faz nada (abrir tudo de uma vez pode causar microfonia). */
  desmutarTudo(): boolean {
    const antes = this.mutesAntesDeSilenciar;
    if (!antes) return false;
    for (const [id, valor] of antes) this.definir(id, valor);
    this.mutesAntesDeSilenciar = null;
    return true;
  }

  /**
   * 48 V: muta o canal, espera 1 s, troca o 48 V, (ao ligar) espera 3 s e só reabre o canal se estava aberto.
   * Ligar exige confirmação. Se a mesa cair no meio, o canal fica MUTADO.
   */
  async alternar48v(canal: number, ligar: boolean, confirmacao = false): Promise<void> {
    if (!Number.isInteger(canal) || canal < 1 || canal > 24) throw new Error(`Canal ${canal} inválido (1 a 24).`);
    if (ligar && !confirmacao) throw new Error("Confirmação obrigatória: marque a caixa confirmando microfone condensador.");
    if (!this.conectado) throw new MesaDesconectadaError();
    const idMute = canais.mute![canal - 1]!;
    const id48 = canais["48v"]![canal - 1]!;
    // Conta o toque no mute que ainda está a caminho da mesa.
    const estavaAberto = (this.pendente.get(idMute) ?? this.aCaminho.get(idMute) ?? this.estado.get(idMute)) === MUTE_ABERTO;
    const silencios = this.silencios;
    this.definir(idMute, MUTE_MUTADO);
    await this.esperar(1000);
    if (!this.conectado) throw new MesaDesconectadaError();
    this.definir(id48, ligar ? 1 : 0);
    if (ligar) {
      await this.esperar(3000);
      if (!this.conectado) throw new MesaDesconectadaError();
    }
    // "Silenciar tudo" durante a troca: o canal fica mudo e só o desfazer o reabre.
    if (estavaAberto && this.silencios !== silencios) this.mutesAntesDeSilenciar?.set(idMute, MUTE_ABERTO);
    else if (estavaAberto) this.definir(idMute, MUTE_ABERTO);
  }

  /** Fader que salta mais de 25% sobe em rampa (10 passos em 500 ms), nunca de uma vez. */
  async definirSuave(id: number, alvo: number, duracaoMs = 500, passos = 10): Promise<void> {
    validarParametro(id, alvo);
    const atual = this.estado.get(id) ?? 0;
    if (infoDe(id)?.tipo === "fader" && Math.abs(alvo - atual) > LIMIAR_RAMPA_FADER) {
      for (let i = 1; i <= passos; i++) {
        this.definir(id, Math.round(atual + ((alvo - atual) * i) / passos));
        await this.esperar(duracaoMs / Math.max(1, passos));
      }
    } else {
      this.definir(id, alvo);
    }
  }

  /** Zera o ganho das 7 bandas do EQ da saída: os dois lados ou só um. */
  zerarGanhosEqMaster(lado: "lr" | "l" | "r" = "lr"): void {
    if (lado !== "r") for (const id of eqL.ganho) this.definir(id, EQ_GANHO_ZERO);
    if (lado !== "l") for (const id of eqR.ganho) this.definir(id, EQ_GANHO_ZERO);
  }

  /** Zera o ganho das 5 bandas do EQ de um canal (0 dB). */
  zerarGanhosEqCanal(canal: number): void {
    if (!Number.isInteger(canal) || canal < 1 || canal > 24) throw new Error(`Canal ${canal} inválido (1 a 24).`);
    for (let b = 1; b <= 5; b++) this.definir(canais[`eq_ganho_${b}`]![canal - 1]!, EQ_GANHO_ZERO);
  }

  // --- DCA e grupos de mute (máscaras de bits: ler, mudar um bit, escrever) -----------------------

  private idsMascara(tipo: "dca" | "mute", grupo: number): [number, number] {
    const g = tipo === "dca" ? ids.dca : ids.mute_group;
    if (!Number.isInteger(grupo) || grupo < 1 || grupo > g.mask_baixa.length) throw new Error(`Grupo ${grupo} inválido.`);
    return [g.mask_baixa[grupo - 1]!, g.mask_alta[grupo - 1]!];
  }

  private mascara(id: number): number | undefined {
    return this.mascarasPendentes.get(id) ?? (this.conhecidos.has(id) ? this.estado.get(id) : undefined);
  }

  /** Põe ou tira um canal do grupo, preservando os bits dos vizinhos. Devolve se o canal ficou no grupo. */
  alternarCanalGrupo(tipo: "dca" | "mute", grupo: number, canal: number, incluir?: boolean): boolean {
    if (!Number.isInteger(canal) || canal < 1 || canal > 24) throw new Error(`Canal ${canal} inválido (1 a 24).`);
    const [baixa, alta] = this.idsMascara(tipo, grupo);
    const id = canal <= 16 ? baixa : alta;
    const bit = 1 << (canal <= 16 ? canal - 1 : canal - 17);
    const atual = this.mascara(id);
    // Escrever uma máscara que a mesa ainda não informou apagaria os outros canais do grupo.
    if (atual === undefined) throw new Error("A leitura da mesa ainda não terminou: aguarde um instante.");
    const novo = (incluir ?? (atual & bit) === 0) ? atual | bit : atual & ~bit;
    if (novo === atual) return (atual & bit) !== 0;
    this.mascarasPendentes.set(id, novo);
    this.definir(id, novo);
    return (novo & bit) !== 0;
  }

  limparGrupo(tipo: "dca" | "mute", grupo: number): void {
    for (const id of this.idsMascara(tipo, grupo)) {
      this.mascarasPendentes.set(id, 0);
      this.definir(id, 0);
    }
  }

  // --- conexão -------------------------------------------------------------------------------

  private abrir(): void {
    if (!this.ativo) return;
    const url = `ws://${this.ip}:${this.porta}/`;
    this.log(`Conectando a ${url}...`);
    const criar = this.op.criarSocket ?? criarSocketPadrao;
    let sock: SocketMesa;
    try {
      sock = criar(url);
    } catch (e) {
      this.log(`Não foi possível abrir o socket (${String(e)})`);
      this.agendarReconexao();
      return;
    }
    sock.binaryType = "arraybuffer";
    this.socket = sock;
    const minha = (this.geracao += 1);

    sock.onopen = () => {
      if (this.socket !== sock || minha !== this.geracao) return;
      this.firmware = sock.firmware ?? null;
      this.conectado = true;
      this.motivoDesconexao = null;
      this.espera = this.op.reconexaoInicialMs ?? 1000;
      const ler = this.op.lerModelo ?? (temPonteRede() && !this.op.criarSocket ? tituloDaPagina : null);
      this.motivoModelo = null;
      this.conferindoModelo = ler !== null;
      this.op.aoConexao?.(true);
      if (ler) void this.conferirModelo(ler, minha);
      // Regra de segurança: nunca escrever ao conectar. Só batimento e leituras.
      this.iniciarBatimento(sock);
      this.iniciarMedidores(sock);
      void this.garantirLeitura(sock, minha);
    };
    sock.onmessage = (e) => {
      if (this.socket !== sock) return;
      const bytes = typeof e.data === "string" ? new TextEncoder().encode(e.data) : new Uint8Array(e.data);
      this.processar(bytes);
    };
    sock.onclose = (e) => {
      if (this.socket !== sock) return;
      const codigo = (e as { code?: unknown } | null)?.code;
      this.ultimoCodigoFechamento = typeof codigo === "number" ? codigo : undefined;
      this.motivoDesconexao = motivoDoFechamento(this.ultimoCodigoFechamento);
      this.socket = null;
      this.limparTarefas();
      this.limparEscritas();
      const estavaConectado = this.conectado;
      this.marcarDesconectado();
      if (this.motivoDesconexao) {
        this.log(`A conexão foi recusada (código ${String(this.ultimoCodigoFechamento)}): ${this.motivoDesconexao}`);
        // Com o handshake do firmware 1.0.3 a recusa chega ANTES do "aberto": sem isto a pessoa nunca veria o motivo.
        if (!estavaConectado) this.op.aoConexao?.(false, this.motivoDesconexao);
        // A mesa disse que outro controle está nela: insistir logo só piora (já travou a porta 8088).
        if (CODIGOS_MESA_OCUPADA.has(this.ultimoCodigoFechamento ?? -1)) this.espera = Math.max(this.espera, ESPERA_MESA_OCUPADA_MS);
      }
      this.agendarReconexao();
    };
    sock.onerror = () => {
      /* o onclose vem logo depois */
    };
  }

  private agendarReconexao(): void {
    if (!this.ativo) return;
    const espera = this.espera;
    this.log(`Aguardando ${(espera / 1000).toFixed(1)} s antes de tentar reconectar...`);
    this.reconexao = setTimeout(() => {
      this.reconexao = null;
      this.abrir();
    }, espera);
    this.espera = Math.min(this.op.reconexaoMaxMs ?? 10000, espera * 2);
  }

  private marcarDesconectado(): void {
    this.cancelarMedicoes();
    this.medidores.clear();
    this.aCaminho.clear();
    this.conhecidos.clear(); // o que sabíamos pode ter ficado velho
    if (this.conectado) {
      this.conectado = false;
      this.op.aoConexao?.(false, this.motivoDesconexao);
    }
  }

  private limparTarefas(): void {
    for (const t of this.timers) {
      clearInterval(t as ReturnType<typeof setInterval>);
      clearTimeout(t as ReturnType<typeof setTimeout>);
    }
    this.timers = [];
  }

  private limparEscritas(): void {
    for (const t of this.agendado.values()) clearTimeout(t);
    this.agendado.clear();
    this.pendente.clear();
  }

  private enviar(sock: SocketMesa, quadro: Uint8Array): boolean {
    if (this.socket !== sock || sock.readyState !== ABERTO) return false;
    try {
      sock.send(quadro);
      return true;
    } catch (e) {
      this.log(`Falha ao enviar: ${String(e)}`);
      return false;
    }
  }

  /** Comando de transporte de mídia (play, próxima, gravar...). No máximo um a cada 300 ms, como o servidor do PC. */
  enviarMidia(comando: string): void {
    const quadro = quadroMedia(comando);
    if (!this.socket) throw new MesaDesconectadaError();
    this.checarEscrita();
    const agora = Date.now();
    if (agora - this.ultimaMidia < 300) return;
    this.ultimaMidia = agora;
    this.enviar(this.socket, quadro);
  }

  private ultimaMidia = 0;

  // Canal selecionado (0x003A): um só valor na mesa para o RTA e o medidor de redução (GR). Quem chega primeiro guarda o
  // canal de antes e só o último a sair o devolve; assim um não restaura por cima do outro. Espelha mesa.py (_sel_*).
  private selUsos = new Map<"rta" | "gr", number>();
  private selCanal: number | null = null;
  private selAnterior = 0;
  /** A mesa já respondeu que está no canal pedido. */
  private selConfirmada = false;
  /** Outro aparelho (ex.: app original) trocou o canal: não brigar. */
  private selTomada: number | null = null;
  /** Canal usado e canal devolvido, até a mesa confirmar a devolução. */
  private selUltima: { canal: number; devolvido: number } | null = null;

  private selObservar(valor: number): void {
    if (this.selUltima && valor !== this.selUltima.canal) this.selUltima = null;
    if (this.selCanal === null) return;
    if (valor === this.selCanal) {
      this.selConfirmada = true;
      this.selTomada = null;
    } else if (this.selConfirmada) {
      this.selTomada = valor; // antes da confirmação pode ser só a resposta atrasada do canal anterior
    }
  }

  private selChecar(uso: "rta" | "gr", canal: number): void {
    for (const [outro, c] of this.selUsos) if (outro !== uso && c !== canal) throw new CanalEmMedicaoError(c);
    if (canal === this.selCanal && this.selTomada !== null) throw new CanalEmMedicaoError(this.selTomada);
  }

  private selPegar(uso: "rta" | "gr", canal: number): void {
    this.selChecar(uso, canal);
    if (this.selUsos.size === 0) {
      const atual = this.estado.get(ID_CANAL_SELECIONADO) ?? 0;
      // A devolução de há pouco pode não ter voltado da mesa: o valor em memória ainda seria o nosso, não o de antes.
      this.selAnterior = this.selUltima?.canal === atual ? this.selUltima.devolvido : atual;
    }
    this.selUsos.set(uso, canal);
    if (this.selCanal === canal) return;
    this.selCanal = canal;
    this.selConfirmada = false;
    this.selTomada = null;
    this.definir(ID_CANAL_SELECIONADO, canal);
  }

  /** Só o último uso devolve o canal de antes, e nunca por cima de quem trocou o canal em outro aparelho. */
  private selSoltar(uso: "rta" | "gr"): void {
    if (!this.selUsos.delete(uso) || this.selUsos.size > 0) return;
    const canal = this.selCanal;
    const tomada = this.selTomada;
    this.selCanal = null;
    this.selConfirmada = false;
    this.selTomada = null;
    if (canal === null || tomada !== null || !this.conectado) return;
    this.selUltima = { canal, devolvido: this.selAnterior };
    try {
      this.definir(ID_CANAL_SELECIONADO, this.selAnterior);
    } catch (e) {
      this.log(`Não foi possível devolver o canal selecionado: ${String(e)}`);
    }
  }

  /** Para o RTA e o GR sem escrever nada (usado ao perder a conexão). */
  private cancelarMedicoes(): void {
    this.cancelarRta();
    this.cancelarGr();
    this.selUsos.clear();
    this.selCanal = null;
    this.selConfirmada = false;
    this.selTomada = null;
    this.selUltima = null;
  }

  // Medidor de redução de ganho do gate e do compressor (0x0034): mesmo desenho do RTA, sem ligar nada além do canal.
  private grCanal: number | null = null;
  private grAte = 0;
  private timerGr: ReturnType<typeof setInterval> | null = null;

  grPedir(canal: number): void {
    if (!Number.isInteger(canal) || canal < 1 || canal > 25) throw new Error(`Canal ${canal} inválido para o medidor de redução (1..24, 25 = DIGI).`);
    if (!this.socket) throw new MesaDesconectadaError();
    this.checarEscrita();
    this.selChecar("gr", canal);
    this.grAte = Date.now() + 5000;
    if (this.grCanal === canal && this.timerGr !== null) return;
    this.selPegar("gr", canal);
    this.grCanal = canal;
    this.timerGr ??= setInterval(() => this.passoGr(), this.op.intervaloGrMs ?? 100);
  }

  /** Para o medidor e devolve o canal selecionado (se o RTA não o estiver usando). */
  grParar(): void {
    if (this.grCanal === null) return;
    this.cancelarGr();
    this.selSoltar("gr");
    this.op.aoGr?.(null, null, null);
  }

  private cancelarGr(): void {
    if (this.timerGr !== null) clearInterval(this.timerGr);
    this.timerGr = null;
    this.grCanal = null;
  }

  private passoGr(): void {
    if (!this.conectado || !this.socket) return this.cancelarGr();
    if (Date.now() >= this.grAte) return this.grParar();
    // O canal selecionado vem na mesma resposta: só vale a leitura do canal pedido.
    this.enviar(this.socket, quadroLeitura([ID_REDUCAO_GANHO, ID_CANAL_SELECIONADO]));
  }

  // RTA da mesa (firmware 1.0.3): a mesa analisa o canal selecionado (0x003A). O RTA só fica ligado enquanto alguém
  // renova o pedido (a tela renova a cada ~2 s); sem renovar por 5 s desliga sozinho e devolve o canal de antes.
  private rtaCanal: number | null = null;
  private rtaAte = 0;
  private timerRta: ReturnType<typeof setInterval> | null = null;

  rtaPedir(canal: number): void {
    if (!Number.isInteger(canal) || canal < 1 || canal > 25) throw new Error(`Canal ${canal} inválido para o RTA (1..24, 25 = DIGI).`);
    if (!this.socket) throw new MesaDesconectadaError();
    this.checarEscrita();
    this.selChecar("rta", canal);
    this.rtaAte = Date.now() + 5000;
    if (this.rtaCanal === canal && this.timerRta !== null) return;
    if (this.rtaCanal === null) this.definir(ID_RTA_LIGA, 1);
    this.selPegar("rta", canal);
    this.rtaCanal = canal;
    this.timerRta ??= setInterval(() => this.passoRta(), this.op.intervaloRtaMs ?? 50);
  }

  /** Desliga o RTA e devolve o canal selecionado de antes. */
  rtaParar(): void {
    if (this.rtaCanal === null) return;
    this.cancelarRta();
    if (this.conectado) {
      try {
        this.definir(ID_RTA_LIGA, 0);
      } catch (e) {
        this.log(`Não foi possível desligar o RTA: ${String(e)}`);
      }
    }
    this.selSoltar("rta");
    this.op.aoRta?.(null, null);
  }

  /** Para o laço sem escrever nada (usado ao perder a conexão). */
  private cancelarRta(): void {
    if (this.timerRta !== null) clearInterval(this.timerRta);
    this.timerRta = null;
    this.rtaCanal = null;
  }

  private passoRta(): void {
    if (!this.conectado || !this.socket) return this.cancelarRta();
    if (Date.now() >= this.rtaAte) return this.rtaParar();
    this.enviar(this.socket, quadroRtaPedido());
  }

  private enviarEscrita(id: number, valor: number): void {
    // Última barreira: nada de escrita numa mesa de firmware anterior ou de outro modelo.
    if (this.motivoSoLeitura || (this.conferindoModelo && !this.modeloLiberado)) return;
    if (!this.socket) return;
    this.aCaminho.set(id, valor);
    this.enviar(this.socket, quadroSet(id, valor, false));
  }

  private iniciarBatimento(sock: SocketMesa): void {
    const q = quadroBatimento();
    this.enviar(sock, q);
    this.timers.push(setInterval(() => this.enviar(sock, q), this.op.intervaloBatimentoMs ?? 1000));
  }

  private iniciarMedidores(sock: SocketMesa): void {
    const q = quadroLeitura(IDS_MEDIDORES);
    this.enviar(sock, q);
    this.timers.push(setInterval(() => this.enviar(sock, q), this.op.intervaloMedidoresMs ?? 100));
  }

  /** Lê todo o estado e REPETE o que não chegou (até 20 vezes): em rajada a mesa real descarta respostas. */
  private async garantirLeitura(sock: SocketMesa, minha: number): Promise<void> {
    const vivo = () => this.ativo && this.conectado && this.geracao === minha && this.socket === sock;
    const todos = todosOsIds();
    for (let tentativa = 1; vivo(); tentativa++) {
      const pendentes = todos.filter((id) => !this.conhecidos.has(id));
      if (pendentes.length === 0) return;
      for (let i = 0; i < pendentes.length; i += 30) {
        if (!vivo()) return;
        // Só pede o que ainda não chegou (as respostas dos lotes anteriores podem ter chegado enquanto esperava).
        const lote = pendentes.slice(i, i + 30).filter((id) => !this.conhecidos.has(id));
        if (lote.length === 0) continue;
        this.enviar(sock, quadroLeitura(lote));
        await dormir(50); // pausa entre os lotes
      }
      await dormir(1000); // dá tempo das respostas chegarem antes de conferir
      if (tentativa >= 20) {
        this.log(`Leitura inicial incompleta após ${tentativa} tentativas.`);
        return;
      }
    }
  }

  private processar(bytes: Uint8Array): void {
    for (const q of lerQuadros(bytes)) {
      if (q.tipo === TIPO_RTA) {
        const bandas = bandasRta(q);
        if (bandas !== null && this.rtaCanal !== null && this.selTomada === null) this.op.aoRta?.(this.rtaCanal, bandas);
        continue;
      }
      if (q.tipo !== TIPO_ESCRITA && q.tipo !== TIPO_MUDANCA && q.tipo !== TIPO_CONSULTA) continue;
      let gr: number | null = null;
      for (const [id, valor] of q.pares) {
        if (id === ID_REDUCAO_GANHO) {
          gr = valor;
          continue;
        }
        if (id === ID_CANAL_SELECIONADO) this.selObservar(valor);
        if (ehIdMedidor(id)) {
          this.medidores.set(id, valor);
        } else if (infoDe(id)) {
          const antigo = this.estado.get(id);
          const primeira = !this.conhecidos.has(id);
          this.estado.set(id, valor);
          this.aCaminho.delete(id);
          this.mascarasPendentes.delete(id);
          this.conhecidos.add(id);
          if (antigo !== valor || primeira) this.op.aoMudanca?.(id, valor);
        }
      }
      if (gr !== null && this.grCanal !== null && this.selConfirmada && this.selTomada === null) {
        const r = reducaoGanho(gr);
        this.op.aoGr?.(this.grCanal, r.gate, r.comp);
      }
    }
  }
}
