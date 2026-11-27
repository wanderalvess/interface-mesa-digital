import { pedidosPendentes } from "../estado/monitor";
import { irPara, telaAtual } from "../estado/roteador";
import { admin, permissoes } from "../estado/sessao";
import { Botao } from "./Botao";

/** Aviso no topo, em qualquer tela, quando um músico pede acesso ao retorno (só para quem aprova). */
export function FaixaPedidosMonitor() {
  const n = pedidosPendentes.value;
  const podeAprovar = admin.value || permissoes.value.master === true;
  if (!podeAprovar || n <= 0 || telaAtual.value === "retornos") return null;
  return (
    <div class="faixa-conexao faixa-conexao-aviso" role="status">
      <span>
        <strong>{n === 1 ? "1 músico pedindo" : `${n} músicos pedindo`}</strong> acesso ao retorno.
      </span>
      <Botao onClick={() => irPara("retornos")}>Ver pedidos</Botao>
    </div>
  );
}
