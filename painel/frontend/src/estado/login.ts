import { signal } from "@preact/signals";
import { ErroApi, api } from "../api/rest";
import type { CredenciaisLogin } from "../api/tipos";
import { acrescentarDigito, apagarUltimo, pinCompleto, somenteDigitos } from "../dominio/pin";
import { mostrarAviso } from "./avisos";
import { iniciarSessao } from "./controlador";
import { irPara } from "./roteador";
import { entrar, entrarComoConvidado } from "./sessao";

// Estado da tela de entrada. Os campos ficam aqui (e não no componente) para sobreviverem
// à troca entre "usuário e senha" e "PIN" e para dar para testar sem desenhar nada.

export type ModoLogin = "senha" | "pin" | "musico";

export const modoLogin = signal<ModoLogin>("senha");
export const usuarioDigitado = signal("");
export const senhaDigitada = signal("");
export const pinDigitado = signal("");
/** "Manter conectado neste aparelho (30 dias)". Começa marcado. */
export const manterConectado = signal(true);
export const erroLogin = signal("");
export const entrando = signal(false);
export const ajudaSenhaAberta = signal(false);

/** No celular e no tablet (toque) o teclado de PIN é o jeito mais rápido; no notebook, usuário e senha. */
function modoInicial(): ModoLogin {
  const toque = typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
  return toque ? "pin" : "senha";
}

export function reiniciarLogin(): void {
  pararEspera();
  pedidoMusico.value = null;
  nomeMusico.value = "";
  codigoMusico.value = "";
  modoLogin.value = modoInicial();
  usuarioDigitado.value = "";
  senhaDigitada.value = "";
  pinDigitado.value = "";
  manterConectado.value = true;
  erroLogin.value = "";
  entrando.value = false;
  ajudaSenhaAberta.value = false;
}

export function trocarModo(modo: ModoLogin): void {
  if (modo !== "musico") cancelarPedido();
  modoLogin.value = modo;
  erroLogin.value = "";
  pinDigitado.value = "";
}

export function digitarPin(digito: string): void {
  if (entrando.value) return;
  erroLogin.value = "";
  pinDigitado.value = acrescentarDigito(pinDigitado.value, digito);
}
export function apagarDigitoPin(): void {
  pinDigitado.value = apagarUltimo(pinDigitado.value);
}
export function limparPin(): void {
  pinDigitado.value = "";
}
export function colarPin(texto: string): void {
  pinDigitado.value = somenteDigitos(texto);
}

export function podeEnviarSenha(): boolean {
  return usuarioDigitado.value.trim() !== "" && senhaDigitada.value !== "" && !entrando.value;
}
export function podeEnviarPin(): boolean {
  return pinCompleto(pinDigitado.value) && !entrando.value;
}

/** Texto para mostrar quando o servidor recusa. Erros de senha/PIN ficam genéricos de propósito. */
function mensagemDeFalha(erro: unknown, generica: string): string {
  if (!(erro instanceof ErroApi)) return "Não foi possível entrar. Tente de novo.";
  if ([400, 401, 403].includes(erro.status)) return generica;
  return erro.message; // 429 (bloqueio por tentativas), sem rede, erro do servidor…
}

async function tentar(credenciais: CredenciaisLogin, generica: string): Promise<boolean> {
  if (entrando.value) return false;
  entrando.value = true;
  erroLogin.value = "";
  try {
    const u = await entrar({ ...credenciais, lembrar: manterConectado.value });
    mostrarAviso(`Bem-vindo, ${u.nome}!`, "sucesso");
    iniciarSessao(true);
    senhaDigitada.value = "";
    pinDigitado.value = "";
    return true;
  } catch (e) {
    erroLogin.value = mensagemDeFalha(e, generica);
    return false;
  } finally {
    entrando.value = false;
  }
}

export async function entrarComSenha(): Promise<boolean> {
  if (!podeEnviarSenha()) return false;
  return tentar({ usuario: usuarioDigitado.value.trim(), senha: senhaDigitada.value }, "Usuário ou senha incorretos.");
}

export async function entrarComPin(): Promise<boolean> {
  if (!podeEnviarPin()) return false;
  const ok = await tentar({ pin: pinDigitado.value }, "PIN incorreto. Tente novamente.");
  if (!ok) limparPin(); // PIN errado: começa de novo
  return ok;
}

/** Painel sem PIN (o administrador ligou em Sistema): entra como administrador, sem digitar nada. */
export async function entrarSemPin(): Promise<boolean> {
  return tentar({}, "O painel agora exige PIN. Recarregue a página.");
}

// --- Músico: pedir acesso ao próprio retorno (monitor pessoal) ----------------------------------

export const nomeMusico = signal("");
export const codigoMusico = signal("");
/** Pedido enviado e esperando o operador. */
export const pedidoMusico = signal<{ id: string; segredo: string } | null>(null);
export const INTERVALO_CONSULTA_MS = 2000;
let timerPedido: ReturnType<typeof setTimeout> | null = null;

function pararEspera(): void {
  if (timerPedido !== null) clearTimeout(timerPedido);
  timerPedido = null;
}

function agendarConsulta(): void {
  pararEspera();
  timerPedido = setTimeout(() => void consultarPedido(), INTERVALO_CONSULTA_MS);
}

export function podePedirAcesso(): boolean {
  return nomeMusico.value.trim() !== "" && /^\d{4}$/.test(codigoMusico.value) && !entrando.value && !pedidoMusico.value;
}

export async function pedirAcessoMusico(): Promise<boolean> {
  if (!podePedirAcesso()) return false;
  entrando.value = true;
  erroLogin.value = "";
  try {
    pedidoMusico.value = await api.monitorPedir(nomeMusico.value.trim(), codigoMusico.value);
    agendarConsulta();
    return true;
  } catch (e) {
    erroLogin.value = e instanceof ErroApi ? e.message : "Não foi possível pedir acesso. Tente de novo.";
    return false;
  } finally {
    entrando.value = false;
  }
}

/** Pergunta ao servidor se o operador já respondeu. Chamado a cada 2 s enquanto espera. */
export async function consultarPedido(): Promise<void> {
  const p = pedidoMusico.peek();
  if (!p) return;
  let r;
  try {
    r = await api.monitorConsultar(p.id, p.segredo);
  } catch {
    if (pedidoMusico.peek() === p) agendarConsulta(); // rede oscilou: tenta de novo
    return;
  }
  if (pedidoMusico.peek() !== p) return; // cancelado enquanto esperava a resposta
  if (r.status === "pendente") {
    agendarConsulta();
    return;
  }
  pararEspera();
  pedidoMusico.value = null;
  if (r.status === "aprovado") {
    entrarComoConvidado(r.token, r.usuario);
    mostrarAviso(`Pronto, ${r.usuario.nome}! Você controla o retorno do AUX ${r.aux}.`, "sucesso", 5000);
    iniciarSessao(true);
    irPara("meu_retorno");
    codigoMusico.value = "";
  } else if (r.status === "recusado") {
    erroLogin.value = "O operador recusou o pedido. Fale com ele e peça de novo.";
  } else {
    erroLogin.value = "O pedido expirou (5 minutos sem resposta) ou o código mudou. Peça de novo.";
  }
}

export function cancelarPedido(): void {
  pararEspera();
  pedidoMusico.value = null;
}
