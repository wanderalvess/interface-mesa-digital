import { useEffect, useState } from "preact/hooks";
import { api } from "../api/rest";
import { descricaoDoAchado, etiquetaDoAchado } from "../dominio/descoberta";
import { mostrarAviso } from "../estado/avisos";
import { sugestaoMesa } from "../estado/conexaoMesa";
import { conexao } from "../estado/controlador";
import { ipMesa, motivoMesaFora } from "../estado/mesa";
import { admin } from "../estado/sessao";
import { abrirAjuda } from "../estado/ajuda";
import { ModalConectarMesa } from "../telas/sistema/Pequenos";
import { Botao } from "./Botao";
import { Modal } from "./Modal";
import { mensagemDe } from "./useCarga";

/**
 * "Reconectar à mesa": mostra o que a procura automática achou (com um toque para usar), os passos para conferir
 * e os dois caminhos manuais (procurar na rede, mudar o endereço). Fecha sozinho quando a mesa volta.
 */
export function ModalReconectar({ aoFechar }: { aoFechar: () => void }) {
  const [sub, setSub] = useState<null | "procurar" | "endereco">(null);
  const [ocupado, setOcupado] = useState(false);
  const conectada = conexao.value === "conectado";
  const eAdmin = admin.value;
  const sugestao = sugestaoMesa.value;
  // fecha sozinho quando a mesa volta, mas só se foi aberto com a mesa fora (aberto pela Ajuda com tudo bem, fica para ler)
  const [abriuDesconectada] = useState(!conectada);

  useEffect(() => {
    if (!conectada || !abriuDesconectada) return;
    const t = setTimeout(aoFechar, 2200);
    return () => clearTimeout(t);
  }, [conectada]);

  if (sub) return <ModalConectarMesa aoFechar={() => setSub(null)} procurarAoAbrir={sub === "procurar"} />;

  const usarSugestao = async () => {
    if (!sugestao) return;
    setOcupado(true);
    try {
      await api.conectarMesa(sugestao.achado.ip, false);
      ipMesa.value = sugestao.achado.ip;
      sugestaoMesa.value = null;
      mostrarAviso(`Endereço da mesa atualizado para ${sugestao.achado.ip}.`, "sucesso");
    } catch (e) {
      mostrarAviso(mensagemDe(e, "Não foi possível usar este endereço."), "erro");
    } finally {
      setOcupado(false);
    }
  };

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
          {eAdmin && <Botao onClick={() => setSub("endereco")}>Mudar o endereço</Botao>}
          {eAdmin && (
            <Botao variante="primario" onClick={() => setSub("procurar")}>
              Procurar a mesa na rede
            </Botao>
          )}
        </>
      }
    >
      <div class="formulario">
        {conectada ? (
          <p class="msg-ok" role="status">
            <strong>Mesa conectada.</strong> {abriuDesconectada ? "Pode voltar a mexer nos controles." : "Está tudo bem agora; estes são os passos para quando ela cair."}
          </p>
        ) : motivoMesaFora.value ? (
          <p class="msg-erro" role="status">
            {motivoMesaFora.value} O painel tenta de novo sozinho.
          </p>
        ) : (
          <p role="status">
            O painel está tentando falar com a mesa em <strong>{ipMesa.value}</strong> (porta 8088) e não consegue. Ele tenta de novo sozinho.
          </p>
        )}

        {!conectada && sugestao?.tipo === "outro_endereco" && (
          <ul class="lista-achados" aria-label="Mesa encontrada">
            <li class="achado achado-confirmado">
              <div>
                <strong>Achei a mesa em {sugestao.achado.ip}</strong>
                <small class="suave"> · {descricaoDoAchado(sugestao.achado)}</small>
                <div class="msg-ok">{etiquetaDoAchado(sugestao.achado)}</div>
              </div>
              {eAdmin ? (
                <Botao variante="primario" ocupado={ocupado} onClick={() => void usarSugestao()}>
                  Usar esta mesa
                </Botao>
              ) : (
                <span class="suave">Peça ao administrador</span>
              )}
            </li>
          </ul>
        )}
        {!conectada && sugestao?.tipo === "ocupada" && (
          <p class="msg-erro" role="status">
            A mesa respondeu em {sugestao.achado.ip}, mas não aceitou o controle. Quase sempre é outro aparelho controlando: feche o app original da mesa (no PC e no celular) e espere alguns segundos.
          </p>
        )}

        <h3 class="titulo-secao">Confira nesta ordem</h3>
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
            <span class="suave">A mesa aceita um controle por vez. Feche o app original da mesa (no PC e no celular) e espere alguns segundos.</span>
          </li>
          <li>
            <strong>PC e mesa estão na mesma rede?</strong>
            <span class="suave">Cabo direto: mesa em 192.168.1.1 e PC em 192.168.1.50. Pelo Wi-Fi da mesa (AXIOS24S): mesa em 172.14.45.1. Com roteador, os dois precisam estar nele.</span>
          </li>
          <li>
            <strong>A mesa mudou de endereço?</strong>
            <span class="suave">Use “Procurar a mesa na rede”: o painel acha sozinho e você escolhe com um toque.</span>
          </li>
        </ol>
        {!eAdmin && <p class="suave">Para procurar a mesa ou mudar o endereço, peça a um administrador do painel (tela Sistema).</p>}

        <details class="como-acha">
          <summary>Como o painel sabe onde está a mesa?</summary>
          <p class="suave">
            Ele não adivinha: usa o endereço guardado nas configurações (o padrão é o da mesa no cabo, 192.168.1.1). Quando a mesa fica sem responder, o painel procura sozinho: olha só a rede local do computador e os endereços conhecidos da mesa (cabo e Wi-Fi dela), testa se a porta de controle (8088) responde e confirma pela página da própria mesa. Se achar, mostra aqui para você confirmar com um toque. Nunca procura fora da rede local e não atrapalha quem já está controlando a mesa.
          </p>
        </details>
        <p class="suave">
          <button
            type="button"
            class="botao botao-fantasma"
            onClick={() => {
              aoFechar();
              abrirAjuda("rede");
            }}
          >
            Guia de rede e Wi-Fi
          </button>
        </p>
      </div>
    </Modal>
  );
}
