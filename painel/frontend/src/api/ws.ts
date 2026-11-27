import type { MensagemCliente, MensagemServidor } from "./tipos";

export type EstadoWs = "parado" | "conectando" | "aberto" | "reconectando";

/** O mínimo de um WebSocket que usamos (facilita trocar por um falso nos testes). */
export interface SocketLike {
  readyState: number;
  onopen: ((e: unknown) => void) | null;
  onmessage: ((e: { data: string }) => void) | null;
  onclose: ((e: { code: number }) => void) | null;
  onerror: ((e: unknown) => void) | null;
  send(dados: string): void;
  close(): void;
}

export interface OpcoesWs {
  /** URL completa, com token. Chamada a cada tentativa, para pegar o token mais novo. */
  url: () => string;
  aoMensagem: (msg: MensagemServidor) => void;
  aoEstado: (estado: EstadoWs, tentativa: number) => void;
  /** A sessão não vale mais: não adianta reconectar. */
  aoNaoAutorizado: () => void;
  aoAbrir?: () => void;
  /**
   * Chamada quando a conexão cai. Devolva `false` se a sessão acabou (então para de tentar) e
   * `true` se está tudo certo ou se não foi possível saber (ex.: servidor fora do ar).
   * Precisa existir porque o servidor recusa o handshake de quem tem token inválido, e o
   * navegador só enxerga o código 1006 nesse caso (o 1008 nunca chega).
   */
  verificarSessao?: () => Promise<boolean>;
  criarSocket?: (url: string) => SocketLike;
}

const ABERTO = 1; // WebSocket.OPEN
const CODIGO_NAO_AUTORIZADO = 1008;

/** Espera entre tentativas: 3 s, 4 s, … até 10 s (igual ao front antigo). */
export function esperaDaTentativa(tentativa: number): number {
  return Math.min(10, 2 + tentativa) * 1000;
}

export class ClienteWs {
  private socket: SocketLike | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private ativo = false;
  private tentativa = 0;
  /** Muda a cada abrir/parar: respostas atrasadas de uma verificação antiga são descartadas. */
  private geracao = 0;
  /** Quando será a próxima tentativa (ms desde 1970), para a tela fazer a contagem regressiva. */
  proximaTentativaEm: number | null = null;

  constructor(private readonly op: OpcoesWs) {}

  get tentativas(): number {
    return this.tentativa;
  }

  iniciar(): void {
    this.ativo = true;
    this.abrir();
  }

  /** Para tudo e não reconecta (logout, troca de usuário). */
  parar(): void {
    this.ativo = false;
    this.geracao += 1;
    this.limparTimer();
    this.fecharSocket();
    this.proximaTentativaEm = null;
    this.tentativa = 0;
    this.op.aoEstado("parado", 0);
  }

  /** Botão "tentar agora" da tela de desconectado. */
  tentarAgora(): void {
    if (!this.ativo) return;
    this.limparTimer();
    this.abrir();
  }

  enviar(msg: MensagemCliente): boolean {
    if (!this.socket || this.socket.readyState !== ABERTO) return false;
    this.socket.send(JSON.stringify(msg));
    return true;
  }

  private abrir(): void {
    this.geracao += 1;
    this.fecharSocket();
    this.proximaTentativaEm = null;
    this.op.aoEstado(this.tentativa > 0 ? "reconectando" : "conectando", this.tentativa);
    const criar = this.op.criarSocket ?? ((u: string) => new WebSocket(u) as unknown as SocketLike);
    const sock = criar(this.op.url());
    this.socket = sock;

    sock.onopen = () => {
      if (this.socket !== sock) return;
      this.tentativa = 0;
      this.op.aoEstado("aberto", 0);
      this.op.aoAbrir?.();
    };
    sock.onmessage = (e) => {
      if (this.socket !== sock) return;
      try {
        this.op.aoMensagem(JSON.parse(e.data) as MensagemServidor);
      } catch (erro) {
        console.error("Mensagem inválida do servidor:", erro);
      }
    };
    sock.onclose = (e) => {
      if (this.socket !== sock) return; // socket antigo, já substituído
      this.socket = null;
      if (e.code === CODIGO_NAO_AUTORIZADO) {
        this.encerrarNaoAutorizado();
        return;
      }
      this.aoCair();
    };
    sock.onerror = () => {
      /* o onclose vem logo depois e cuida da reconexão */
    };
  }

  private encerrarNaoAutorizado(): void {
    this.ativo = false;
    this.geracao += 1;
    this.limparTimer();
    this.proximaTentativaEm = null;
    this.op.aoEstado("parado", 0);
    this.op.aoNaoAutorizado();
  }

  private aoCair(): void {
    if (!this.ativo) return;
    this.tentativa += 1;
    this.op.aoEstado("reconectando", this.tentativa);
    const minha = (this.geracao += 1);
    const seguir = () => {
      if (minha === this.geracao && this.ativo) this.agendar();
    };
    const verificar = this.op.verificarSessao;
    if (!verificar) {
      seguir();
      return;
    }
    verificar().then(
      (valida) => {
        if (minha !== this.geracao || !this.ativo) return;
        if (valida) seguir();
        else this.encerrarNaoAutorizado();
      },
      seguir, // não deu para verificar (rede fora): segue tentando
    );
  }

  private agendar(): void {
    const espera = esperaDaTentativa(this.tentativa);
    this.proximaTentativaEm = Date.now() + espera;
    this.op.aoEstado("reconectando", this.tentativa); // reavisa já com o horário da próxima tentativa
    this.limparTimer();
    this.timer = setTimeout(() => this.abrir(), espera);
  }

  private limparTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private fecharSocket(): void {
    const s = this.socket;
    this.socket = null;
    if (!s) return;
    s.onopen = s.onmessage = s.onclose = s.onerror = null;
    try {
      s.close();
    } catch {
      /* já fechado */
    }
  }
}
