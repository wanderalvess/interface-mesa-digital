import { NOMES_NOTAS } from "../pads/motor";
import { notaAtiva, pararPads } from "../estado/pads";
import { telaAtual } from "../estado/roteador";

/** O pad continua tocando fora da tela Pads: aqui dá para ver qual é e parar sem voltar lá. */
export function ChipPad() {
  const nota = notaAtiva.value;
  if (nota === null || telaAtual.value === "pads") return null;
  const nome = NOMES_NOTAS[nota];
  return (
    <button type="button" class="chip-pad" aria-label={`Pad ${nome} tocando. Parar`} title="Parar o pad" onClick={pararPads}>
      <span>Pad {nome}</span>
      <span aria-hidden="true">■</span>
    </button>
  );
}
