import { signal } from "@preact/signals";
import { ErroApi } from "../api/rest";
import type { CredenciaisLogin } from "../api/tipos";
import { acrescentarDigito, apagarUltimo, pinCompleto, somenteDigitos } from "../dominio/pin";
import { mostrarAviso } from "./avisos";
import { iniciarSessao } from "./controlador";
import { entrar } from "./sessao";

// Estado da tela de entrada. Os campos ficam aqui (e não no componente) para sobreviverem
// à troca entre "usuário e senha" e "PIN" e para dar para testar sem desenhar nada.

export type ModoLogin = "senha" | "pin";

export const modoLogin = signal<ModoLogin>("senha");
export const usuarioDigitado = signal("");
export const senhaDigitada = signal("");
export const pinDigitado = signal("");
/** "Manter conectado neste aparelho (30 dias)". Começa marcado. */
export const manterConectado = signal(true);
export const erroLogin = signal("");
export const entrando = signal(false);
export const ajudaSenhaAberta = signal(false);

export function reiniciarLogin(): void {
  modoLogin.value = "senha";
  usuarioDigitado.value = "";
  senhaDigitada.value = "";
  pinDigitado.value = "";
  manterConectado.value = true;
  erroLogin.value = "";
  entrando.value = false;
  ajudaSenhaAberta.value = false;
}

export function trocarModo(modo: ModoLogin): void {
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
