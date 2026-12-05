import { signal } from "@preact/signals";
import { api } from "../api/rest";
import { comVisual, type VisualDoCanal, type VisualDosCanais } from "../dominio/visualCanal";

/** Cor e ícone de cada canal (vem do servidor, vale para todos os aparelhos). */
export const visualCanais = signal<VisualDosCanais>({});

export async function carregarVisualCanais(): Promise<void> {
  try {
    const r = await api.visualCanais();
    visualCanais.value = (r.visual ?? {}) as VisualDosCanais;
  } catch {
    /* sem servidor (modo direto) ou sem acesso: os canais ficam sem cor nem ícone */
  }
}

/** Só o administrador pode; o servidor confere de novo. Lança o erro da API se não der. */
export async function salvarVisualDoCanal(canal: number, novo: VisualDoCanal): Promise<void> {
  const mapa = comVisual(visualCanais.value, canal, novo);
  const r = await api.salvarVisualCanais(mapa);
  visualCanais.value = (r.visual ?? mapa) as VisualDosCanais;
}
