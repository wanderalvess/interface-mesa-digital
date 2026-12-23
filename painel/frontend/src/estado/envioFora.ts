import { computed, effect, signal } from "@preact/signals";
import { conexaoAberta, AVISO_SEM_CONEXAO } from "./controlador";
import { mostrarAviso } from "./avisos";
import { definirNivelEnvio } from "./comandos";
import { estadoLido, ipMesa, modoDemo, valorDe } from "./mesa";
import { modoDireto } from "./modoDireto";

// Tirar um canal de um retorno sem mexer no resto da mistura, e repor depois no mesmo nível.
// A mesa não tem um mute de envio mapeado: o app guarda o nível, grava o envio no mínimo e, ao repor, grava o nível guardado.
//
// O nível fica guardado NESTE aparelho (o app do Android não tem servidor, e assim vale igual nos dois modos). Os outros
// aparelhos só veem o envio no mínimo. O nível guardado só vale enquanto o envio continua no mínimo: se subir por qualquer
// outro caminho (fader, outro aparelho, cena, macro, a própria mesa), ele é descartado.

const CHAVE = "retornos_envios_fora";
/** Depois de tirar, ecos atrasados do valor antigo ainda podem chegar: só depois deste tempo um envio alto quer dizer "alguém subiu". */
export const ESPERA_ECO_MS = 1000;

/** O que foi tirado num toque: ID do envio -> nível de antes. Nível 0 = aquele lado do par já estava no mínimo. */
type Tirado = Record<string, number>;
type Guardados = Record<string, Tirado[]>;

const DEMO_DO_APP = "demo-app";
const DEMO_DO_PAINEL = "demo-painel";
/** De qual mesa são os níveis: cada endereço tem os seus, e a demonstração nunca se mistura com a mesa. */
const contexto = computed(() => (modoDemo.value ? (modoDireto.value ? DEMO_DO_APP : DEMO_DO_PAINEL) : `mesa:${ipMesa.value}`));

/** Só o nível (bits 0..14); o bit 15 do envio é o PRE/POST. */
const nivelDe = (bruto: number | undefined): number | undefined => (bruto === undefined ? undefined : bruto & 0x7fff);

function limpar(x: unknown): Tirado[] {
  if (!Array.isArray(x)) return [];
  return x.filter((t): t is Tirado => {
    if (!t || typeof t !== "object" || Array.isArray(t)) return false;
    const pares = Object.entries(t as object);
    return pares.some(([, n]) => n > 0) && pares.every(([id, n]) => /^\d+$/.test(id) && Number.isInteger(n) && n >= 0 && n <= 1200);
  });
}

function lerTudo(): Guardados {
  try {
    const x = JSON.parse(localStorage.getItem(CHAVE) ?? "{}") as unknown;
    if (!x || typeof x !== "object" || Array.isArray(x)) return {};
    return Object.fromEntries(Object.entries(x).map(([mesa, lista]) => [mesa, limpar(lista)]));
  } catch {
    return {};
  }
}

const tirados = signal<Tirado[]>([]);

function gravar(mesa: string, lista: Tirado[]): void {
  if (mesa === DEMO_DO_APP) return; // a mesa simulada do app recomeça do zero a cada vez: não há o que lembrar
  try {
    const tudo = lerTudo();
    if (lista.length) tudo[mesa] = lista;
    else delete tudo[mesa];
    localStorage.setItem(CHAVE, JSON.stringify(tudo));
  } catch {
    /* sem armazenamento: vale até fechar a página */
  }
}

function trocar(lista: Tirado[]): void {
  tirados.value = lista;
  gravar(contexto.peek(), lista);
}

const esperandoEco = new Map<Tirado, ReturnType<typeof setTimeout>>();
const rever = signal(0);

// Mesa trocada, ou entrou/saiu da demonstração: passa a valer a lista daquela mesa.
let anterior: string | null = null;
effect(() => {
  const atual = contexto.value;
  if (anterior === DEMO_DO_PAINEL) gravar(anterior, []); // a demonstração acabou: os níveis dela não valem mais
  anterior = atual;
  tirados.value = atual === DEMO_DO_APP ? [] : (lerTudo()[atual] ?? []);
});

// Vale em qualquer tela: subiu por outro caminho, o nível guardado é descartado.
effect(() => {
  void rever.value;
  const lista = tirados.value;
  if (!estadoLido.value) return; // o que está nos sinais pode ser de antes de reconectar
  const ficam = lista.filter((t) => {
    const subiu = Object.keys(t).some((id) => (nivelDe(valorDe(Number(id)).value) ?? 0) > 0);
    return !subiu || esperandoEco.has(t);
  });
  if (ficam.length !== lista.length) trocar(ficam);
});

export interface SituacaoEnvio {
  /** "aberto": dá para tirar. "fora": tirado por este aparelho, dá para repor. "minimo": já está no mínimo, sem nível guardado. */
  estado: "aberto" | "fora" | "minimo" | "sem_leitura";
  /** Nível que volta ao repor (o do primeiro lado que tinha som). */
  nivel?: number;
}

/** Situação do envio de uma fonte para o retorno. `ids`: todos os lados (par de AUX linkado, L e R do DIGI). Assina as mudanças. */
export function situacaoDoEnvio(ids: number[]): SituacaoEnvio {
  const niveis = ids.map((id) => nivelDe(valorDe(id).value));
  const guardados = ids.map((id) => tirados.value.find((t) => id in t)?.[id] ?? 0);
  if (niveis.some((n) => n === undefined)) return { estado: "sem_leitura" };
  if (niveis.some((n) => n! > 0)) return { estado: "aberto" };
  const nivel = guardados.find((n) => n > 0);
  return nivel === undefined ? { estado: "minimo" } : { estado: "fora", nivel };
}

function podeMexer(): boolean {
  if (conexaoAberta()) return true;
  mostrarAviso(AVISO_SEM_CONEXAO, "erro", 4000);
  return false;
}

/** Tira a fonte do retorno: guarda o nível de cada lado e grava todos no mínimo. Devolve false se não havia o que tirar. */
export function tirarEnvio(ids: number[]): boolean {
  if (situacaoDoEnvio(ids).estado !== "aberto" || !podeMexer()) return false;
  const lista = tirados.peek();
  const novo: Tirado = {};
  for (const id of ids) {
    // Um lado que já tinha sido tirado antes (ex.: o par foi linkado depois) mantém o nível que estava guardado.
    novo[id] = nivelDe(valorDe(id).peek()) || (lista.find((t) => id in t)?.[id] ?? 0);
  }
  esperandoEco.set(
    novo,
    setTimeout(() => {
      esperandoEco.delete(novo);
      rever.value += 1;
    }, ESPERA_ECO_MS),
  );
  trocar([...lista.filter((t) => !ids.some((id) => id in t)), novo]);
  for (const id of ids) definirNivelEnvio(id, 0);
  return true;
}

/** Repõe a fonte no nível de antes, só se ela continua no mínimo em todos os lados. Devolve false se não havia o que repor. */
export function reporEnvio(ids: number[]): boolean {
  if (situacaoDoEnvio(ids).estado !== "fora" || !podeMexer()) return false;
  const lista = tirados.peek();
  const niveis = ids.map((id) => lista.find((t) => id in t)?.[id] ?? 0);
  // Se o par foi separado depois de tirar, o outro lado continua guardado: ele tem o próprio botão.
  const resto = lista
    .map((t) => (ids.some((id) => id in t) ? Object.fromEntries(Object.entries(t).filter(([id]) => !ids.includes(Number(id)))) : t))
    .filter((t) => Object.values(t).some((n) => n > 0));
  trocar(resto);
  ids.forEach((id, i) => niveis[i]! > 0 && definirNivelEnvio(id, niveis[i]!));
  return true;
}

/** Só para os testes: esquece o que está na memória e lê de novo o que está guardado (como ao recarregar a página). */
export function recarregarEnviosFora(): void {
  for (const t of esperandoEco.values()) clearTimeout(t);
  esperandoEco.clear();
  tirados.value = contexto.peek() === DEMO_DO_APP ? [] : (lerTudo()[contexto.peek()] ?? []);
}
