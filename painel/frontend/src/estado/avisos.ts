import { signal } from "@preact/signals";

export type TipoAviso = "info" | "sucesso" | "aviso" | "erro";

export interface Aviso {
  id: number;
  texto: string;
  tipo: TipoAviso;
}

export const avisos = signal<Aviso[]>([]);
let proximoId = 1;

export function fecharAviso(id: number): void {
  avisos.value = avisos.value.filter((a) => a.id !== id);
}

/** Mostra uma mensagem rápida no canto da tela e some sozinha. */
export function mostrarAviso(texto: string, tipo: TipoAviso = "info", duracaoMs = 3000): number {
  const id = proximoId++;
  // Mesma mensagem repetida não empilha: troca a antiga pela nova.
  avisos.value = [...avisos.value.filter((a) => !(a.texto === texto && a.tipo === tipo)), { id, texto, tipo }].slice(-4);
  if (duracaoMs > 0) setTimeout(() => fecharAviso(id), duracaoMs);
  return id;
}
