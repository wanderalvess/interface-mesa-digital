import { apagarToken, tokenAtual } from "./token";
import type {
  AjustesCanal,
  RespostaProcuraMesa,
  ConsultaPedidoMonitor,
  PainelMonitor,
  Preset,
  PresetNovo,
  RespostaPresets,
  CorpoUsuario,
  CredenciaisLogin,
  RespostaAutostart,
  RespostaConectados,
  RespostaOperadores,
  RespostaLogin,
  RespostaMe,
  RespostaPerfis,
  RespostaStatusAuth,
  RespostaTesteMesa,
  DispositivosMedicao,
  LeituraRta,
  NomesDoMaster,
  RespostaCenas,
  ResultadoAlinhamento,
  ResultadoSweep,
  UsuarioLista,
} from "./tipos";
import type { Permissoes } from "../dominio/permissoes";
import type { PreviaBackup } from "../dominio/backup";
import type { Macro, MacroNova, RespostaMacros } from "../dominio/macros";

/** Erro de chamada à API, já com texto em português para mostrar ao usuário. */
export class ErroApi extends Error {
  readonly status: number;
  /** Corpo JSON da resposta de erro (alguns erros trazem dados extras, como os canais de 48 V). */
  readonly corpo: unknown;
  constructor(status: number, mensagem: string, corpo: unknown = null) {
    super(mensagem);
    this.name = "ErroApi";
    this.status = status;
    this.corpo = corpo;
  }
}

type Metodo = "GET" | "POST" | "PUT" | "DELETE";

let aoNaoAutorizado: (() => void) | null = null;
/** O estado registra aqui o que fazer quando o servidor responde 401 (sessão expirada). */
export function registrarNaoAutorizado(cb: (() => void) | null): void {
  aoNaoAutorizado = cb;
}

function mensagemDoErro(status: number, corpo: unknown): string {
  const c = corpo as { detail?: unknown; detalhe?: unknown } | null;
  const detalhe = c?.detail ?? c?.detalhe;
  if (typeof detalhe === "string" && detalhe.trim()) return detalhe;
  if (Array.isArray(detalhe)) return "Algum campo está inválido. Confira e tente de novo.";
  if (status === 401) return "Sessão expirada. Entre de novo.";
  if (status === 403) return "Você não tem permissão para fazer isso.";
  if (status === 404) return "Não encontrado.";
  if (status === 503) return "A mesa está desconectada.";
  return `Erro ${status} no painel.`;
}

export async function chamar<T>(metodo: Metodo, caminho: string, corpo?: unknown | Blob): Promise<T> {
  const cabecalhos: Record<string, string> = {};
  const token = tokenAtual();
  if (token) cabecalhos.Authorization = `Bearer ${token}`;
  if (corpo !== undefined) cabecalhos["Content-Type"] = corpo instanceof Blob ? "application/zip" : "application/json";

  let resp: Response;
  try {
    resp = await fetch(caminho, {
      method: metodo,
      headers: cabecalhos,
      body: corpo === undefined ? undefined : corpo instanceof Blob ? corpo : JSON.stringify(corpo),
      credentials: "same-origin",
    });
  } catch {
    throw new ErroApi(0, "Sem conexão com o painel. Confira a rede e tente de novo.");
  }

  let dados: unknown = null;
  const texto = await resp.text();
  if (texto) {
    try {
      dados = JSON.parse(texto);
    } catch {
      dados = null;
    }
  }

  if (!resp.ok) {
    // Login com senha errada também volta 401: só trata como "expirada" se havia sessão.
    if (resp.status === 401 && token) {
      apagarToken();
      aoNaoAutorizado?.();
    }
    throw new ErroApi(resp.status, mensagemDoErro(resp.status, dados), dados);
  }
  return dados as T;
}

/** Baixa um arquivo da API (com a sessão). Devolve o conteúdo e o nome sugerido pelo servidor. */
export async function baixarArquivo(caminho: string): Promise<{ blob: Blob; nome: string }> {
  const cabecalhos: Record<string, string> = {};
  const token = tokenAtual();
  if (token) cabecalhos.Authorization = `Bearer ${token}`;
  let resp: Response;
  try {
    resp = await fetch(caminho, { headers: cabecalhos, credentials: "same-origin" });
  } catch {
    throw new ErroApi(0, "Sem conexão com o painel. Confira a rede e tente de novo.");
  }
  if (!resp.ok) {
    let dados: unknown = null;
    try {
      dados = await resp.json();
    } catch {
      dados = null;
    }
    throw new ErroApi(resp.status, mensagemDoErro(resp.status, dados), dados);
  }
  const nome = /filename="?([^";]+)"?/.exec(resp.headers.get("content-disposition") ?? "")?.[1] ?? "painel-backup.zip";
  return { blob: await resp.blob(), nome };
}

// Chamadas usadas desde já; as outras entram junto com cada tela.
/** Resposta de GET /api/atualizacao (painel/servidor/atualizador.py). */
export interface InfoAtualizacaoApi {
  atual: string;
  ultima: string;
  nova: boolean;
  notas: string;
  url: string;
  pode_instalar: boolean;
  erro: string | null;
}

export const api = {
  statusSetup: () => chamar<{ configurado: boolean; local: boolean; sem_pin?: boolean }>("GET", "/api/setup/status"),
  verSemPin: () => chamar<{ ativo: boolean }>("GET", "/api/auth/sem-pin"),
  mudarSemPin: (ativo: boolean) => chamar<{ ativo: boolean }>("PUT", "/api/auth/sem-pin", { ativo }),
  configurarPin: (pin: string) => chamar<RespostaLogin>("POST", "/api/setup", { pin }),
  login: (c: CredenciaisLogin) => chamar<RespostaLogin>("POST", "/api/login", c),
  logout: () => chamar<{ sucesso: boolean }>("POST", "/api/logout"),
  eu: () => chamar<RespostaMe>("GET", "/api/auth/me"),
  statusAuth: () => chamar<RespostaStatusAuth>("GET", "/api/auth/status"),
  estado: () => chamar<Record<string, unknown>>("GET", "/api/estado"),
  info: () => chamar<Record<string, unknown>>("GET", "/api/info"),
  atualizacao: (forcar = false) => chamar<InfoAtualizacaoApi>("GET", `/api/atualizacao${forcar ? "?forcar=true" : ""}`),
  instalarAtualizacao: () => chamar<{ iniciado: boolean; versao_nova: string }>("POST", "/api/atualizacao/instalar"),

  // Mixer, canal e EQ
  canal48v: (canal: number, ligar: boolean, confirmacao: boolean) =>
    chamar<{ sucesso: boolean }>("POST", "/api/canal/48v", { canal, ligar, confirmacao }),
  zerarEqMaster: (lado: "lr" | "l" | "r" = "lr") => chamar<{ sucesso: boolean }>("POST", `/api/eq/master/zerar-ganhos${lado === "lr" ? "" : `?lado=${lado}`}`),
  zerarEqCanal: (canal: number) => chamar<{ sucesso: boolean }>("POST", `/api/canal/${canal}/eq/zerar-ganhos`),

  // Monitor pessoal (músico pede acesso; operador aprova)
  monitorPedir: (nome: string, codigo: string) => chamar<{ id: string; segredo: string }>("POST", "/api/monitor/pedir", { nome, codigo }),
  monitorConsultar: (id: string, segredo: string) =>
    chamar<ConsultaPedidoMonitor>("GET", `/api/monitor/pedido/${encodeURIComponent(id)}?segredo=${encodeURIComponent(segredo)}`),
  monitorPainel: () => chamar<PainelMonitor>("GET", "/api/monitor"),
  monitorTrocarCodigo: () => chamar<{ codigo: string }>("POST", "/api/monitor/codigo/trocar"),
  monitorAprovar: (id: string, aux: number) => chamar<{ sucesso: boolean }>("POST", `/api/monitor/pedidos/${encodeURIComponent(id)}/aprovar`, { aux }),
  monitorRecusar: (id: string) => chamar<{ sucesso: boolean }>("POST", `/api/monitor/pedidos/${encodeURIComponent(id)}/recusar`),
  monitorEncerrar: (id: string) => chamar<{ sucesso: boolean }>("POST", `/api/monitor/musicos/${encodeURIComponent(id)}/encerrar`),

  // Presets de canal
  presets: () => chamar<RespostaPresets>("GET", "/api/presets"),
  salvarPreset: (novo: PresetNovo) => chamar<{ sucesso: boolean; preset: Preset }>("POST", "/api/presets", novo),
  excluirPreset: (id: string) => chamar<{ sucesso: boolean }>("DELETE", `/api/presets/${encodeURIComponent(id)}`),
  ajustesDoCanal: (canal: number) => chamar<{ canal: number; ajustes: AjustesCanal }>("GET", `/api/canal/${canal}/ajustes`),
  aplicarAjustes: (canal: number, ajustes: AjustesCanal) =>
    chamar<{ sucesso: boolean; escritos: number; anterior: AjustesCanal | null }>("POST", `/api/canal/${canal}/ajustes`, { ajustes }),

  // Medição (só administrador)
  medicaoDispositivos: () => chamar<DispositivosMedicao>("GET", "/api/medicao/dispositivos"),
  rtaIniciar: (dispositivo: number | null, simulado: boolean) => chamar<{ ok: boolean }>("POST", "/api/medicao/rta/iniciar", { dispositivo, simulado }),
  rtaLer: () => chamar<LeituraRta>("GET", "/api/medicao/rta"),
  rtaParar: () => chamar<{ ok: boolean }>("POST", "/api/medicao/rta/parar", {}),
  sweep: (corpo: { entrada: number | null; saida: number | null; nivel_db: number; simulado: boolean; confirmar_volume: boolean }) =>
    chamar<ResultadoSweep>("POST", "/api/medicao/sweep", corpo),
  alinhamento: (corpo: { chegada_a_ms: number; chegada_b_ms: number; nome_a: string; nome_b: string }) =>
    chamar<ResultadoAlinhamento>("POST", "/api/medicao/alinhamento", corpo),

  // Cenas
  cenas: () => chamar<RespostaCenas>("GET", "/api/cenas"),
  visualCanais: () => chamar<{ visual: Record<string, { icone?: string; cor?: string }> }>("GET", "/api/canais/visual"),
  salvarVisualCanais: (visual: Record<string, { icone?: string; cor?: string }>) => chamar<{ visual: Record<string, { icone?: string; cor?: string }> }>("PUT", "/api/canais/visual", { visual }),
  protecaoCenas: () => chamar<{ canais: number[] }>("GET", "/api/cenas/protecao"),
  definirProtecaoCenas: (canais: number[]) => chamar<{ canais: number[] }>("PUT", "/api/cenas/protecao", { canais }),
  salvarCena: (nome: string) => chamar<unknown>("POST", "/api/cenas", { nome }),
  carregarCena: (nome: string, confirmar48v: boolean) =>
    chamar<{ canais_preservados?: number[] }>("POST", `/api/cenas/${encodeURIComponent(nome)}/carregar`, { confirmar_48v: confirmar48v }),
  renomearAux: (aux: number, nome: string) => chamar<{ sucesso: boolean; aux: number; nome: string }>("POST", "/api/aux/nome", { aux, nome }),
  renomearGrupo: (tipo: "dca" | "mute", grupo: number, nome: string) => chamar<{ sucesso: boolean }>("POST", "/api/grupo/nome", { tipo, grupo, nome }),
  renomearMaster: (nomes: NomesDoMaster) => chamar<{ sucesso: boolean; nomes: NomesDoMaster }>("POST", "/api/master/nome", nomes),
  renomearCena: (nome: string, novoNome: string) =>
    chamar<unknown>("POST", `/api/cenas/${encodeURIComponent(nome)}/renomear`, { novo_nome: novoNome }),
  excluirCena: (nome: string) => chamar<unknown>("DELETE", `/api/cenas/${encodeURIComponent(nome)}`),

  // Backup completo (só administrador)
  backupPrevia: (arquivo: Blob) => chamar<PreviaBackup>("POST", "/api/backup/previa", arquivo),
  backupRestaurar: (arquivo: Blob, itens: string) =>
    chamar<{ sucesso: boolean; restaurados: Record<string, number> }>("POST", `/api/backup/restaurar?itens=${encodeURIComponent(itens)}`, arquivo),

  // Cena em arquivo (levar a outro painel)
  exportarCena: (nome: string) => chamar<{ tipo: string; nome: string; valores: Record<string, number>; nomes_canais: Record<string, string> }>("GET", `/api/cenas/${encodeURIComponent(nome)}/exportar`),
  importarCena: (cena: { nome: string; valores: Record<string, number>; nomes_canais: Record<string, string>; substituir: boolean }) =>
    chamar<{ nome: string; ajustes: number; descartados: number }>("POST", "/api/cenas/importar", cena),
  // Registro de alterações (só administrador). `t` vem em segundos.
  auditoria: () => chamar<{ registros: { t: number; quem: string; acao: string }[]; limite: number }>("GET", "/api/auditoria"),
  limparAuditoria: () => chamar<unknown>("DELETE", "/api/auditoria"),
  // Macros
  macros: () => chamar<RespostaMacros>("GET", "/api/macros"),
  criarMacro: (m: MacroNova) => chamar<{ macro: Macro }>("POST", "/api/macros", m),
  editarMacro: (id: string, m: MacroNova) => chamar<{ macro: Macro }>("PUT", `/api/macros/${encodeURIComponent(id)}`, m),
  excluirMacro: (id: string) => chamar<unknown>("DELETE", `/api/macros/${encodeURIComponent(id)}`),
  executarMacro: (id: string) => chamar<{ executada: string; comandos: number }>("POST", `/api/macros/${encodeURIComponent(id)}/executar`, {}),
  desfazerMacro: () => chamar<{ desfeita: string }>("POST", "/api/macros/desfazer", {}),

  // Sistema
  novidades: () => chamar<{ versao_painel: string; texto: string }>("GET", "/api/novidades"),
  operadores: () => chamar<RespostaOperadores>("GET", "/api/operadores"),
  conectados: () => chamar<RespostaConectados>("GET", "/api/conectados"),
  autostart: () => chamar<RespostaAutostart>("GET", "/api/sistema/autostart"),
  definirAutostart: (ativar: boolean) => chamar<RespostaAutostart>("POST", "/api/sistema/autostart", { ativar }),
  modoDemo: () => chamar<{ modo_demo: boolean }>("GET", "/api/mesa/modo-demo"),
  definirModoDemo: (ativo: boolean) => chamar<{ sucesso: boolean; modo_demo: boolean }>("POST", "/api/mesa/modo-demo", { ativo }),
  conectarMesa: (ip: string, apenasTestar: boolean) =>
    chamar<RespostaTesteMesa>("POST", "/api/mesa/conectar", { ip, porta: 8088, apenas_testar: apenasTestar }),
  liberarModelo: () => chamar<{ sucesso: boolean }>("POST", "/api/mesa/liberar-modelo"),
  procurarMesa: () => chamar<RespostaProcuraMesa>("POST", "/api/mesa/procurar"),
  perfis: () => chamar<RespostaPerfis>("GET", "/api/auth/perfis"),
  salvarPerfil: (papel: string, permissoes: Permissoes) =>
    chamar<{ sucesso: boolean }>("PUT", `/api/auth/perfis/${encodeURIComponent(papel)}`, permissoes),
  restaurarPerfil: (papel: string) => chamar<{ sucesso: boolean }>("DELETE", `/api/auth/perfis/${encodeURIComponent(papel)}`),
  usuarios: () => chamar<{ usuarios: UsuarioLista[] }>("GET", "/api/usuarios"),
  criarUsuario: (corpo: CorpoUsuario) => chamar<{ sucesso: boolean }>("POST", "/api/usuarios", corpo),
  atualizarUsuario: (id: string, corpo: Omit<CorpoUsuario, "id">) =>
    chamar<{ sucesso: boolean }>("PUT", `/api/usuarios/${encodeURIComponent(id)}`, corpo),
  excluirUsuario: (id: string) => chamar<{ sucesso: boolean }>("DELETE", `/api/usuarios/${encodeURIComponent(id)}`),
  redefinirSenha: (id: string, novaSenha: string | null, novoPin: string | null) =>
    chamar<{ sucesso: boolean }>("POST", `/api/usuarios/${encodeURIComponent(id)}/redefinir-senha`, {
      nova_senha: novaSenha,
      novo_pin: novoPin,
    }),
};
