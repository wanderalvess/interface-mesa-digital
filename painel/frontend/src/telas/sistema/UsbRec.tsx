import { RotuloComNome } from "../../componentes/RotuloComNome";
import { useState } from "preact/hooks";
import { Botao } from "../../componentes/Botao";
import { confirmar } from "../../componentes/Confirmacao";
import { Modal } from "../../componentes/Modal";
import { FONTE_REC_L, FONTE_REC_R } from "../../dominio/ids";
import { palavraLiberada } from "../../dominio/roteamento";
import { type Rascunho, type TabelaUsb, atalhoMix, diferentesDaFabrica, ehMix, nomeFonte, padraoUsb, pendentes, planejarAplicar, planejarPadrao, rascunhoDe, totalFontes, trilhas, trocar } from "../../dominio/usb";
import { mostrarAviso } from "../../estado/avisos";
import { definir } from "../../estado/comandos";
import { estadoLido, nomeDado, nomeDadoDoLado, valorDe } from "../../estado/mesa";
import { admin, somenteLeitura } from "../../estado/sessao";

const PAUSA_MS = 40;
const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const lido = (id: number): number | undefined => valorDe(id).value;

/** Nome dado ao canal ou ao lado da saída que esta fonte leva ("" se não tem). */
const nomeDaFonte = (f: number): string => (f === FONTE_REC_L ? nomeDadoDoLado("l") : f === FONTE_REC_R ? nomeDadoDoLado("r") : nomeDado(String(f)));

/**
 * USB de gravação (SYSTEM > RECORD da mesa). Só o administrador.
 * Como no app original: marcar não grava nada; só "Aplicar" envia (as 16 trilhas de uma vez).
 * Para mexer é preciso digitar SIM: isto muda o que a USB grava para o computador.
 */
export function ModalUsbRec({ aoFechar }: { aoFechar: () => void }) {
  const [tabela, setTabela] = useState<TabelaUsb>("in");
  const [rascunhos, setRascunhos] = useState<{ in: Rascunho | null; out: Rascunho | null }>({ in: null, out: null });
  const [palavra, setPalavra] = useState("");
  const [liberado, setLiberado] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  const podeMexer = admin.value && !somenteLeitura.value && estadoLido.value;
  const rascunho = rascunhos[tabela] ?? rascunhoDe(tabela, lido);
  const pend = pendentes(tabela, rascunho, lido);
  const editavel = liberado && podeMexer && !ocupado;
  const fontes = Array.from({ length: totalFontes(tabela) }, (_, i) => i + 1);
  const diferentes = diferentesDaFabrica(rascunhoDe(tabela, lido)).length;

  const guardar = (r: Rascunho | null) => setRascunhos((a) => ({ ...a, [tabela]: r }));

  const gravar = async (plano: Array<[number, number]>) => {
    setOcupado(true);
    try {
      for (let i = 0; i < plano.length; i++) {
        definir(plano[i]![0], plano[i]![1]);
        if (i < plano.length - 1) await esperar(PAUSA_MS);
      }
      guardar(null);
    } finally {
      setOcupado(false);
    }
  };

  const aplicar = async () => {
    const plano = planejarAplicar(tabela, rascunho, lido);
    if (plano.length === 0) return;
    const ok = await confirmar({
      titulo: "Aplicar na USB?",
      texto: `${pend.length === 1 ? "1 trilha muda" : `${pend.length} trilhas mudam`}. O painel envia as 16 trilhas de uma vez. Isto muda ${tabela === "in" ? "o que a USB grava para o computador" : "em qual canal entra o que o computador toca"}.`,
      confirmar: "Aplicar",
      perigo: true,
    });
    if (ok) {
      await gravar(plano);
      mostrarAviso("USB aplicada.", "sucesso", 3000);
    }
  };

  const voltarPadrao = async () => {
    const plano = planejarPadrao(tabela, lido);
    if (plano.length === 0) {
      guardar(padraoUsb());
      mostrarAviso("Já está como veio de fábrica.", "sucesso", 3000);
      return;
    }
    const ok = await confirmar({
      titulo: "Voltar a USB ao padrão de fábrica?",
      texto: `Cada trilha REC volta ao canal de mesmo número (REC1 = CH1, REC2 = CH2...). Isto muda ${tabela === "in" ? "o que a USB grava para o computador" : "em qual canal entra o que o computador toca"} agora.`,
      confirmar: "Voltar ao padrão",
      perigo: true,
    });
    if (ok) await gravar(plano);
  };

  return (
    <Modal aberto titulo="USB de gravação (REC)" aoFechar={aoFechar} larga acoes={<Botao onClick={aoFechar}>Fechar</Botao>}>
      <p class="suave">
        {tabela === "in"
          ? "Gravação: o que cada trilha REC1–16 leva para o computador pelo cabo USB. De fábrica, a trilha 1 grava o canal 1, a 2 o canal 2, e assim por diante. L e R são o mix principal."
          : "Reprodução: em qual canal da mesa entra o que o computador toca em cada retorno REC1–16. De fábrica, o retorno 1 entra no canal 1, o 2 no canal 2, e assim por diante."}
      </p>

      <div class="linha" role="tablist" aria-label="Tipo de USB">
        <Botao role="tab" aria-selected={tabela === "in"} variante={tabela === "in" ? "primario" : undefined} onClick={() => setTabela("in")}>
          O que a USB grava
        </Botao>
        <Botao role="tab" aria-selected={tabela === "out"} variante={tabela === "out" ? "primario" : undefined} onClick={() => setTabela("out")}>
          O que o computador toca
        </Botao>
      </div>

      {!estadoLido.value && <p class="msg-erro">A mesa ainda não foi lida. Espere a conexão para ver a USB.</p>}
      {estadoLido.value && (diferentes === 0 ? <p class="suave">Tudo como veio de fábrica.</p> : <p>{diferentes === 1 ? "1 trilha está diferente da fábrica." : `${diferentes} trilhas estão diferentes da fábrica.`}</p>)}

      {!liberado ? (
        <div class="rota-trava">
          <p>
            <strong>Só olhando.</strong> Mudar isto muda o que a USB grava para o computador (ou o que ele devolve para a mesa). Se não tiver certeza, deixe como está.
          </p>
          <label class="rota-trava-campo">
            <span>Para liberar a troca, digite SIM:</span>
            <input class="campo-entrada" value={palavra} disabled={!podeMexer} autoComplete="off" onInput={(e) => setPalavra((e.currentTarget as HTMLInputElement).value)} />
          </label>
          <Botao variante="perigo" disabled={!podeMexer || !palavraLiberada(palavra)} onClick={() => setLiberado(true)}>
            Liberar a troca
          </Botao>
          {!admin.value && <p class="suave">Só o administrador troca a USB.</p>}
        </div>
      ) : (
        <div class="linha">
          <span class="etiqueta etiqueta-ativa">Troca liberada</span>
          <Botao variante="fantasma" onClick={() => { setLiberado(false); setPalavra(""); setRascunhos({ in: null, out: null }); }}>
            Travar de novo
          </Botao>
          {tabela === "in" && (
            <Botao disabled={!editavel} aria-pressed={ehMix(rascunho)} onClick={() => guardar(atalhoMix(rascunho))}>
              Gravar o mix (REC1 = L, REC2 = R)
            </Botao>
          )}
          <Botao disabled={!editavel || (diferentes === 0 && pend.length === 0)} onClick={() => void voltarPadrao()}>
            Voltar ao padrão de fábrica
          </Botao>
        </div>
      )}

      {pend.length > 0 && (
        <p role="status">
          {pend.length === 1 ? "1 mudança" : `${pend.length} mudanças`} ainda não enviada{pend.length === 1 ? "" : "s"} (REC {pend.join(", ")}). Nada vai para a mesa até apertar Aplicar.
        </p>
      )}

      <div class="usb-grade-rolagem">
        <table class="usb-grade" aria-label={tabela === "in" ? "Fonte de cada trilha REC" : "Canal de cada retorno REC"}>
          <thead>
            <tr>
              <th scope="col">{tabela === "in" ? "Trilha" : "Retorno"}</th>
              {fontes.map((f) => (
                <th key={f} scope="col" title={nomeDaFonte(f) || undefined}>
                  {tabela === "in" ? nomeFonte(f) : f}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {trilhas().map((n) => {
              const mudou = pend.includes(n);
              return (
                <tr key={n} class={mudou ? "usb-mudou" : undefined}>
                  <th scope="row">
                    <RotuloComNome rotulo={`REC${n}`} nome={nomeDaFonte(rascunho[n - 1]!)} />
                  </th>
                  {fontes.map((f) => {
                    const marcado = rascunho[n - 1] === f;
                    return (
                      <td key={f}>
                        <button
                          type="button"
                          class={`usb-celula${marcado ? " usb-celula-on" : ""}`}
                          aria-pressed={marcado}
                          aria-label={(tabela === "in" ? `REC${n} grava ${nomeFonte(f)}` : `Retorno REC${n} entra no CH${f}`) + (nomeDaFonte(f) ? ` (${nomeDaFonte(f)})` : "")}
                          disabled={!editavel}
                          onClick={() => guardar(trocar(tabela, rascunho, n, f))}
                        />
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {liberado && (
        <div class="linha">
          <Botao variante="primario" disabled={!editavel || pend.length === 0} onClick={() => void aplicar()}>
            Aplicar
          </Botao>
          <Botao disabled={!editavel || pend.length === 0} onClick={() => guardar(null)}>
            Descartar mudanças
          </Botao>
        </div>
      )}
      <p class="suave">Cenas e fotos da configuração nunca mexem aqui. Falta provar com som que a USB leva o mix: confira gravando um teste no computador antes de usar no culto.</p>
    </Modal>
  );
}
