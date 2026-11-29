import { pedidosPendentes } from "../estado/monitor";
import { irPara, telaAtual } from "../estado/roteador";
import { admin, permissoes } from "../estado/sessao";

/** Pedidos de músicos pelo retorno, como um chip no topo (só para quem aprova) em vez de uma faixa na tela. */
export function ChipPedidos() {
  const n = pedidosPendentes.value;
  const podeAprovar = admin.value || permissoes.value.master === true;
  if (!podeAprovar || n <= 0 || telaAtual.value === "retornos") return null;
  const texto = n === 1 ? "1 músico pedindo retorno" : `${n} músicos pedindo retorno`;
  return (
    <button type="button" class="chip-pedidos selo-pulsa" title="Ver os pedidos de acesso ao retorno" onClick={() => irPara("retornos")}>
      <span class="chip-numero">{n}</span>
      <span class="chip-texto">{texto}</span>
    </button>
  );
}
