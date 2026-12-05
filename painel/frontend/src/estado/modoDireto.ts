import { signal } from "@preact/signals";

// Modo direto: o app fala com a mesa sem o PC do painel. Só para o operador (sem login, perfis nem PIN).

const CHAVE_MODO = "modo_direto";
const CHAVE_IP = "ip_mesa_direta";
export const IP_PADRAO_MESA = "172.14.45.1";

/** Build do aplicativo (APK): não existe servidor, então é sempre direto. */
export const SO_DIRETO = import.meta.env.VITE_MODO_DIRETO === "1";

function ler(chave: string): string | null {
  try {
    return localStorage.getItem(chave);
  } catch {
    return null;
  }
}
function gravar(chave: string, valor: string | null): void {
  try {
    if (valor === null) localStorage.removeItem(chave);
    else localStorage.setItem(chave, valor);
  } catch {
    /* sem armazenamento: vale só nesta sessão */
  }
}

export const modoDireto = signal<boolean>(SO_DIRETO || ler(CHAVE_MODO) === "1");
export const ipDireto = signal<string>(ler(CHAVE_IP) ?? IP_PADRAO_MESA);

/** Endereço IPv4 simples (4 números de 0 a 255). */
export function ipValido(ip: string): boolean {
  const p = ip.trim().split(".");
  return p.length === 4 && p.every((n) => /^\d{1,3}$/.test(n) && Number(n) <= 255);
}

export function ativarModoDireto(ip: string): void {
  ipDireto.value = ip.trim();
  gravar(CHAVE_IP, ipDireto.value);
  gravar(CHAVE_MODO, "1");
  modoDireto.value = true;
}

/** Volta ao painel do PC (não vale no aplicativo, que só tem o modo direto). */
export function desativarModoDireto(): void {
  if (SO_DIRETO) return;
  gravar(CHAVE_MODO, null);
  modoDireto.value = false;
}

/** Demonstração: o app usa uma mesa simulada dentro dele (não grava nada e não vale depois de fechar). */
export const demoDireto = signal(false);
