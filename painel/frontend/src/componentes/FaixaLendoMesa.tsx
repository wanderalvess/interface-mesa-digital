import { conexao } from "../estado/controlador";
import { estadoLido } from "../estado/mesa";

/**
 * Logo depois de conectar, o painel ainda está lendo os valores da mesa (alguns segundos).
 * Enquanto isso os controles ficam travados; esta faixa explica o porquê.
 * (Sem conexão quem avisa é a FaixaConexao.)
 */
export function FaixaLendoMesa() {
  const c = conexao.value;
  if ((c !== "conectado" && c !== "demonstracao") || estadoLido.value) return null;
  return (
    <div class="faixa-conexao" role="status">
      <strong>Lendo a mesa…</strong> Os controles liberam assim que o painel souber a posição de tudo.
    </div>
  );
}
