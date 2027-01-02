import { computed, effect, signal } from "@preact/signals";
import { registrarNaoAutorizado, api } from "../api/rest";
import type { MensagemCliente, MensagemServidor, NomesDoMaster } from "../api/tipos";
import { tokenAtual } from "../api/token";
import { ClienteWs, type EstadoWs } from "../api/ws";
import { estadoDeConexao } from "../dominio/conexao";
import { TransporteDireto } from "../mesaDireta/transporte";
import { mostrarAviso } from "./avisos";
import { gateDaDemo, somDemoTocando } from "./demoSom";
import { neutrosParaDesfazer, presetsParaDesfazer } from "./canal";
import { publicarMedidores, zerarMedidores } from "./medidores";
import { comandoDeMidiaExecutado, reiniciarMidia } from "./midia";
import { aplicarMensagemMesa, estadoLido, mesaConectada, modoDemo, resetarMesa } from "./mesa";
import { registrar } from "../mesaDireta/auditoria";
import { esquecerSessao, perfilAtivo } from "../mesaDireta/perfis";
import { demoDireto, ipDireto, modoDireto } from "./modoDireto";
import { pedidosPendentes } from "./monitor";
import { aoReceberReducao } from "./reducaoGanho";
import { aoReceberRtaMesa } from "./rtaMesa";
import { irPara, telaAtual, telaInicial, telaPedidaPeloEndereco } from "./roteador";
import { aplicarUsuario, limparSessao, usuario } from "./sessao";

// Liga o WebSocket ao estado: mensagens do servidor viram signals; comandos saem por `enviar`.

export const estadoWs = signal<EstadoWs>("parado");
export const tentativaWs = signal(0);
/** Quando será a próxima tentativa (ms desde 1970), para a contagem regressiva da tela. */
export const proximaTentativaEm = signal<number | null>(null);

export const conexao = computed(() =>
  estadoDeConexao({ ws: estadoWs.value, mesaConectada: mesaConectada.value, modoDemo: modoDemo.value }),
);

/** O que o front precisa de qualquer transporte: o WebSocket do painel do PC ou a conexão direta com a mesa. */
interface TempoReal {
  iniciar(): void;
  parar(): void;
  tentarAgora(): void;
  enviar(msg: MensagemCliente): boolean;
  readonly proximaTentativaEm: number | null;
}

let cliente: TempoReal | null = null;
const TELAS_COM_MEDIDOR: string[] = ["mixer", "canal", "media", "digifx"];
let pararEfeito: (() => void) | null = null;

function urlWs(): string {
  const protocolo = window.location.protocol === "https:" ? "wss:" : "ws:";
  const token = tokenAtual();
  const consulta = token ? `?token=${encodeURIComponent(token)}` : "";
  return `${protocolo}//${window.location.host}/ws${consulta}`;
}

/** No modo direto o perfil só é conhecido quando a mesa responde: a tela inicial (a do perfil) é escolhida nesse momento. */
let abrirTelaInicialAoConhecerPerfil = false;

function aoMensagem(msg: MensagemServidor): void {
  switch (msg.tipo) {
    case "estado_inicial":
      if (msg.usuario) aplicarUsuario(msg.usuario);
      if (abrirTelaInicialAoConhecerPerfil && msg.usuario) {
        abrirTelaInicialAoConhecerPerfil = false;
        irPara(telaInicial());
      }
      if (msg.monitor_pendentes !== undefined) pedidosPendentes.value = msg.monitor_pendentes;
      aplicarMensagemMesa(msg);
      break;
    case "monitor_atualizado":
      pedidosPendentes.value = msg.pendentes;
      break;
    case "medidores":
      if (!somDemoTocando.value) publicarMedidores(msg); // com a música da demo tocando, valem os medidores do som

      break;
    case "rta_mesa":
      aoReceberRtaMesa(msg);
      break;
    case "gr_mesa":
      // Música da demonstração: o gate que vale é o que está cortando o som que se ouve.
      aoReceberReducao(somDemoTocando.value && msg.canal !== null && msg.gate !== null ? { ...msg, gate: gateDaDemo(msg.canal) ?? msg.gate } : msg);
      break;
    case "comando_media_executado":
      comandoDeMidiaExecutado(msg.comando);
      break;
    case "erro":
      mostrarAviso(msg.mensagem || "Erro na comunicação com a mesa.", "erro");
      break;
    case "erro_permissao":
      mostrarAviso(msg.mensagem || "Você não tem permissão para alterar este controle.", "aviso");
      break;
    case "cena_carregada":
      aplicarMensagemMesa(msg);
      mostrarAviso(`Cena "${msg.nome}" carregada.`, "sucesso");
      break;
    case "status_conexao":
      aplicarMensagemMesa(msg);
      if (!msg.conectado) zerarMedidores(); // mesa fora: barras vazias, nada de nível congelado
      break;
    default:
      aplicarMensagemMesa(msg);
  }
}

/** Sessão acabou (expirou, foi derrubada ou o usuário saiu): limpa tudo. */
export function encerrarSessaoLocal(): void {
  pararTempoReal();
  limparSessao();
  resetarMesa();
  neutrosParaDesfazer.value = {};
  presetsParaDesfazer.value = {};
  reiniciarMidia();
  zerarMedidores();
}

/**
 * Sessão pronta (login novo ou sessão que já existia): abre a tela certa e liga o tempo real.
 * `nova`: acabou de entrar, então vai para a tela inicial do perfil; senão mantém a tela do endereço.
 */
export function iniciarSessao(nova: boolean): void {
  abrirTelaInicialAoConhecerPerfil = nova && modoDireto.peek();
  irPara(nova ? telaInicial() : (telaPedidaPeloEndereco() ?? telaAtual.value));
  iniciarTempoReal();
}

function criarClienteWs(aoEstado: (estado: EstadoWs, tentativa: number) => void): ClienteWs {
  return new ClienteWs({
    url: urlWs,
    aoMensagem,
    aoEstado,
    aoNaoAutorizado: () => {
      // Músico do monitor pessoal (convidado): quem tira é o operador, não o tempo.
      const convidado = String(usuario.peek()?.id ?? "").startsWith("monitor-");
      encerrarSessaoLocal();
      mostrarAviso(
        convidado ? "O seu acesso ao retorno foi encerrado. Para voltar, peça de novo ao operador." : "Sessão expirada. Entre de novo.",
        "aviso",
        6000,
      );
    },
    // O servidor recusa o handshake de token inválido e o navegador só vê "1006": por isso,
    // quando a conexão cai, perguntamos ao servidor se a sessão ainda vale.
    verificarSessao: async () => {
      try {
        return (await api.statusAuth()).autenticado;
      } catch {
        return true; // servidor fora do ar: continua tentando
      }
    },
  });
}

export function iniciarTempoReal(): void {
  pararTempoReal();
  const aoEstado = (estado: EstadoWs, tentativa: number): void => {
    // Sem conexão, o que está na tela pode estar velho: marca como "não lido", o que
    // desabilita os controles de todas as telas até o estado_inicial da reconexão.
    if (estado !== "aberto") estadoLido.value = false;
    estadoWs.value = estado;
    tentativaWs.value = tentativa;
    proximaTentativaEm.value = c.proximaTentativaEm;
  };
  const c: TempoReal = modoDireto.peek()
    ? new TransporteDireto({ ip: ipDireto.peek(), aoMensagem, aoEstado, demo: demoDireto.peek() })
    : criarClienteWs(aoEstado);
  cliente = c;
  // O servidor só manda medidores a quem está no mixer; avisa sempre que a tela muda
  // (e na primeira vez que a conexão abre, pois enviar() antes disso não faz nada).
  pararEfeito = effect(() => {
    const tela = telaAtual.value;
    const aberto = estadoWs.value === "aberto";
    if (!aberto) return;
    c.enviar({ tipo: "tela_ativa", tela });
    // Medidores aparecem no mixer, na tela do canal e na de mídia (gravador e coaxial).
    c.enviar({ tipo: "mixer_ativo", ativo: TELAS_COM_MEDIDOR.includes(tela) });
  });
  c.iniciar();
}

export function pararTempoReal(): void {
  pararEfeito?.();
  pararEfeito = null;
  cliente?.parar();
  cliente = null;
  proximaTentativaEm.value = null;
}

export function tentarAgora(): void {
  cliente?.tentarAgora();
}

export const AVISO_SEM_CONEXAO = "Sem conexão com o painel: o comando não foi enviado.";

/** Manda um comando à mesa. Devolve false (e avisa na tela) se a conexão não está aberta. */
export function enviar(msg: MensagemCliente): boolean {
  const ok = cliente?.enviar(msg) ?? false;
  if (!ok) mostrarAviso(AVISO_SEM_CONEXAO, "erro", 4000);
  return ok;
}

/** Liga/desliga o 48 V pela sequência segura: no servidor do PC ou, no modo direto, no próprio aparelho. */
export async function canal48v(canal: number, ligar: boolean, confirmacao: boolean): Promise<void> {
  if (cliente instanceof TransporteDireto) return cliente.mesa.alternar48v(canal, ligar, confirmacao);
  if (modoDireto.peek()) throw new Error("A mesa não está conectada.");
  await api.canal48v(canal, ligar, confirmacao);
}

/** Zera os ganhos do EQ da saída: no servidor do PC ou, no modo direto, direto na mesa. */
export async function zerarEqMaster(lado: "lr" | "l" | "r" = "lr"): Promise<void> {
  if (cliente instanceof TransporteDireto) return cliente.mesa.zerarGanhosEqMaster(lado);
  if (modoDireto.peek()) throw new Error("A mesa não está conectada.");
  await api.zerarEqMaster(lado);
}

/** O administrador libera a escrita numa mesa de outro modelo: no servidor do PC ou, no modo direto, neste aparelho. */
export async function liberarModelo(): Promise<void> {
  if (cliente instanceof TransporteDireto) return cliente.mesa.liberarModelo();
  if (modoDireto.peek()) throw new Error("A mesa não está conectada.");
  await api.liberarModelo();
}

/** Renomeia um retorno: no servidor do PC ou, no modo direto, neste aparelho. */
export async function renomearAux(aux: number, nome: string): Promise<void> {
  if (cliente instanceof TransporteDireto) return cliente.renomearAux(aux, nome);
  if (modoDireto.peek()) throw new Error("A mesa não está conectada.");
  await api.renomearAux(aux, nome);
}

/** Renomeia um DCA ou grupo de mute: no servidor do PC ou, no modo direto, neste aparelho. */
export async function renomearGrupo(tipo: "dca" | "mute", grupo: number, nome: string): Promise<void> {
  if (cliente instanceof TransporteDireto) return cliente.renomearGrupo(tipo, grupo, nome);
  if (modoDireto.peek()) throw new Error("A mesa não está conectada.");
  await api.renomearGrupo(tipo, grupo, nome);
}

/** Dá nome à saída principal e a cada lado: no servidor do PC ou, no modo direto, neste aparelho. */
export async function renomearMaster(novos: NomesDoMaster): Promise<void> {
  if (cliente instanceof TransporteDireto) return cliente.renomearMaster(novos);
  if (modoDireto.peek()) throw new Error("A mesa não está conectada.");
  await api.renomearMaster(novos);
}

/** A conexão está aberta agora? (Para não mostrar na tela um valor que não vai chegar à mesa.) */
export function conexaoAberta(): boolean {
  return estadoWs.peek() === "aberto";
}

/** Saída completa: avisa o servidor (apaga cookie e sessão) e limpa o estado local. */
export async function sair(): Promise<void> {
  try {
    if (!modoDireto.peek()) await api.logout();
  } catch {
    /* sem rede ou sessão já expirada: sai do mesmo jeito */
  }
  if (modoDireto.peek()) {
    registrar("Saiu do app", perfilAtivo.peek().nome);
    esquecerSessao(); // "Sair" de verdade: da próxima vez pede o perfil e o PIN
  }
  encerrarSessaoLocal();
}

// Resposta 401 em qualquer chamada REST com sessão ativa = sessão expirada.
registrarNaoAutorizado(() => {
  encerrarSessaoLocal();
  mostrarAviso("Sessão expirada. Entre de novo.", "aviso", 5000);
});
