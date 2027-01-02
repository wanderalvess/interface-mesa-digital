import { mostrarAviso } from "../estado/avisos";
import { conexaoAberta, AVISO_SEM_CONEXAO } from "../estado/controlador";
import { estadoLido, rotuloDoGrupo } from "../estado/mesa";
import { somenteLeitura } from "../estado/sessao";
import { canaisSoloDca, desligarSoloDca, ligarSoloDca, manterModoSolo, modoSoloDaMesa, podeVoltarModoSolo, soloDcaLigado, trocarModoSolo } from "../estado/soloDca";
import { confirmar } from "./Confirmacao";

const quantos = (n: number): string => `${n} ${n === 1 ? "canal" : "canais"}`;

async function desligar(k: number): Promise<void> {
  desligarSoloDca(k);
  if (!podeVoltarModoSolo()) return;
  const voltar = await confirmar({
    titulo: "Voltar ao solo “um por vez”?",
    texto: "A mesa estava em “um por vez” antes do solo do DCA e agora está em “vários juntos”. A escolha vale para a mesa inteira.",
    confirmar: "Voltar",
    cancelar: "Deixar vários juntos",
  });
  if (!voltar) manterModoSolo();
  else if (podeVoltarModoSolo()) trocarModoSolo("um");
}

async function ligar(k: number): Promise<void> {
  const n = canaisSoloDca(k).length;
  if (n > 1 && modoSoloDaMesa() === "um") {
    const ok = await confirmar({
      titulo: "Ouvir vários canais juntos?",
      texto: `A mesa está no solo “um por vez”: cada solo novo apaga o anterior. Para ouvir os ${quantos(n)} do ${rotuloDoGrupo("dca", k)} no fone, ela precisa ir para “vários juntos”. A troca vale para a mesa inteira. Não muda o som da igreja.`,
      confirmar: "Trocar e ligar o solo",
    });
    if (!ok || somenteLeitura.peek() || !estadoLido.peek()) return;
    if (modoSoloDaMesa() === "um") trocarModoSolo("varios");
  }
  if (!ligarSoloDca(k)) mostrarAviso(`Os canais do ${rotuloDoGrupo("dca", k)} já estavam em solo. Para desligar, use Limpar solo no Mixer.`, "info", 4000);
}

/**
 * Solo do DCA: põe no fone todos os canais do grupo que o perfil pode mexer. Desligar tira só os que este botão ligou.
 * `pequeno` = o "S" das faixas do mixer; sem ele, o botão "Solo" da tela Grupos.
 */
export function BotaoSoloDca({ k, pequeno = false }: { k: number; pequeno?: boolean }) {
  const canais = canaisSoloDca(k);
  const ligado = soloDcaLigado(k);
  const vazio = canais.length === 0;
  const travado = !estadoLido.value || somenteLeitura.value || (!ligado && (vazio || modoSoloDaMesa() === undefined));
  const dca = rotuloDoGrupo("dca", k);
  const rotulo = vazio ? `Solo do ${dca}: nenhum canal no grupo` : `Solo do ${dca}: ${quantos(canais.length)}`;
  const tocar = () => {
    if (!conexaoAberta()) mostrarAviso(AVISO_SEM_CONEXAO, "erro", 4000); // um aviso só, não um por canal
    else void (soloDcaLigado(k) ? desligar(k) : ligar(k));
  };
  return (
    <button type="button" class={pequeno ? "botao-ms botao-solo" : "botao botao-alternar botao-solo-dca"} aria-pressed={ligado} aria-label={rotulo} title={rotulo} disabled={travado} onClick={tocar}>
      {pequeno ? "S" : "Solo"}
    </button>
  );
}
