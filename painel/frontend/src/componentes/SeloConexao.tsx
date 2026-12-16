import { useEffect, useState } from "preact/hooks";
import { rotuloConexao, type EstadoConexao } from "../dominio/conexao";
import { procurandoSozinho, sugestaoMesa } from "../estado/conexaoMesa";
import { conexao, proximaTentativaEm, tentarAgora } from "../estado/controlador";
import { estadoLido, motivoMesaFora } from "../estado/mesa";
import { Botao } from "./Botao";
import { Modal } from "./Modal";
import { ModalReconectar } from "./ModalReconectar";
import { segundosRestantes } from "./segundosRestantes";

const CLASSE: Record<EstadoConexao, string> = {
  conectado: "selo-ok",
  demonstracao: "selo-info",
  mesa_fora: "selo-aviso",
  painel_fora: "selo-erro",
  reconectando: "selo-aviso",
};

/** Sem conexão com o painel (Wi-Fi caiu, PC desligado…): explica e deixa tentar agora. */
function ModalSemPainel({ aoFechar }: { aoFechar: () => void }) {
  const [agora, setAgora] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  const s = segundosRestantes(proximaTentativaEm.value, agora);
  return (
    <Modal
      aberto
      titulo="Sem conexão com o painel"
      aoFechar={aoFechar}
      acoes={
        <>
          <Botao variante="fantasma" onClick={aoFechar}>
            Fechar
          </Botao>
          <Botao variante="primario" onClick={tentarAgora}>
            Tentar agora
          </Botao>
        </>
      }
    >
      <div class="formulario">
        <p role="status">
          Este aparelho perdeu o painel, e por isso os controles ficam travados até voltar. {s !== null && s > 0 ? `Tentando de novo em ${s} s.` : "Tentando de novo…"}
        </p>
        <ol class="passos-reconectar">
          <li>
            <strong>O computador do painel está ligado?</strong>
            <span class="suave">O programa Mesa Digital precisa estar aberto nele.</span>
          </li>
          <li>
            <strong>Este aparelho está no mesmo Wi-Fi?</strong>
            <span class="suave">Celular e tablet precisam estar na mesma rede do computador do painel.</span>
          </li>
          <li>
            <strong>O endereço está certo?</strong>
            <span class="suave">Na tela Sistema do computador, em “O painel no computador”, aparece o endereço para celulares e tablets.</span>
          </li>
        </ol>
      </div>
    </Modal>
  );
}

/**
 * Indicador de conexão do topo. Quando algo não está certo ele vira um botão (com o ponto pulsando) que abre a ajuda,
 * em vez de uma faixa que ocupa a tela. Estados: mesa conectada, lendo a mesa, mesa desconectada (procurando, ou achou),
 * sem conexão com o painel e modo demonstração.
 */
export function SeloConexao({ detalhe }: { detalhe?: string }) {
  const [aberto, setAberto] = useState(false);
  const estado = conexao.value;
  const lendo = (estado === "conectado" || estado === "demonstracao") && !estadoLido.value;
  const achou = estado === "mesa_fora" && sugestaoMesa.value?.tipo === "outro_endereco";
  const acionavel = estado === "mesa_fora" || estado === "painel_fora";

  let rotulo = rotuloConexao(estado);
  let classe = CLASSE[estado];
  if (estado === "mesa_fora")
    rotulo = achou ? "Mesa encontrada: conectar" : motivoMesaFora.value ? "Mesa ocupada por outro aparelho" : procurandoSozinho.value ? "Mesa desconectada · procurando…" : "Mesa desconectada";
  if (achou) classe = "selo-info";
  if (lendo) rotulo = "Lendo a mesa…";

  const corpo = (
    <>
      <span class="selo-ponto" aria-hidden="true" />
      {rotulo}
      {detalhe ? <span class="selo-detalhe"> · {detalhe}</span> : null}
    </>
  );

  return (
    <>
      {acionavel ? (
        <button type="button" class={`selo selo-botao selo-pulsa ${classe}`} aria-haspopup="dialog" title="Toque para ver como resolver" onClick={() => setAberto(true)}>
          {corpo}
        </button>
      ) : (
        <span class={`selo ${classe}`} role="status">
          {corpo}
        </span>
      )}
      {aberto && estado === "painel_fora" && <ModalSemPainel aoFechar={() => setAberto(false)} />}
      {aberto && estado !== "painel_fora" && <ModalReconectar aoFechar={() => setAberto(false)} />}
    </>
  );
}
