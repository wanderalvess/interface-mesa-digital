import { computed, signal } from "@preact/signals";
import { api } from "../api/rest";
import type { CredenciaisLogin, Usuario } from "../api/tipos";
import { apagarToken, guardarToken } from "../api/token";
import { ehAdmin, perfilSomenteLeitura } from "../dominio/permissoes";
import { seguindo } from "./espelho";
import { motivoSoLeitura } from "./modoSeguro";

// Quem está logado e o que pode fazer. O servidor valida tudo de novo; aqui só decidimos o que mostrar.

export const usuario = signal<Usuario | null>(null);
/** true depois da primeira checagem de sessão (evita piscar a tela de login ao abrir). */
export const sessaoVerificada = signal(false);

export const permissoes = computed(() => usuario.value?.permissoes ?? {});
export const admin = computed(() => (usuario.value ? ehAdmin(usuario.value.papel, permissoes.value) : false));
/** Perfil que só olha, aparelho que está seguindo outro, ou mesa de outro modelo (o painel só olha). */
export const somenteLeitura = computed(() => (usuario.value ? seguindo.value !== null || motivoSoLeitura.value !== null || perfilSomenteLeitura(permissoes.value, admin.value) : false));

/** Enquanto o administrador "vê como" outro perfil, guarda aqui o usuário verdadeiro. */
export const usuarioOriginal = signal<Usuario | null>(null);
export const nomeDaPrevia = signal("");

export function aplicarUsuario(u: Usuario): void {
  // Na prévia só o usuário verdadeiro é atualizado (o servidor continua tratando como administrador).
  if (usuarioOriginal.value) usuarioOriginal.value = u;
  else usuario.value = u;
}

/** Mostra a tela como o perfil `papel` a veria. Só muda a tela; os comandos seguem como administrador. */
export function verComoPerfil(papel: string, nome: string, permissoes: Usuario["permissoes"]): void {
  if (!usuarioOriginal.value) usuarioOriginal.value = usuario.value;
  nomeDaPrevia.value = nome;
  usuario.value = { id: "previa", nome: `Prévia: ${nome}`, papel, permissoes: JSON.parse(JSON.stringify(permissoes)) as Usuario["permissoes"] };
}

export function sairDaPrevia(): void {
  if (usuarioOriginal.value) usuario.value = usuarioOriginal.value;
  usuarioOriginal.value = null;
  nomeDaPrevia.value = "";
}

/** Entra com usuário e senha, ou só com o PIN. Lança ErroApi se o servidor recusar. */
export async function entrar(credenciais: CredenciaisLogin): Promise<Usuario> {
  const r = await api.login(credenciais);
  guardarToken(r.token, Boolean(credenciais.lembrar));
  usuario.value = r.usuario;
  sessaoVerificada.value = true;
  return r.usuario;
}

/** Primeiro acesso: o servidor já devolve a sessão do administrador recém-configurado. */
export function entrarComResposta(r: { token: string; usuario: Usuario }): void {
  guardarToken(r.token, true);
  usuario.value = r.usuario;
  sessaoVerificada.value = true;
}

/** Músico do monitor pessoal: o operador aprovou e o servidor entregou o acesso de convidado. */
export function entrarComoConvidado(token: string, u: Usuario): void {
  guardarToken(token, true); // sobrevive a recarregar a página durante o culto
  usuario.value = u;
  sessaoVerificada.value = true;
}

/** Ao abrir o painel: já existe sessão (token salvo ou cookie)? */
export async function restaurarSessao(): Promise<Usuario | null> {
  try {
    const s = await api.statusAuth(); // responde 200 mesmo sem sessão (o /me daria 401 no console)
    usuario.value = s.autenticado && s.usuario ? s.usuario : null;
  } catch {
    usuario.value = null;
  } finally {
    sessaoVerificada.value = true;
  }
  return usuario.value;
}

/** Só limpa o estado local da sessão (o logout completo está em controlador.ts). */
export function limparSessao(): void {
  apagarToken();
  usuarioOriginal.value = null;
  nomeDaPrevia.value = "";
  usuario.value = null;
}
