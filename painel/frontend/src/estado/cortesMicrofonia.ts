// Cortes contra microfonia no GEQ da saída principal ou de um AUX: monta a prévia, aplica (só quando a pessoa confirma) e
// desfaz um nível. Vale igual com o painel do PC e no modo direto, porque tudo passa por `definir`.
import { effect, signal } from "@preact/signals";
import { sugerirCortes, type SugestaoCortes, type TomDetectado } from "../dominio/cortesMicrofonia";
import { EQ_GANHO_ZERO, GEQ_BANDAS } from "../dominio/eq";
import { IDS_GEQ_MASTER_ON, idGeqAux, idGeqAuxOn, idGeqMaster } from "../dominio/ids";
import { definir } from "./comandos";
import { conexaoAberta } from "./controlador";
import { estadoLido, ipMesa, lerValor, modoDemo, nomeDoAux, nomes, valorDe } from "./mesa";
import { demoDireto, ipDireto, modoDireto } from "./modoDireto";
import { usuario } from "./sessao";

/** Onde a microfonia acontece: a saída principal (L e R) ou um AUX de 1 a 8. */
export type DestinoCorte = "principal" | number;

export const nomeDoDestino = (d: DestinoCorte): string => (d === "principal" ? nomes.value.master || "Saída principal" : nomeDoAux(d));

interface LadoGeq {
  /** "L" e "R" na saída principal; vazio nos AUX, que têm um lado só. */
  lado: "" | "L" | "R";
  idLiga: number;
  idBanda: (b: number) => number;
}

function ladosDe(d: DestinoCorte): LadoGeq[] {
  if (d !== "principal") return [{ lado: "", idLiga: idGeqAuxOn(d), idBanda: (b) => idGeqAux(d, b) }];
  return (["l", "r"] as const).map((l, i) => ({ lado: l === "l" ? "L" : "R", idLiga: IDS_GEQ_MASTER_ON[i]!, idBanda: (b) => idGeqMaster(l, b) }));
}

export interface PlanoLado extends LadoGeq {
  ganhos: Array<number | undefined>;
  /** GEQ na mesa: 1 = ligado, 0 = desligado (PROTOCOLO.md, conferido por escrita e leitura). undefined = sem leitura. */
  ligado: boolean | undefined;
  sugestao: SugestaoCortes;
}

export interface PlanoCorte {
  destino: DestinoCorte;
  lados: PlanoLado[];
}

/** Prévia do corte, a partir do que a mesa tem agora. Assina os valores: se alguém mexer no GEQ, a tela atualiza. */
export function montarPlano(destino: DestinoCorte, tons: readonly TomDetectado[]): PlanoCorte {
  return {
    destino,
    lados: ladosDe(destino).map((l) => {
      const ganhos = Array.from({ length: GEQ_BANDAS }, (_, i) => valorDe(l.idBanda(i + 1)).value);
      const liga = valorDe(l.idLiga).value;
      return { ...l, ganhos, ligado: liga === undefined ? undefined : liga === 1, sugestao: sugerirCortes(tons, ganhos) };
    }),
  };
}

export interface ItemCorte {
  id: number;
  lado: "" | "L" | "R";
  /** Banda do GEQ, ou null quando o item é o liga/desliga do GEQ. */
  banda: number | null;
  /** Igual a `depois` quando o corte não mexeu neste item: ele só é vigiado, para o desfazer não atropelar ninguém. */
  antes: number;
  depois: number;
}

export interface CorteAplicado {
  destino: DestinoCorte;
  itens: ItemCorte[];
}

/** Último corte aplicado (um nível de desfazer). Sobrevive à troca de tela. */
export const ultimoCorte = signal<CorteAplicado | null>(null);

// O desfazer só vale na mesa em que o corte foi feito: sair, entrar na demonstração ou trocar de mesa esquece.
let mesaDoCorte = "";
effect(() => {
  const mesa = JSON.stringify([usuario.value !== null, modoDemo.value, modoDireto.value, demoDireto.value, modoDireto.value ? ipDireto.value : ipMesa.value]);
  if (mesa !== mesaDoCorte) ultimoCorte.value = null;
  mesaDoCorte = mesa;
});

export type ResultadoCorte = "ok" | "sem_conexao" | "sem_cortes" | "mudou" | "geq_desligado";

const podeEscrever = (): boolean => conexaoAberta() && estadoLido.peek();

/** Aplica exatamente o que a prévia mostrou. Se algo mudou na mesa desde então, não escreve nada. */
export function aplicarCorte(plano: PlanoCorte, ligarGeq: boolean): ResultadoCorte {
  if (!podeEscrever()) return "sem_conexao";
  const bandas: ItemCorte[] = [];
  const ligas: ItemCorte[] = [];
  const vigiados: ItemCorte[] = [];
  for (const l of plano.lados) {
    if (l.sugestao.cortes.length === 0) continue;
    const agora = lerValor(l.idLiga);
    // Confere as 15 bandas, e não só as cortadas: a curva que a pessoa viu é a do GEQ inteiro.
    const mudou = l.ganhos.some((v, i) => lerValor(l.idBanda(i + 1)) !== v);
    if (mudou || agora === undefined || (agora === 1) !== l.ligado) return "mudou";
    if (!l.ligado) {
      if (!ligarGeq) return "geq_desligado";
      ligas.push({ id: l.idLiga, lado: l.lado, banda: null, antes: agora, depois: 1 });
      // Desfazer vai desligar o GEQ de novo: se até lá alguém ajustar qualquer outra banda, é preciso avisar.
      l.ganhos.forEach((v, i) => {
        if (v !== undefined && !l.sugestao.cortes.some((c) => c.banda === i + 1)) vigiados.push({ id: l.idBanda(i + 1), lado: l.lado, banda: i + 1, antes: v, depois: v });
      });
    }
    for (const c of l.sugestao.cortes) bandas.push({ id: l.idBanda(c.banda), lado: l.lado, banda: c.banda, antes: c.de, depois: c.para });
  }
  if (bandas.length === 0) return "sem_cortes";
  // Primeiro os cortes e só depois o liga: o GEQ nunca entra no som sem eles.
  const itens = [...bandas, ...ligas];
  for (const i of itens) definir(i.id, i.depois);
  ultimoCorte.value = { destino: plano.destino, itens: [...vigiados, ...itens] };
  return "ok";
}

/** Itens que outra pessoa (ou outra tela) mudou depois do corte: desfazer passaria por cima deles. Assina os valores. */
export const mudadosDepois = (c: CorteAplicado): ItemCorte[] => c.itens.filter((i) => valorDe(i.id).value !== i.depois);

/**
 * Devolve os valores exatos de antes do corte. Se algo mudou depois, não escreve nada e devolve "mudou", a menos que a
 * pessoa já tenha escolhido: "resto" devolve só o que ninguém mexeu (e deixa ligado o GEQ que outra pessoa ajustou);
 * "tudo" passa por cima.
 */
export function desfazerCorte(modo: "seguro" | "resto" | "tudo" = "seguro"): "ok" | "sem_conexao" | "mudou" | "nada" {
  const c = ultimoCorte.peek();
  if (!c) return "nada";
  if (!podeEscrever()) return "sem_conexao";
  const mudados = c.itens.filter((i) => lerValor(i.id) !== i.depois);
  if (mudados.length > 0 && modo === "seguro") return "mudou";
  const fica = (i: ItemCorte): boolean => mudados.includes(i) || (i.banda === null && mudados.some((m) => m.lado === i.lado));
  const voltar = c.itens.filter((i) => i.antes !== i.depois && (modo === "tudo" || !fica(i)));
  // Ordem inversa: se o corte ligou o GEQ, ele desliga antes de as bandas voltarem.
  for (const i of [...voltar].reverse()) definir(i.id, i.antes);
  ultimoCorte.value = null;
  return "ok";
}

export function esquecerCorte(): void {
  ultimoCorte.value = null;
}

/** Quanto a banda do AUX muda no som agora, em dB (0 com o GEQ desligado). Usado pela microfonia simulada da demonstração. */
export function efeitoDaBandaDoAux(k: number, banda: number): number {
  if (lerValor(idGeqAuxOn(k)) !== 1) return 0;
  return ((lerValor(idGeqAux(k, banda)) ?? EQ_GANHO_ZERO) - EQ_GANHO_ZERO) / 10;
}
