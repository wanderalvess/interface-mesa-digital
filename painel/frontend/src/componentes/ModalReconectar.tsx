import { useEffect, useState } from "preact/hooks";
import { conexao } from "../estado/controlador";
import { ipMesa } from "../estado/mesa";
import { admin } from "../estado/sessao";
import { ModalConectarMesa } from "../telas/sistema/Pequenos";
import { Botao } from "./Botao";
import { Modal } from "./Modal";

/**
 * "Como reconectar à mesa": o que conferir, na ordem em que costuma resolver, com atalhos para procurar a mesa na rede
 * e mudar o endereço. Fecha sozinho quando a mesa volta.
 */
export function ModalReconectar({ aoFechar }: { aoFechar: () => void }) {
  const [sub, setSub] = useState<null | "procurar" | "endereco">(null);
  const conectada = conexao.value === "conectado";
  const eAdmin = admin.value;
  // fecha sozinho quando a mesa volta, mas só se foi aberto com a mesa fora (aberto pela Ajuda com tudo bem, fica para ler)
  const [abriuDesconectada] = useState(!conectada);

  useEffect(() => {
    if (!conectada || !abriuDesconectada) return;
    const t = setTimeout(aoFechar, 2200);
    return () => clearTimeout(t);
  }, [conectada]);

  if (sub) return <ModalConectarMesa aoFechar={() => setSub(null)} procurarAoAbrir={sub === "procurar"} />;

  return (
    <Modal
      aberto
      titulo="Reconectar à mesa"
      aoFechar={aoFechar}
      acoes={
        <>
          <Botao variante="fantasma" onClick={aoFechar}>
            Fechar
          </Botao>
          <a class="botao botao-link" href="/ajuda/rede.html" target="_blank" rel="noopener">
            Guia de rede e Wi-Fi
          </a>
        </>
      }
    >
      {conectada ? (
        <p class="msg-ok" role="status">
          <strong>Mesa conectada.</strong> {abriuDesconectada ? "Pode voltar a mexer nos controles." : "Está tudo bem agora; estes são os passos para quando ela cair."}
        </p>
      ) : (
        <p role="status">
          O painel está tentando falar com a mesa em <strong>{ipMesa.value}</strong> (porta 8088) e não consegue. Ele tenta de novo sozinho; confira nesta ordem:
        </p>
      )}

      <ol class="passos-reconectar">
        <li>
          <strong>A mesa está ligada?</strong>
          <span class="suave">A tela da mesa acesa. Se acabou de ligar, espere cerca de 1 minuto.</span>
        </li>
        <li>
          <strong>O cabo de rede está no lugar?</strong>
          <span class="suave">Do computador (ou do roteador) até a porta de rede da mesa. As luzinhas da porta devem acender ou piscar.</span>
        </li>
        <li>
          <strong>Algum outro aparelho está controlando a mesa?</strong>
          <span class="suave">A mesa aceita um controle por vez. Feche o app original da mesa (no PC e no celular) e espere alguns segundos: o painel entra sozinho.</span>
        </li>
        <li>
          <strong>PC e mesa estão na mesma rede?</strong>
          <span class="suave">Cabo direto: a mesa em 192.168.1.1 e o PC em 192.168.1.50. Pelo Wi-Fi da mesa (AXIOS24S): a mesa em 172.14.45.1. Com roteador, os dois precisam estar nele.</span>
        </li>
        <li>
          <strong>A mesa mudou de endereço?</strong>
          <span class="suave">Use “Procurar a mesa na rede”: o painel acha sozinho e você escolhe com um toque.</span>
        </li>
      </ol>

      {eAdmin ? (
        <div class="linha">
          <Botao variante="primario" onClick={() => setSub("procurar")}>
            Procurar a mesa na rede
          </Botao>
          <Botao onClick={() => setSub("endereco")}>Mudar o endereço da mesa</Botao>
        </div>
      ) : (
        <p class="suave">Para procurar a mesa ou mudar o endereço, peça a um administrador do painel (tela Sistema).</p>
      )}

      <details class="como-acha">
        <summary>Como o painel sabe onde está a mesa?</summary>
        <p class="suave">
          Ele não adivinha: usa o endereço guardado nas configurações (o padrão é o da mesa no cabo, 192.168.1.1). Quando você pede “Procurar a mesa na rede”, ele olha só a rede local do computador e os endereços conhecidos da mesa (cabo e Wi-Fi dela), testa se a porta de controle (8088) responde e confirma pela página da própria mesa. Nunca procura fora da rede local e não atrapalha quem já está controlando a mesa.
        </p>
      </details>
    </Modal>
  );
}
