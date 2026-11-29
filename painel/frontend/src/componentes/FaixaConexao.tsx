import { useEffect, useState } from "preact/hooks";
import {
  conexao,
  proximaTentativaEm,
  tentarAgora,
} from "../estado/controlador";
import { ipMesa } from "../estado/mesa";
import { Botao } from "./Botao";
import { ModalReconectar } from "./ModalReconectar";

/** Segundos que faltam até a próxima tentativa (nunca negativo). */
export function segundosRestantes(
  quando: number | null,
  agora: number,
): number | null {
  if (quando === null) return null;
  return Math.max(0, Math.ceil((quando - agora) / 1000));
}

/**
 * Faixa no topo quando algo não está certo com a conexão. Enquanto ela aparece os controles
 * ficam desabilitados (ver controlador.ts), para ninguém mexer achando que está mandando.
 */
export function FaixaConexao() {
  const estado = conexao.value;
  const [agora, setAgora] = useState(Date.now());
  const [ajuda, setAjuda] = useState(false);
  const contando = estado === "painel_fora";
  useEffect(() => {
    if (!contando) return;
    const t = setInterval(() => setAgora(Date.now()), 500);
    return () => clearInterval(t);
  }, [contando]);

  if (estado === "painel_fora") {
    const s = segundosRestantes(proximaTentativaEm.value, agora);
    return (
      <div class="faixa-conexao faixa-conexao-erro" role="alert">
        <span>
          <strong>Sem conexão com o painel.</strong> Os controles estão travados
          até voltar.
          {s !== null && s > 0
            ? ` Tentando de novo em ${s} s.`
            : " Tentando de novo…"}
        </span>
        <Botao onClick={tentarAgora}>Tentar agora</Botao>
      </div>
    );
  }
  if (estado === "reconectando") {
    return (
      <div class="faixa-conexao" role="status">
        Conectando ao painel…
      </div>
    );
  }
  // o modal fica fora da faixa: quando a mesa volta a faixa some, mas o modal ainda mostra "Mesa conectada" e fecha sozinho
  const modal = ajuda ? (
    <ModalReconectar aoFechar={() => setAjuda(false)} />
  ) : null;
  if (estado === "mesa_fora") {
    return (
      <>
        <div class="faixa-conexao faixa-conexao-aviso" role="status">
          <span>
            <strong>Mesa desconectada.</strong> O painel está procurando a mesa
            em {ipMesa.value} e tenta de novo sozinho.
          </span>
          <Botao variante="primario" onClick={() => setAjuda(true)}>
            Como reconectar
          </Botao>
        </div>
        {modal}
      </>
    );
  }
  return modal;
}
