import { escritasNeutras, type Escrita, type ParteDinamica } from "../dominio/ajustesCanal";
import { mostrarAviso } from "./avisos";
import { neutrosParaDesfazer } from "./canal";
import { definir } from "./comandos";
import { AVISO_SEM_CONEXAO, conexaoAberta } from "./controlador";
import { lerValor, valorDe } from "./mesa";

const chave = (c: number, parte: ParteDinamica): string => `${parte}-${c}`;
export const podeDesfazerNeutro = (c: number, parte: ParteDinamica): boolean => chave(c, parte) in neutrosParaDesfazer.value;

/** "sem-leitura": falta algum valor (não daria para desfazer); "neutro": já está; "ajustado": dá para voltar. */
export function situacaoDoNeutro(c: number, parte: ParteDinamica): "sem-leitura" | "neutro" | "ajustado" {
  const lista = escritasNeutras(c, parte).map((e) => ({ alvo: e.valor, atual: valorDe(e.id).value }));
  if (lista.some((x) => x.atual === undefined)) return "sem-leitura";
  return lista.every((x) => x.atual === x.alvo) ? "neutro" : "ajustado";
}

const guardar = (c: number, parte: ParteDinamica, antes: Escrita[] | null): void => {
  const resto = { ...neutrosParaDesfazer.value };
  delete resto[chave(c, parte)];
  neutrosParaDesfazer.value = antes ? { ...resto, [chave(c, parte)]: antes } : resto;
};

/** Desliga primeiro e só depois troca os valores: com o compressor ainda ligado, mudar um de cada vez daria um salto no volume. */
export function voltarAoNeutro(c: number, parte: ParteDinamica): void {
  if (!conexaoAberta()) return void mostrarAviso(AVISO_SEM_CONEXAO, "erro", 4000);
  if (situacaoDoNeutro(c, parte) !== "ajustado") return;
  const novas = escritasNeutras(c, parte);
  guardar(c, parte, novas.map((e) => ({ id: e.id, valor: lerValor(e.id)! })));
  for (const e of novas) definir(e.id, e.valor);
}

/** Repõe os valores de antes; o liga/desliga volta por último. */
export function desfazerNeutro(c: number, parte: ParteDinamica): void {
  const antes = neutrosParaDesfazer.value[chave(c, parte)];
  if (!antes) return;
  if (!conexaoAberta()) return void mostrarAviso(AVISO_SEM_CONEXAO, "erro", 4000);
  for (const e of [...antes.slice(1), antes[0]!]) definir(e.id, e.valor);
  guardar(c, parte, null);
}
