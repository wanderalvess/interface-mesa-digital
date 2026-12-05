// Cliente da mesa AXIOS 24S que roda no navegador/app, falando direto com ws://IP:8088, sem o PC do painel.
// Espelha painel/servidor/mesa.py (ClienteMesa): batimento de 1 s, medidores a 10 Hz, leitura inicial em lotes
// de 30 IDs com repetição, reconexão com espera dobrando, limite de 20 escritas por segundo por ID, e a regra
// de ouro: NUNCA escrever ao conectar (só ler).
import ids from "../api/gerado/ids-protocolo.json";
import {
  infoDe,
  lerQuadros,
  quadroBatimento,
  quadroLeitura,
  quadroSet,
  todosOsIds,
  TIPO_CONSULTA,
  TIPO_ESCRITA,
  TIPO_MUDANCA,
  validarParametro,
} from "./quadros";

export const PORTA_MESA = 8088;
export const IDS_MEDIDORES = Array.from({ length: 13 }, (_, i) => 2 + i); // 0x0002..0x000E
const ABERTO = 1;

export class MesaDesconectadaError extends Error {
  constructor() {
    super("A mesa está desconectada: o comando não foi enviado.");
    this.name = "MesaDesconectadaError";
  }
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
}

export interface OpcoesClienteMesa {
  ip: string;
  porta?: number;
  criarSocket?: (url: string) => SocketMesa;
  aoMudanca?: (id: number, valor: number) => void;
  aoConexao?: (conectado: boolean) => void;
  log?: (msg: string) => void;
  intervaloBatimentoMs?: number;
  intervaloMedidoresMs?: number;
  reconexaoInicialMs?: number;
  reconexaoMaxMs?: number;
  taxaMaxPorSegundo?: number;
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
  private timers: Array<ReturnType<typeof setTimeout> | ReturnType<typeof setInterval>> = [];
  private reconexao: ReturnType<typeof setTimeout> | null = null;
  private ultimoEnvio = new Map<number, number>();
  private pendente = new Map<number, number>();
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
  definir(id: number, valor: number): void {
    const info = infoDe(id);
    let v = valor;
    if (info?.freqEqCanal) v = (valor & 0x7fff) | ((this.estado.get(id) ?? 0) & 0x8000);
    const ehEnvio = info !== undefined && /^(aux|fx|envio_aux)/.test(info.tipo);
    if (ehEnvio) v = (valor & 0x7fff) | ((this.estado.get(id) ?? 0) & 0x8000);
    validarParametro(id, ehEnvio ? v & 0x7fff : v);
    if (!this.conectado) throw new MesaDesconectadaError();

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

  // --- conexão -------------------------------------------------------------------------------

  private abrir(): void {
    if (!this.ativo) return;
    const url = `ws://${this.ip}:${this.porta}/`;
    this.log(`Conectando a ${url}...`);
    const criar = this.op.criarSocket ?? ((u: string) => new WebSocket(u) as unknown as SocketMesa);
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
      this.conectado = true;
      this.espera = this.op.reconexaoInicialMs ?? 1000;
      this.op.aoConexao?.(true);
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
    sock.onclose = () => {
      if (this.socket !== sock) return;
      this.socket = null;
      this.limparTarefas();
      this.limparEscritas();
      this.marcarDesconectado();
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
    this.medidores.clear();
    this.conhecidos.clear(); // o que sabíamos pode ter ficado velho
    if (this.conectado) {
      this.conectado = false;
      this.op.aoConexao?.(false);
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

  private enviarEscrita(id: number, valor: number): void {
    if (this.socket) this.enviar(this.socket, quadroSet(id, valor, false));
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
      if (q.tipo !== TIPO_ESCRITA && q.tipo !== TIPO_MUDANCA && q.tipo !== TIPO_CONSULTA) continue;
      for (const [id, valor] of q.pares) {
        if (id >= 2 && id <= 14) {
          this.medidores.set(id, valor);
        } else if (infoDe(id)) {
          const antigo = this.estado.get(id);
          const primeira = !this.conhecidos.has(id);
          this.estado.set(id, valor);
          this.conhecidos.add(id);
          if (antigo !== valor || primeira) this.op.aoMudanca?.(id, valor);
        }
      }
    }
  }
}
