// Transporte "direto": no lugar do WebSocket do servidor do PC, o app fala com a mesa e entrega ao resto do
// front as MESMAS mensagens que o servidor mandaria (estado_inicial, mudanca, status_conexao, estado_lido,
// medidores). Assim as telas não sabem a diferença.
import type { EstadoWs } from "../api/ws";
import type { MensagemCliente, MensagemServidor, MsgMedidores, NomesDoMaster, ValoresMesa } from "../api/tipos";
import { SocketSimulado } from "./simulador";
import { lerNomes, nomeAux, nomeCanal, nomeGrupo, nomesMaster } from "./nomes";
import { CanalEmMedicaoError, ClienteMesaDireta, type OpcoesClienteMesa } from "./cliente";
import { comandoDeMidiaValido } from "./quadros";
import { auditarMensagem } from "./auditoria";
import { perfilAtivo, usuarioDoPerfil } from "./perfis";
import { recusaDoPerfil } from "./permissoesComando";

const BYTE_SEM_SINAL = 181;
const BYTE_ZERO_DB = 252;
const BYTE_SATURADO = 255;
const DB_MIN = -30;
const DB_MAX = 14;
const ID_MEDIDOR_DIGI = 0x000e;
const TOTAL_CANAIS = 24;

/** Byte do medidor → posição 0..1 na escala do app original (igual a normalizar_nivel do Python). */
export function normalizarNivel(byte: number): number {
  if (byte <= BYTE_SEM_SINAL) return 0;
  if (byte >= BYTE_SATURADO) return 1;
  const frac = (byte - BYTE_ZERO_DB - DB_MIN) / (DB_MAX - DB_MIN);
  return Math.round(Math.max(0, Math.min(1, frac)) * 10000) / 10000;
}

/** Canal ímpar = byte baixo do ID 0x0002+(canal-1)/2; canal par = byte alto. */
export function byteDoCanal(medidores: ReadonlyMap<number, number>, canal: number): number {
  const v = medidores.get(0x0002 + Math.floor((canal - 1) / 2));
  if (v === undefined) return BYTE_SEM_SINAL;
  return canal % 2 === 1 ? v & 0xff : (v >> 8) & 0xff;
}

/** AUX ímpar = byte baixo do ID 0x002B+(k-1)/2; AUX par = byte alto. */
export function byteDoAux(medidores: ReadonlyMap<number, number>, k: number): number {
  const v = medidores.get(0x002b + Math.floor((k - 1) / 2));
  if (v === undefined) return BYTE_SEM_SINAL;
  return k % 2 === 1 ? v & 0xff : (v >> 8) & 0xff;
}

export function medidoresNormalizados(medidores: ReadonlyMap<number, number>): MsgMedidores {
  const canais: Record<string, number> = {};
  for (let c = 1; c <= TOTAL_CANAIS; c++) canais[String(c)] = normalizarNivel(byteDoCanal(medidores, c));
  const digi = medidores.get(ID_MEDIDOR_DIGI);
  const lr: [number, number] =
    digi === undefined ? [0, 0] : [normalizarNivel(digi & 0xff), normalizarNivel((digi >> 8) & 0xff)];
  const aux: Record<string, number> = {};
  for (let k = 1; k <= 8; k++) aux[String(k)] = normalizarNivel(byteDoAux(medidores, k));
  const mst = medidores.get(0x002f);
  const master: [number, number] = mst === undefined ? [0, 0] : [normalizarNivel(mst & 0xff), normalizarNivel((mst >> 8) & 0xff)];
  const fx: Record<string, number> = {};
  for (const n of [1, 2]) {
    const v = medidores.get(0x0028 + n);
    fx[String(n)] = v === undefined ? 0 : normalizarNivel(Math.max(v & 0xff, (v >> 8) & 0xff));
  }
  // dB sem o corte de −30 dB da barrinha, para o gate: CH 1 a 24 e, por último, o DIGI (o maior entre L e R).
  const nivel_db = Array.from({ length: TOTAL_CANAIS }, (_, i) => byteDoCanal(medidores, i + 1) - BYTE_ZERO_DB);
  nivel_db.push((digi === undefined ? BYTE_SEM_SINAL : Math.max(digi & 0xff, (digi >> 8) & 0xff)) - BYTE_ZERO_DB);
  return { tipo: "medidores", canais, digi: lr, aux, master, fx, nivel_db };
}

export interface OpcoesTransporte {
  ip: string;
  porta?: number;
  aoMensagem: (msg: MensagemServidor) => void;
  aoEstado: (estado: EstadoWs, tentativa: number) => void;
  /** Só para teste: troca o cliente da mesa. */
  criarCliente?: (op: OpcoesClienteMesa) => ClienteMesaDireta;
  clienteOpcoes?: Partial<OpcoesClienteMesa>;
  intervaloMedidoresMs?: number;
  /** Mesa simulada dentro do app (sem mesa real): para ver e testar o app. */
  demo?: boolean;
}

export class TransporteDireto {
  private cliente: ClienteMesaDireta;
  private estado: EstadoWs = "parado";
  private tentativa = 0;
  private lidoAntes = false;
  private timerMedidores: ReturnType<typeof setInterval> | null = null;
  /** Interface igual à do ClienteWs usada pelo controlador. */
  proximaTentativaEm: number | null = null;

  constructor(private readonly op: OpcoesTransporte) {
    const opcoes: OpcoesClienteMesa = {
      ip: op.ip,
      porta: op.porta,
      ...(op.demo ? { criarSocket: () => new SocketSimulado() } : {}),
      ...op.clienteOpcoes,
      aoMudanca: (id, valor) => {
        this.op.aoMensagem({ tipo: "mudanca", id, valor });
        this.verificarLido();
      },
      aoConexao: (conectado, motivo) => this.aoConexao(conectado, motivo ?? null),
      aoModelo: () =>
        this.op.aoMensagem({
          tipo: "status_conexao",
          conectado: this.cliente.conectado,
          estado_lido: this.cliente.estadoLido(),
          firmware: this.cliente.firmware,
          so_leitura: this.cliente.motivoSoLeitura,
        }),
      aoRta: (canal, bandas) => this.op.aoMensagem({ tipo: "rta_mesa", canal, bandas }),
      aoGr: (canal, gate, comp) => this.op.aoMensagem({ tipo: "gr_mesa", canal, gate, comp }),
    };
    this.cliente = (op.criarCliente ?? ((o) => new ClienteMesaDireta(o)))(opcoes);
  }

  get mesa(): ClienteMesaDireta {
    return this.cliente;
  }

  iniciar(): void {
    this.mudarEstado("conectando");
    this.cliente.iniciar();
    this.timerMedidores ??= setInterval(() => {
      if (this.cliente.conectado) this.op.aoMensagem(medidoresNormalizados(this.cliente.medidores));
    }, this.op.intervaloMedidoresMs ?? 100);
  }

  parar(): void {
    if (this.timerMedidores) clearInterval(this.timerMedidores);
    this.timerMedidores = null;
    this.cliente.parar();
    this.mudarEstado("parado");
  }

  tentarAgora(): void {
    this.cliente.reconectarEm(this.cliente.ip, this.cliente.porta);
  }

  /** Manda um comando à mesa e anota no registro de alterações. Devolve false se não deu (mesa fora ou comando que o modo direto não faz). */
  enviar(msg: MensagemCliente): boolean {
    const ok = this.enviarSemRegistro(msg);
    if (ok) auditarMensagem(msg, perfilAtivo.peek().nome, Boolean(this.op.demo), lerNomes());
    return ok !== false;
  }

  /** null = recusado pelo perfil (já avisado; não entra no registro de alterações). */
  private enviarSemRegistro(msg: MensagemCliente): boolean | null {
    if (!this.cliente.conectado) return false;
    const recusa = recusaDoPerfil(msg, usuarioDoPerfil(perfilAtivo.peek()));
    if (recusa !== null) {
      this.op.aoMensagem({ tipo: "erro_permissao", mensagem: recusa });
      // A tela já mostrou o valor novo: volta para o que está na mesa.
      const atual = msg.tipo === "definir" ? this.cliente.obter(msg.id) : undefined;
      if (msg.tipo === "definir" && atual !== undefined) this.op.aoMensagem({ tipo: "mudanca", id: msg.id, valor: atual });
      return null;
    }
    try {
      switch (msg.tipo) {
        case "definir":
          this.cliente.definir(msg.id, msg.valor, true, msg.pre);
          return true;
        case "silenciar_tudo":
          this.cliente.silenciarTudo();
          return true;
        case "desmutar_tudo":
          this.cliente.desmutarTudo();
          return true;
        case "eq_canal_zerar_ganhos":
          this.cliente.zerarGanhosEqCanal(msg.canal);
          return true;
        case "dca_alternar_canal":
          this.cliente.alternarCanalGrupo("dca", msg.dca, msg.canal);
          return true;
        case "dca_limpar":
          this.cliente.limparGrupo("dca", msg.dca);
          return true;
        case "mute_group_alternar_canal":
          this.cliente.alternarCanalGrupo("mute", msg.grupo, msg.canal);
          return true;
        case "mute_group_limpar":
          this.cliente.limparGrupo("mute", msg.grupo);
          return true;
        case "renomear_canal": {
          const r = nomeCanal(msg.canal, msg.nome);
          this.op.aoMensagem({ tipo: "canal_renomeado", canal: msg.canal, nome: r.nome });
          return true;
        }
        case "comando_media":
          if (!comandoDeMidiaValido(String(msg.comando))) return false;
          this.cliente.enviarMidia(String(msg.comando));
          this.op.aoMensagem({ tipo: "comando_media_executado", comando: String(msg.comando) });
          return true;
        case "rta_mesa":
          this.cliente.rtaPedir(msg.canal);
          return true;
        case "rta_mesa_parar":
          this.cliente.rtaParar();
          return true;
        case "gr_mesa":
          this.cliente.grPedir(msg.canal);
          return true;
        case "gr_mesa_parar":
          this.cliente.grParar();
          return true;
        case "mixer_ativo":
        case "tela_ativa":
          return true; // o servidor usava para poupar medidores; aqui não muda nada
        default:
          return false;
      }
    } catch (e) {
      if (e instanceof CanalEmMedicaoError) {
        // A mesa mede um canal por vez: a tela diz qual, sem aviso de erro a cada renovação.
        if (msg.tipo === "gr_mesa") this.op.aoMensagem({ tipo: "gr_mesa", canal: null, gate: null, comp: null, ocupado: e.canal });
        else this.op.aoMensagem({ tipo: "rta_mesa", canal: null, bandas: null, ocupado: e.canal });
        return true;
      }
      this.op.aoMensagem({ tipo: "erro", mensagem: e instanceof Error ? e.message : String(e) });
      return true; // a falha já foi avisada na tela
    }
  }

  /** Renomeia um retorno (AUX 1..8) neste aparelho; vazio volta ao nome padrão. */
  renomearAux(aux: number, nome: string): void {
    const r = nomeAux(aux, nome);
    this.op.aoMensagem({ tipo: "aux_renomeado", aux, nome: r.nome });
  }

  /** Renomeia um DCA ou grupo de mute (1..4) neste aparelho; vazio volta ao nome padrão. */
  renomearGrupo(tipo: "dca" | "mute", grupo: number, nome: string): void {
    const r = nomeGrupo(tipo, grupo, nome);
    this.op.aoMensagem({ tipo: "grupo_renomeado", grupo_tipo: tipo, grupo, nome: r.nome });
  }

  /** Dá nome à saída principal e a cada lado neste aparelho; vazio volta ao nome padrão. */
  renomearMaster(novos: NomesDoMaster): void {
    this.op.aoMensagem({ tipo: "master_renomeado", nomes: nomesMaster(novos) });
  }

  private mudarEstado(novo: EstadoWs): void {
    this.estado = novo;
    this.op.aoEstado(novo, this.tentativa);
  }

  private aoConexao(conectado: boolean, motivo: string | null = null): void {
    if (conectado) {
      this.tentativa = 0;
      this.lidoAntes = false;
      this.mudarEstado("aberto");
      this.enviarEstadoInicial();
    } else {
      this.tentativa += 1;
      this.lidoAntes = false;
      this.op.aoMensagem({ tipo: "status_conexao", conectado: false, estado_lido: false, motivo });
      if (this.estado !== "parado") this.mudarEstado("reconectando");
    }
  }

  private enviarEstadoInicial(): void {
    const estado: ValoresMesa = {};
    for (const [id, valor] of this.cliente.estado) estado[String(id)] = valor;
    this.op.aoMensagem({
      tipo: "estado_inicial",
      usuario: usuarioDoPerfil(perfilAtivo.peek()),
      modo_demo: Boolean(this.op.demo),
      conectado: true,
      estado_lido: this.cliente.estadoLido(),
      ip_mesa: this.cliente.ip,
      firmware: this.cliente.firmware,
      // Igual ao servidor do PC: firmware anterior ao 1.0.3 ou outro modelo deixa o app só olhando.
      so_leitura: this.cliente.motivoSoLeitura,
      estado,
      nomes: lerNomes(),
    });
  }

  private verificarLido(): void {
    const lido = this.cliente.estadoLido();
    if (lido !== this.lidoAntes) {
      this.lidoAntes = lido;
      this.op.aoMensagem({ tipo: "estado_lido", estado_lido: lido });
    }
  }
}
