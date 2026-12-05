import { signal } from "@preact/signals";
import { api } from "../api/rest";
import { comVisual, type VisualDoCanal, type VisualDosCanais } from "../dominio/visualCanal";
import { modoDireto } from "./modoDireto";

/** Cor e ícone de cada canal. No painel do PC vem do servidor (vale para todos os aparelhos); no app direto fica neste aparelho. */
const CHAVE_LOCAL = "visual_canais_app_direto";

function lerLocal(): VisualDosCanais {
  try {
    const x = JSON.parse(localStorage.getItem(CHAVE_LOCAL) ?? "{}") as unknown;
    return x && typeof x === "object" && !Array.isArray(x) ? (x as VisualDosCanais) : {};
  } catch {
    return {};
  }
}

function gravarLocal(mapa: VisualDosCanais): void {
  try {
    localStorage.setItem(CHAVE_LOCAL, JSON.stringify(mapa));
  } catch {
    /* sem armazenamento: vale até fechar o app */
  }
}

export const visualCanais = signal<VisualDosCanais>({});

export async function carregarVisualCanais(): Promise<void> {
  if (modoDireto.peek()) {
    visualCanais.value = lerLocal();
    return;
  }
  try {
    const r = await api.visualCanais();
    visualCanais.value = (r.visual ?? {}) as VisualDosCanais;
  } catch {
    /* sem acesso: os canais ficam sem cor nem ícone */
  }
}

/** Só o administrador pode; o servidor confere de novo. Lança o erro da API se não der. */
export async function salvarVisualDoCanal(canal: number, novo: VisualDoCanal): Promise<void> {
  const mapa = comVisual(visualCanais.value, canal, novo);
  if (modoDireto.peek()) {
    visualCanais.value = mapa;
    gravarLocal(mapa);
    return;
  }
  const r = await api.salvarVisualCanais(mapa);
  visualCanais.value = (r.visual ?? mapa) as VisualDosCanais;
}
