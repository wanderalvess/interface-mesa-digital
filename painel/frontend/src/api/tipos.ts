import type { Permissoes } from "../dominio/permissoes";

export interface Usuario {
  id: string | number | null;
  nome: string;
  papel: string;
  permissoes: Permissoes;
}

export interface CredenciaisLogin {
  usuario?: string;
  senha?: string;
  pin?: string;
  lembrar?: boolean;
}

export interface RespostaLogin {
  sucesso: boolean;
  token: string;
  usuario: Usuario;
  expira_em_segundos: number;
  lembrado: boolean;
}

/** Resposta pública de /api/auth/status: não dá erro 401 quando ninguém está logado. */
export interface RespostaStatusAuth {
  autenticado: boolean;
  usuario?: Usuario;
}

export interface RespostaMe extends Usuario {
  expira_em: number;
  tempo_restante_segundos: number;
  lembrada: boolean;
}

export interface Cena {
  nome: string;
  meta?: string;
  ativo?: boolean;
  criado_em?: string;
  atualizado_em?: string;
}

export interface RespostaCenas {
  cena_ativa: string;
  cenas: Cena[];
}

export interface DispositivoAudio {
  id: number;
  nome: string;
  api: string;
}
export interface DispositivosMedicao {
  disponivel: boolean;
  motivo?: string;
  entradas: DispositivoAudio[];
  saidas: DispositivoAudio[];
}
export interface LeituraRta {
  centros: number[];
  db: Array<number | null>;
  pico_dbfs: number;
  simulado?: boolean;
  /** Tons que persistem e se destacam (possível microfonia). */
  microfonia?: Array<{ freq: number; db: number; subindo: boolean; banda_eq: number }>;
}
export interface ResultadoSweep {
  simulado: boolean;
  diagnostico: Array<{ nivel: string; texto: string }>;
  resposta: { freq: number[]; db: number[] };
  envelope_db: number[];
  envelope_ms: number;
  rt60: { bandas: Array<{ freq: number; rt60: number | null }>; rt60_medio: number | null; c50_db: number; c80_db: number };
  snr_db: number;
  /** Quando o som direto chegou ao microfone (ms desde o início do teste); só a diferença entre caixas vale. */
  chegada_ms: number;
}

export interface ResultadoAlinhamento {
  diferenca_ms: number;
  distancia_m: number;
  atrasar: string | null;
  texto: string;
}

/** Usuário como o administrador o vê na lista (sem senha nem PIN). */
export interface UsuarioLista {
  id: string;
  nome: string;
  papel: string;
  permissoes: Permissoes;
  ativo?: boolean;
}

export interface CorpoUsuario {
  id?: string;
  nome: string;
  papel: string;
  senha?: string;
  pin?: string;
  permissoes: Permissoes;
}

export interface Aparelho {
  usuario?: string;
  papel?: string;
  ip?: string;
  tela?: string;
  desde?: string;
}

export interface RespostaOperadores {
  operadores: Array<{ id: string; usuario: string; papel: string; tela: string; canal: number }>;
}

export interface RespostaConectados {
  total: number;
  limite: number;
  aparelhos: Aparelho[];
}

export interface RespostaPerfis {
  perfis: Record<string, Permissoes>;
  padroes: Record<string, Permissoes>;
  personalizados: string[];
}

export interface RespostaAutostart {
  sucesso?: boolean;
  iniciar_com_windows: boolean;
  ips_locais: string[];
  porta: number;
}

/** Firmware da mesa visto no handshake: "novo" = 1.0.3 ou mais novo; "antigo" = anterior ao 1.0.3. */
export type FamiliaFirmware = "novo" | "antigo";

export interface RespostaTesteMesa {
  sucesso: boolean;
  mesa_encontrada: boolean;
  ip: string;
  porta: number;
  tempo_resposta_ms: number | null;
  modelo: string;
  /** Família do firmware vista ao conectar ("novo" = 1.0.3 ou mais, "antigo" = anterior); null = não identificado. */
  firmware: FamiliaFirmware | null;
  mensagem: string;
}

/** Valores dos parâmetros da mesa: id do parâmetro (inteiro, como texto) → valor bruto. */
export type ValoresMesa = Record<string, number>;

// --- WebSocket: servidor → front -------------------------------------------------------------
export interface MsgEstadoInicial {
  tipo: "estado_inicial";
  usuario?: Usuario;
  modo_demo?: boolean;
  conectado: boolean;
  estado_lido?: boolean;
  ip_mesa?: string;
  /** Mesa de outro modelo: o painel só olha. */
  so_leitura?: string | null;
  /** Firmware visto no handshake (null = não identificado: mesa simulada ou sem o motor). */
  firmware?: FamiliaFirmware | null;
  nomes?: Record<string, string>;
  cenas?: Cena[];
  cena_ativa?: string;
  estado?: ValoresMesa;
  /** Pedidos de músicos esperando aprovação (monitor pessoal). */
  monitor_pendentes?: number;
  /** Identificação deste aparelho no servidor (para não aparecer na lista de "seguir"). */
  conexao_id?: string;
}
export interface MsgPosicaoOperador {
  tipo: "posicao_operador";
  id: string;
  usuario: string;
  tela: string;
  canal: number;
}
export interface MsgOperadorSaiu {
  tipo: "operador_saiu";
  id: string;
}
export interface MsgMudanca {
  tipo: "mudanca";
  id: number;
  valor: number;
}
export interface MsgStatusConexao {
  tipo: "status_conexao";
  conectado: boolean;
  estado_lido?: boolean;
  /** Endereço da mesa em uso agora (muda para todos quando o administrador troca de mesa). */
  ip_mesa?: string;
  /** Por que a mesa caiu, quando ela disse (ex.: outro aparelho no controle). */
  motivo?: string | null;
  /** Mesa de outro modelo: o painel só olha. null/ausente = pode escrever. */
  so_leitura?: string | null;
  /** Firmware visto no handshake (null = não identificado: mesa simulada ou sem o motor). */
  firmware?: FamiliaFirmware | null;
}
export interface MsgEstadoLido {
  tipo: "estado_lido";
  estado_lido: boolean;
}
export interface MsgErro {
  tipo: "erro" | "erro_permissao";
  mensagem?: string;
}
export interface MsgCanalRenomeado {
  tipo: "canal_renomeado";
  canal: number;
  nome: string;
}
export interface MsgAuxRenomeado {
  tipo: "aux_renomeado";
  aux: number;
  nome: string;
}
export interface MsgGrupoRenomeado {
  tipo: "grupo_renomeado";
  grupo_tipo: "dca" | "mute";
  grupo: number;
  nome: string;
}
/** Nomes da saída principal e de cada lado; vazio = voltou ao padrão. */
export interface NomesDoMaster {
  master: string;
  master_l: string;
  master_r: string;
}
export interface MsgMasterRenomeado {
  tipo: "master_renomeado";
  nomes: NomesDoMaster;
}
export interface MsgCenaCarregada {
  tipo: "cena_carregada";
  nome: string;
  cenas?: Cena[];
  nomes?: Record<string, string>;
}
export interface MsgCenasAtualizadas {
  tipo: "cenas_atualizadas";
  cenas?: Cena[];
  cena_ativa?: string;
}
export interface MsgComandoMedia {
  tipo: "comando_media_executado";
  comando: string;
}
export interface MsgMedidores {
  tipo: "medidores";
  [chave: string]: unknown;
}
export interface MsgMonitorAtualizado {
  tipo: "monitor_atualizado";
  pendentes: number;
}
export interface MsgModoDemo {
  tipo: "modo_demo";
  ativo: boolean;
}
/** RTA da mesa (firmware 1.0.3): as 31 bandas do canal analisado, 1 unidade = 1 dB, 0 = silêncio. `canal` e `bandas` nulos = RTA desligado. */
export interface MsgRtaMesa {
  tipo: "rta_mesa";
  canal: number | null;
  bandas: number[] | null;
  /** A mesa mede um canal por vez e já está medindo este (25 = DIGI) em outro aparelho: nada foi ligado. */
  ocupado?: number;
}
/** Redução de ganho do gate e do compressor (0x0034), em dB, do canal medido. Tudo nulo = medidor parado. */
export interface MsgGrMesa {
  tipo: "gr_mesa";
  canal: number | null;
  gate: number | null;
  comp: number | null;
  ocupado?: number;
}

export type MensagemServidor =
  | MsgEstadoInicial
  | MsgMudanca
  | MsgStatusConexao
  | MsgEstadoLido
  | MsgErro
  | MsgCanalRenomeado
  | MsgAuxRenomeado
  | MsgGrupoRenomeado
  | MsgMasterRenomeado
  | MsgCenaCarregada
  | MsgCenasAtualizadas
  | MsgComandoMedia
  | MsgMedidores
  | MsgModoDemo
  | MsgRtaMesa
  | MsgGrMesa
  | MsgPosicaoOperador
  | MsgOperadorSaiu
  | MsgMonitorAtualizado;

// --- WebSocket: front → servidor -------------------------------------------------------------
export type MensagemCliente =
  | { tipo: "definir"; id: number; valor: number; pre?: number }
  | { tipo: "comando_media"; comando: string; [extra: string]: unknown }
  | { tipo: "dca_alternar_canal"; dca: number; canal: number }
  | { tipo: "dca_limpar"; dca: number }
  | { tipo: "mute_group_alternar_canal"; grupo: number; canal: number }
  | { tipo: "mute_group_limpar"; grupo: number }
  | { tipo: "silenciar_tudo" }
  | { tipo: "desmutar_tudo" }
  | { tipo: "renomear_canal"; canal: number; nome: string }
  | { tipo: "eq_canal_zerar_ganhos"; canal: number }
  | { tipo: "rta_mesa"; canal: number }
  | { tipo: "rta_mesa_parar" }
  | { tipo: "gr_mesa"; canal: number }
  | { tipo: "gr_mesa_parar" }
  | { tipo: "mixer_ativo"; ativo: boolean }
  | { tipo: "tela_ativa"; tela: string }
  | { tipo: "posicao"; tela: string; canal: number }
  | { tipo: "espelhar"; ativo: boolean; id?: string };

// --- Presets de canal (formato vindo do servidor: painel/servidor/presets.py) -----------------
import type { components } from "./gerado/schema";

export type AjustesCanal = components["schemas"]["AjustesCanal"];
export type BandaEq = components["schemas"]["BandaEq"];
export type PresetNovo = components["schemas"]["PresetNovo"];
export interface Preset extends Required<Pick<PresetNovo, "nome" | "ajustes">> {
  id: string;
  fabrica: boolean;
  categoria: string;
  descricao: string;
}
export interface RespostaPresets {
  fabrica: Preset[];
  meus: Preset[];
}

// --- Monitor pessoal (painel/servidor/monitor.py) ----------------------------------------------
export interface PedidoMonitor {
  id: string;
  nome: string;
  ip: string;
  criado_em: number;
}
export interface MusicoMonitor {
  id: string;
  nome: string;
  aux: number;
  ip: string;
  desde: number;
}
export interface PainelMonitor {
  codigo: string;
  pedidos: PedidoMonitor[];
  musicos: MusicoMonitor[];
}
export type ConsultaPedidoMonitor =
  | { status: "pendente" | "recusado" | "expirado" }
  | { status: "aprovado"; token: string; aux: number; usuario: Usuario };

// --- Descoberta da mesa na rede (painel/servidor/descoberta.py) --------------------------------
export interface AchadoMesa {
  ip: string;
  porta: number;
  /** A página do aparelho é a de uma mesa AXIOS (qualquer modelo; ver `modelo`). */
  confirmada: boolean;
  /** É a mesa que o painel está usando agora. */
  conectada: boolean;
  /** É o endereço salvo no config.json. */
  configurada: boolean;
  tempo_ms: number | null;
  rotulo: string;
  /** Título da página da mesa ("AXIOS24S", "AXIOS32"…); null/ausente se não foi lido (ex.: a mesa em uso). */
  modelo?: string | null;
}
export interface RespostaProcuraMesa {
  achados: AchadoMesa[];
  redes: string[];
  porta: number;
  tempo_s: number;
}
