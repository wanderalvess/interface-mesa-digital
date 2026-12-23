import { signal } from "@preact/signals";
import { normalizarDensidade, normalizarModo, type Densidade, type ModoConsole } from "../dominio/interface";

const CHAVE_DENSIDADE = "interface_densidade";
const CHAVE_MODO = "interface_modo";
const CHAVE_TRAVA = "interface_travar_mutado";

function ler(chave: string): string | null {
  try {
    return localStorage.getItem(chave);
  } catch {
    return null;
  }
}

function guardar(chave: string, valor: string): void {
  try {
    localStorage.setItem(chave, valor);
  } catch {
    /* sem armazenamento: vale só nesta visita */
  }
}

export const densidade = signal<Densidade>(normalizarDensidade(ler(CHAVE_DENSIDADE)));
export const modoConsole = signal<ModoConsole>(normalizarModo(ler(CHAVE_MODO)));
/** Com o canal mutado, o volume dele não mexe neste aparelho. Desligado de fábrica. É só da tela: nada vai para a mesa. */
export const travarMutado = signal<boolean>(ler(CHAVE_TRAVA) === "1");

function pintar(): void {
  const raiz = document.documentElement;
  raiz.setAttribute("data-densidade", densidade.value);
  raiz.setAttribute("data-modo", modoConsole.value);
}

export function escolherDensidade(d: Densidade): void {
  densidade.value = d;
  guardar(CHAVE_DENSIDADE, d);
  pintar();
}

export function escolherModo(m: ModoConsole): void {
  modoConsole.value = m;
  guardar(CHAVE_MODO, m);
  pintar();
}

export function escolherTravarMutado(ligado: boolean): void {
  travarMutado.value = ligado;
  guardar(CHAVE_TRAVA, ligado ? "1" : "0");
}

/** Chamar uma vez ao iniciar, para pintar a página com o que está salvo. */
export function iniciarInterface(): void {
  pintar();
}
