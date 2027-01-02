import { firmwareMesa } from "./firmware";
import { motivoSoLeitura } from "./modoSeguro";
import { nomeEm, rotuloEm } from "../dominio/nomes";
import { nomeDoPar } from "../dominio/retornos";
import { batch, signal, type Signal } from "@preact/signals";
import type { Cena, MensagemServidor } from "../api/tipos";

// Estado da mesa. Cada parâmetro (fader, mute, EQ…) tem o seu próprio signal: quando a mesa
// manda uma mudança, só os componentes que mostram aquele parâmetro são redesenhados.

const sinais = new Map<number, Signal<number | undefined>>();

/** Signal do parâmetro `id` (criado na primeira vez). `undefined` = ainda não lido da mesa. */
export function valorDe(id: number): Signal<number | undefined> {
  let s = sinais.get(id);
  if (!s) {
    s = signal<number | undefined>(undefined);
    sinais.set(id, s);
  }
  return s;
}

/** Lê o valor agora, sem assinar mudanças (para usar dentro de handlers). */
export function lerValor(id: number): number | undefined {
  return valorDe(id).peek();
}

/** Todos os valores já lidos da mesa (id -> valor), sem assinar mudanças. */
export function valoresLidos(): Map<number, number> {
  const m = new Map<number, number>();
  for (const [id, s] of sinais) {
    const v = s.peek();
    if (v !== undefined) m.set(id, v);
  }
  return m;
}

export const mesaConectada = signal(false);
/** Por que a mesa caiu, quando ela disse (ex.: "outro aparelho está no controle"). null = sem motivo conhecido. */
export const motivoMesaFora = signal<string | null>(null);
export const estadoLido = signal(false);
export const modoDemo = signal(false);
export const ipMesa = signal("192.168.1.1");
export const nomes = signal<Record<string, string>>({});
export const cenas = signal<Cena[]>([]);
export const cenaAtiva = signal("");
/** Identificação deste aparelho no servidor (vem no estado inicial). */
export const minhaConexao = signal("");
/** Última posição (tela e canal) que um aparelho avisou; quem o segue navega junto. `n` muda a cada aviso. */
export const posicaoRecebida = signal<{ id: string; tela: string; canal: number; n: number } | null>(null);
/** Id do último aparelho que saiu (para quem o seguia voltar ao normal). */
export const operadorSaiu = signal<{ id: string; n: number } | null>(null);

/** Nome do canal (o que o operador escreveu), ou o padrão "CH n". */
export function nomeDoCanal(canal: number): string {
  return nomes.value[String(canal)] || `CH ${canal}`;
}

/** Nome do retorno (o que o administrador escreveu), ou o padrão "AUX n". */
export function nomeDoAux(aux: number): string {
  return nomes.value[`aux${aux}`] || `AUX ${aux}`;
}

/** Nome do DCA ou do grupo de mute (o que o administrador escreveu), ou o padrão "DCA n" / "Mute n". */
export function nomeDoGrupo(tipo: "dca" | "mute", grupo: number): string {
  return nomes.value[`${tipo}${grupo}`] || `${tipo === "dca" ? "DCA" : "Mute"} ${grupo}`;
}

/** Nome da saída principal (o que o administrador escreveu), ou "Master"; com o lado, o nome dele ou "Master L" / "Master R". */
export function nomeDoMaster(lado?: "l" | "r"): string {
  const geral = nomes.value.master || "Master";
  return lado ? nomes.value[`master_${lado}`] || `${geral} ${lado.toUpperCase()}` : geral;
}

/** Só o nome que a pessoa deu, ou "". Chaves: "3" (canal), "aux1", "dca1", "mute1", "master", "master_l", "master_r". */
export const nomeDado = (chave: string): string => nomeEm(nomes.value, chave);
/** O que a mesa chama + o nome dado: "AUX 1 (Bateria)". Sem nome, só "AUX 1". */
export const rotuloComNome = (rotulo: string, chave: string): string => rotuloEm(nomes.value, rotulo, chave);

/** "CH 3 (Tom 1)"; 25 é o DIGI, como nas listas da mesa. */
export const rotuloDoCanal = (c: number): string => (c === 25 ? "DIGI" : rotuloComNome(`CH ${c}`, String(c)));
/** "AUX 1 (Bateria)". */
export const rotuloDoAux = (k: number): string => rotuloComNome(`AUX ${k}`, `aux${k}`);
/** "DCA 1 (Bateria)", "Grupo de mute 1 (Banda inteira)". */
export const rotuloDoGrupo = (tipo: "dca" | "mute", k: number): string => rotuloComNome(`${tipo === "dca" ? "DCA" : "Grupo de mute"} ${k}`, `${tipo}${k}`);
/** Para listas que já dizem "canais" ou "AUX": "3 (Tom 1)". */
export const canalNaLista = (c: number): string => rotuloComNome(String(c), String(c));
export const auxNaLista = (k: number): string => rotuloComNome(String(k), `aux${k}`);

/** O nome dado ao lado da saída; sem ele, o nome dado à saída inteira; sem os dois, "". */
export const nomeDadoDoLado = (lado: "l" | "r"): string => nomeDado(`master_${lado}`) || nomeDado("master");
/** "Master L (Caixas)". */
export function rotuloDoLado(lado: "l" | "r"): string {
  const nome = nomeDadoDoLado(lado);
  return `Master ${lado.toUpperCase()}${nome ? ` (${nome})` : ""}`;
}

/** Nomes dos dois retornos de um par: "Bateria / Baixista"; um nome só se forem iguais ou só um tiver; "" se nenhum. */
export function nomeDadoDoPar(par: number): string {
  const dados = [nomeDado(`aux${2 * par - 1}`), nomeDado(`aux${2 * par}`)].filter(Boolean);
  return [...new Set(dados)].join(" / ");
}
/** "AUX 1 & 2 (Bateria / Baixista)". */
export function rotuloDoPar(par: number): string {
  const nome = nomeDadoDoPar(par);
  return nome ? `${nomeDoPar(par)} (${nome})` : nomeDoPar(par);
}

function definirStatus(conectado: boolean, lido: boolean | undefined, motivo?: string | null): void {
  mesaConectada.value = Boolean(conectado);
  if (conectado) motivoMesaFora.value = null;
  else if (motivo !== undefined) motivoMesaFora.value = motivo;
  if (lido !== undefined) estadoLido.value = Boolean(lido);
  else if (!conectado) estadoLido.value = false;
}

/** Aplica as mensagens do servidor que mudam o estado da mesa. As demais são ignoradas aqui. */
export function aplicarMensagemMesa(msg: MensagemServidor): void {
  switch (msg.tipo) {
    case "estado_inicial":
      batch(() => {
        if (msg.modo_demo !== undefined) modoDemo.value = Boolean(msg.modo_demo);
        definirStatus(msg.conectado, msg.estado_lido);
        motivoSoLeitura.value = msg.so_leitura ?? null;
        firmwareMesa.value = msg.conectado ? (msg.firmware ?? null) : null;
        if (msg.ip_mesa) ipMesa.value = msg.ip_mesa;
        if (msg.conexao_id) minhaConexao.value = msg.conexao_id;
        if (msg.nomes) nomes.value = msg.nomes;
        if (msg.cenas) cenas.value = msg.cenas;
        if (msg.cena_ativa) cenaAtiva.value = msg.cena_ativa;
        if (msg.estado) {
          for (const [id, valor] of Object.entries(msg.estado)) valorDe(Number(id)).value = valor;
        }
      });
      break;
    case "mudanca":
      valorDe(msg.id).value = msg.valor;
      break;
    case "status_conexao":
      batch(() => {
        if (msg.ip_mesa) ipMesa.value = msg.ip_mesa; // o endereço pode ter sido trocado por outro aparelho
        definirStatus(msg.conectado, msg.estado_lido, msg.motivo);
        motivoSoLeitura.value = msg.conectado ? (msg.so_leitura ?? null) : null;
        firmwareMesa.value = msg.conectado ? (msg.firmware ?? null) : null;
      });
      break;
    case "estado_lido":
      estadoLido.value = Boolean(msg.estado_lido);
      break;
    case "canal_renomeado":
      nomes.value = { ...nomes.value, [String(msg.canal)]: msg.nome };
      break;
    case "aux_renomeado": {
      const novos = { ...nomes.value };
      if (msg.nome) novos[`aux${msg.aux}`] = msg.nome;
      else delete novos[`aux${msg.aux}`];
      nomes.value = novos;
      break;
    }
    case "grupo_renomeado": {
      const novos = { ...nomes.value };
      const chave = `${msg.grupo_tipo}${msg.grupo}`;
      if (msg.nome) novos[chave] = msg.nome;
      else delete novos[chave];
      nomes.value = novos;
      break;
    }
    case "master_renomeado": {
      const novos = { ...nomes.value };
      for (const chave of ["master", "master_l", "master_r"] as const) {
        if (msg.nomes[chave]) novos[chave] = msg.nomes[chave];
        else delete novos[chave];
      }
      nomes.value = novos;
      break;
    }
    case "cena_carregada":
      batch(() => {
        cenaAtiva.value = msg.nome;
        if (msg.cenas) cenas.value = msg.cenas;
        if (msg.nomes) nomes.value = msg.nomes;
      });
      break;
    case "cenas_atualizadas":
      batch(() => {
        if (msg.cenas) cenas.value = msg.cenas;
        if (msg.cena_ativa) cenaAtiva.value = msg.cena_ativa;
      });
      break;
    case "modo_demo":
      modoDemo.value = Boolean(msg.ativo);
      break;
    case "posicao_operador":
      posicaoRecebida.value = { id: msg.id, tela: msg.tela, canal: msg.canal, n: (posicaoRecebida.value?.n ?? 0) + 1 };
      break;
    case "operador_saiu":
      operadorSaiu.value = { id: msg.id, n: (operadorSaiu.value?.n ?? 0) + 1 };
      break;
    default:
      break;
  }
}

/** Esquece tudo (logout ou troca de usuário). Os signals continuam existindo, só voltam a "vazio". */
export function resetarMesa(): void {
  batch(() => {
    for (const s of sinais.values()) s.value = undefined;
    mesaConectada.value = false;
    motivoMesaFora.value = null;
    motivoSoLeitura.value = null;
    firmwareMesa.value = null;
    estadoLido.value = false;
    modoDemo.value = false;
    nomes.value = {};
    cenas.value = [];
    cenaAtiva.value = "";
  });
}
