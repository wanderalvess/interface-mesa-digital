/** Liga ou desliga o cadeado de um canal, mantendo a lista ordenada e sem repetição. */
export function alternarProtegido(lista: number[], canal: number): number[] {
  return lista.includes(canal) ? lista.filter((c) => c !== canal) : [...lista, canal].sort((a, b) => a - b);
}
