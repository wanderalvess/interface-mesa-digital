import { signal } from "@preact/signals";
import { api, type InfoAtualizacaoApi } from "../api/rest";
import { mensagemDe } from "../componentes/useCarga";
import { mostrarAviso } from "./avisos";

export type InfoAtualizacao = InfoAtualizacaoApi;

export const atualizacao = signal<InfoAtualizacao | null>(null);
/** "ocioso" → "instalando" (baixando e trocando o programa) → recarrega a página quando a versão nova responder. */
export const faseAtualizacao = signal<"ocioso" | "instalando">("ocioso");

const CHAVE_DISPENSADA = "atualizacao_dispensada";

export function versaoDispensada(): string | null {
  try {
    return localStorage.getItem(CHAVE_DISPENSADA);
  } catch {
    return null;
  }
}

/** "Depois": some o aviso desta versão neste aparelho (uma versão ainda mais nova avisa de novo). */
export function dispensarAtualizacao(versao: string): void {
  try {
    localStorage.setItem(CHAVE_DISPENSADA, versao);
  } catch {
    /* sem armazenamento */
  }
  atualizacao.value = atualizacao.value ? { ...atualizacao.value } : null; // redesenha
}

export async function conferirAtualizacao(forcar = false): Promise<InfoAtualizacao | null> {
  try {
    const info = await api.atualizacao(forcar);
    atualizacao.value = info;
    return info;
  } catch {
    return atualizacao.value; // sem resposta: mantém o que já sabia
  }
}

/** O aviso aparece para o administrador quando há versão nova que ele ainda não dispensou. */
export function deveAvisar(info: InfoAtualizacao | null, dispensada: string | null): boolean {
  return Boolean(info && info.nova && info.ultima !== dispensada);
}

const INTERVALO_MS = 2000;
const LIMITE_MS = 4 * 60 * 1000;

/** Pede a instalação e espera o painel voltar já na versão nova; então recarrega a página. */
export async function instalarAtualizacao(): Promise<void> {
  const alvo = atualizacao.value?.ultima;
  if (!alvo) return;
  faseAtualizacao.value = "instalando";
  try {
    await api.instalarAtualizacao();
  } catch (e) {
    faseAtualizacao.value = "ocioso";
    mostrarAviso(mensagemDe(e, "Não foi possível atualizar agora."), "erro", 8000);
    return;
  }
  const inicio = Date.now();
  const espera = () =>
    new Promise<void>((ok) => {
      setTimeout(ok, INTERVALO_MS);
    });
  // enquanto o programa fecha e reabre, as respostas falham; quando voltar, a versão já é a nova
  while (Date.now() - inicio < LIMITE_MS) {
    await espera();
    try {
      const info = await api.info();
      if (String(info["versao_painel"]) === alvo) {
        location.reload();
        return;
      }
    } catch {
      /* painel fora do ar durante a troca: continua esperando */
    }
  }
  faseAtualizacao.value = "ocioso";
  mostrarAviso("A atualização está demorando. Recarregue a página em um minuto; se o painel não abrir, abra o MesaDigital.exe de novo.", "aviso", 12000);
}
