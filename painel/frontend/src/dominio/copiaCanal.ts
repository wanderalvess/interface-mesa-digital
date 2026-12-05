// Copiar o processamento de um canal para outros (tarefa H4). Só monta a lista de escritas;
// quem escreve é a tela, pelo mesmo `definir` de todo comando. O 48 V e o corta-graves nunca entram.
import { idCanal, idEqCanal } from "./ids";
import type { PodeNoCanal } from "./mixer";

export type ParteCopia = "eq" | "gate" | "compressor" | "entrada" | "pan";

export interface InfoParte {
  id: ParteCopia;
  rotulo: string;
  dica: string;
  /** Marcada de saída? Ganho e pan mudam o som na hora, por isso começam desmarcados. */
  padrao: boolean;
  permissao: "eq" | "dinamica" | "preamp" | "ajustes";
}

export const PARTES_COPIA: ReadonlyArray<InfoParte> = [
  { id: "eq", rotulo: "EQ", dica: "As 5 bandas: frequência, ganho e largura", padrao: true, permissao: "eq" },
  { id: "gate", rotulo: "Gate", dica: "Liga/desliga e limiar", padrao: true, permissao: "dinamica" },
  { id: "compressor", rotulo: "Compressor", dica: "Liga/desliga, limiar, ratio, ataque, release e ganho", padrao: true, permissao: "dinamica" },
  { id: "entrada", rotulo: "Ganho e fase", dica: "Muda o volume de entrada. Confira antes", padrao: false, permissao: "preamp" },
  { id: "pan", rotulo: "Pan e atraso", dica: "Posição no estéreo e atraso do canal", padrao: false, permissao: "ajustes" },
];

const CAMPOS: Record<Exclude<ParteCopia, "eq">, string[]> = {
  gate: ["gate", "gate_threshold"],
  compressor: ["compressor", "comp_threshold", "comp_ratio", "comp_attack", "comp_release", "comp_ganho"],
  entrada: ["ganho", "fase"],
  pan: ["pan", "atraso"],
};

const BANDAS_EQ = [1, 2, 3, 4, 5];

/** IDs (do canal `c`) que cada parte escreve, na mesma ordem para qualquer canal. */
export function idsDaParte(parte: ParteCopia, c: number): number[] {
  if (parte === "eq") return BANDAS_EQ.flatMap((b) => [idEqCanal(c, "freq", b), idEqCanal(c, "ganho", b), idEqCanal(c, "q", b)]);
  return CAMPOS[parte].map((campo) => idCanal(c, campo));
}

export interface Escrita {
  id: number;
  valor: number;
  /** Valor de agora no canal destino, para o Desfazer. */
  anterior: number | undefined;
}

/**
 * Monta as escritas: para cada destino liberado e cada parte permitida, copia o que a mesa já informou do canal de origem.
 * Destino igual à origem é ignorado. Parte sem permissão no destino é pulada. Valor ainda não lido da origem não é copiado.
 */
export function planejarCopia(
  origem: number,
  destinos: number[],
  partes: ParteCopia[],
  ler: (id: number) => number | undefined,
  podeNoDestino: (c: number) => PodeNoCanal,
): Escrita[] {
  const escritas: Escrita[] = [];
  for (const d of destinos) {
    if (d === origem) continue;
    const pode = podeNoDestino(d);
    for (const parte of partes) {
      const info = PARTES_COPIA.find((p) => p.id === parte);
      if (!info || !pode[info.permissao]) continue;
      const deOrigem = idsDaParte(parte, origem);
      const doDestino = idsDaParte(parte, d);
      deOrigem.forEach((idO, i) => {
        const valor = ler(idO);
        if (valor !== undefined) escritas.push({ id: doDestino[i]!, valor, anterior: ler(doDestino[i]!) });
      });
    }
  }
  return escritas;
}
