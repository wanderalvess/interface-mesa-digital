// Ligar e desligar um grupo de mute, do mesmo jeito na tela Grupos e no Mixer.
import { canaisDoGrupo, itensDoGrupo, textoAtivarMuteGroup } from "../dominio/grupos";
import { idMuteGroup } from "../dominio/ids";
import { mostrarAviso } from "../estado/avisos";
import { definir } from "../estado/comandos";
import { nomeDado, nomeDoGrupo, rotuloComNome, valorDe } from "../estado/mesa";
import { confirmar } from "./Confirmacao";

/** Canais e extras (DIGI, FX, AUX) do grupo, lidos da mesa. */
export function membrosDoGrupoMute(n: number) {
  const alta = valorDe(idMuteGroup(n, "mask_alta")).value;
  return {
    canais: canaisDoGrupo(valorDe(idMuteGroup(n, "mask_baixa")).value, alta),
    extras: itensDoGrupo(alta, valorDe(idMuteGroup(n, "mask_aux")).value),
  };
}

export async function alternarGrupoMute(n: number): Promise<void> {
  const idAtivar = idMuteGroup(n, "ativar");
  const nome = nomeDoGrupo("mute", n);
  const comNome = nome === `Mute ${n}` ? `${n}` : `${n} (${nome})`;
  if (valorDe(idAtivar).value === 1) {
    definir(idAtivar, 0); // desativar libera os canais, sem confirmação
    mostrarAviso(`Grupo de mute ${comNome}: desativado`, "sucesso", 2000);
    return;
  }
  // Ativar muta canais de verdade: pede confirmação com a lista do que vai calar.
  const { canais, extras } = membrosDoGrupoMute(n);
  const ok = await confirmar({
    titulo: `Ativar grupo de mute ${comNome}?`,
    texto: textoAtivarMuteGroup(n, canais, (c) => nomeDado(String(c)), extras.map((i) => rotuloComNome(i.rotulo, i.chave))),
    confirmar: "Ativar e mutar",
    perigo: true,
  });
  if (!ok) return;
  definir(idAtivar, 1);
  mostrarAviso(`Grupo de mute ${comNome}: ativado (canais mutados)`, "sucesso", 2000);
}
