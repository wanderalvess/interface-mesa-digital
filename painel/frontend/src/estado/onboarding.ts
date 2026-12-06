import { signal } from "@preact/signals";
import { ErroApi, api } from "../api/rest";
import { iniciarSessao } from "./controlador";
import { entrarComResposta } from "./sessao";

// Primeiro acesso: o servidor nasce com um administrador provisório e a pessoa só escolhe o PIN.
// Depois do PIN vem o passo a passo opcional (achar a mesa e ver como conectar outros aparelhos).

export type EstadoSetup = "carregando" | "pendente" | "ok";
export const setup = signal<{ estado: EstadoSetup; local: boolean; semPin: boolean }>({ estado: "carregando", local: true, semPin: false });

const CHAVE_PENDENTE = "mesa.onboarding.pendente";
function lerPendente(): boolean {
  try {
    return localStorage.getItem(CHAVE_PENDENTE) === "1";
  } catch {
    return false;
  }
}
/** O passo a passo ainda não foi concluído nem pulado neste aparelho. */
export const onboardingPendente = signal(lerPendente());

export function abrirOnboarding(): void {
  try {
    localStorage.setItem(CHAVE_PENDENTE, "1");
  } catch {
    /* sem armazenamento: vale só nesta aba */
  }
  onboardingPendente.value = true;
}
export function fecharOnboarding(): void {
  try {
    localStorage.removeItem(CHAVE_PENDENTE);
  } catch {
    /* idem */
  }
  onboardingPendente.value = false;
}

export async function consultarSetup(): Promise<void> {
  try {
    const r = await api.statusSetup();
    setup.value = { estado: r.configurado ? "ok" : "pendente", local: r.local, semPin: r.sem_pin === true };
  } catch {
    // servidor antigo (sem a rota) ou fora do ar: segue para a tela de entrada normal
    setup.value = { estado: "ok", local: true, semPin: false };
  }
}

/** Mensagem do que está errado no PIN, ou "" se pode seguir. */
export function erroDoPin(pin: string, confirma: string): string {
  if (!/^\d{6}$/.test(pin)) return "O PIN precisa ter 6 números.";
  if (/^(\d)\1{5}$/.test(pin) || pin === "123456" || pin === "654321") return "PIN fácil demais. Escolha outro.";
  if (pin !== confirma) return "Os dois PINs não são iguais.";
  return "";
}

export const pinNovo = signal("");
export const pinConfirma = signal("");
export const erroSetup = signal("");
export const salvandoPin = signal(false);

export async function definirPinInicial(): Promise<boolean> {
  const erro = erroDoPin(pinNovo.value, pinConfirma.value);
  if (erro) {
    erroSetup.value = erro;
    return false;
  }
  salvandoPin.value = true;
  erroSetup.value = "";
  try {
    const r = await api.configurarPin(pinNovo.value);
    entrarComResposta(r);
    setup.value = { estado: "ok", local: true, semPin: false };
    abrirOnboarding();
    iniciarSessao(true);
    pinNovo.value = "";
    pinConfirma.value = "";
    return true;
  } catch (e) {
    erroSetup.value = e instanceof ErroApi ? e.message : "Não foi possível salvar o PIN. Tente de novo.";
    return false;
  } finally {
    salvandoPin.value = false;
  }
}
