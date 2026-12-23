import { effect, signal } from "@preact/signals";
import { modoDoValor, valorDoModo, type ModoSolo } from "../dominio/fone";
import { canaisDoGrupo } from "../dominio/grupos";
import { ID_MODO_SOLO, idCanal, idDca } from "../dominio/ids";
import { soloLigado, valorDoSolo } from "../dominio/mixer";
import { podeNoCanal } from "../dominio/permissoes";
import { definir } from "./comandos";
import { valorDe } from "./mesa";
import { admin, permissoes } from "./sessao";

// A mesa não tem solo de DCA: aqui o botão liga o solo dos canais do grupo, um a um, e guarda quais ele ligou para
// desligar só esses. A lista vive neste aparelho e enquanto o painel está aberto; o solo em si é da mesa.

/** DCA -> canais que o solo dele está segurando. */
const segurados = signal<ReadonlyMap<number, readonly number[]>>(new Map());

/** Este aparelho trocou a mesa de "um por vez" para "vários juntos"? Serve para oferecer a volta ao desligar. */
let trocouModo = false;

const emSolo = (c: number): boolean => soloLigado(valorDe(idCanal(c, "solo")).value);

// Solo desligado por outro caminho (botão S, Limpar solo, outro aparelho, a própria mesa): deixa de ser do DCA.
// Sem isso, um solo ligado à mão depois seria desligado junto com o do DCA.
effect(() => {
  const antes = segurados.value;
  const depois = new Map<number, readonly number[]>();
  let mudou = false;
  for (const [k, canais] of antes) {
    const ficam = canais.filter(emSolo);
    if (ficam.length !== canais.length) mudou = true;
    if (ficam.length > 0) depois.set(k, ficam);
  }
  if (mudou) segurados.value = depois;
});

// Voltou a "um por vez" por outro caminho (tela Fone e solo, outro aparelho, a mesa): não há mais o que oferecer.
effect(() => {
  if (valorDe(ID_MODO_SOLO).value === valorDoModo("um")) trocouModo = false;
});

/** Canais do DCA que este perfil pode mexer e que a mesa já informou. */
export function canaisSoloDca(k: number): number[] {
  return canaisDoGrupo(valorDe(idDca(k, "mask_baixa")).value, valorDe(idDca(k, "mask_alta")).value).filter(
    (c) => (admin.value || podeNoCanal(permissoes.value, c)) && valorDe(idCanal(c, "solo")).value !== undefined,
  );
}

export const soloDcaLigado = (k: number): boolean => segurados.value.has(k);

export const modoSoloDaMesa = (): ModoSolo | undefined => modoDoValor(valorDe(ID_MODO_SOLO).value);

/** Troca o modo de solo da mesa inteira. Só depois de a pessoa confirmar. */
export function trocarModoSolo(modo: ModoSolo): void {
  definir(ID_MODO_SOLO, valorDoModo(modo));
  trocouModo = modo === "varios";
}

// Só os bits 0..14: o bit 15 (o que o fone escuta, PRE ou POST) fica como está.
function definirSoloCanal(c: number, ligar: boolean): void {
  const id = idCanal(c, "solo");
  definir(id, valorDoSolo(valorDe(id).peek(), ligar));
}

/** Liga o solo dos canais do DCA. Devolve false se não havia o que ligar (já estavam todos em solo). */
export function ligarSoloDca(k: number): boolean {
  const deOutroDca = new Set([...segurados.peek().values()].flat());
  const meus: number[] = [];
  for (const c of canaisSoloDca(k)) {
    // ligado à mão antes: não é deste botão, então ele também não desliga
    if (emSolo(c) && !deOutroDca.has(c)) continue;
    if (!emSolo(c)) definirSoloCanal(c, true);
    if (emSolo(c)) meus.push(c);
  }
  if (meus.length === 0) return false;
  segurados.value = new Map(segurados.peek()).set(k, meus);
  return true;
}

/** Desliga só o que este DCA ligou; canal que outro DCA também segura continua em solo. */
export function desligarSoloDca(k: number): void {
  const meus = segurados.peek().get(k) ?? [];
  const resto = new Map(segurados.peek());
  resto.delete(k);
  segurados.value = resto;
  const deOutroDca = new Set([...resto.values()].flat());
  for (const c of meus) if (!deOutroDca.has(c)) definirSoloCanal(c, false);
}

/** Dá para oferecer a volta ao "um por vez"? Só se foi este aparelho que trocou e nenhum canal continua em solo. */
export function podeVoltarModoSolo(): boolean {
  return trocouModo && segurados.peek().size === 0 && modoSoloDaMesa() === "varios" && !Array.from({ length: 24 }, (_, i) => i + 1).some(emSolo);
}

/** A pessoa preferiu ficar em "vários juntos": não pergunta de novo. */
export function manterModoSolo(): void {
  trocouModo = false;
}

/** Só para os testes. */
export function reiniciarSoloDca(): void {
  segurados.value = new Map();
  trocouModo = false;
}
