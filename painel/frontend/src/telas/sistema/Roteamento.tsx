import { useState } from "preact/hooks";
import { Botao } from "../../componentes/Botao";
import { confirmar } from "../../componentes/Confirmacao";
import { Modal } from "../../componentes/Modal";
import { RotuloComNome } from "../../componentes/RotuloComNome";
import { type Sentido, idDe, linhas, palavraLiberada, planejarFabrica, planejarTroca, repetidos, resumoDaTroca, totalDe } from "../../dominio/roteamento";
import { mostrarAviso } from "../../estado/avisos";
import { definir } from "../../estado/comandos";
import { auxNaLista, estadoLido, nomeDado, rotuloDoAux, rotuloDoCanal, valorDe } from "../../estado/mesa";
import { admin, somenteLeitura } from "../../estado/sessao";

const PAUSA_MS = 40;
const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

const lido = (id: number): number | undefined => valorDe(id).value;

/** Quem usa o conector/AUX `valor` hoje, para avisar na lista de escolhas. */
function quemUsa(s: Sentido, valor: number, exceto: number): number | undefined {
  for (let p = 1; p <= totalDe(s); p++) if (p !== exceto && lido(idDe(s, p)) === valor) return p;
  return undefined;
}

function Linha({ s, posicao, valor, mudou, liberado, aoEscolher }: { s: Sentido; posicao: number; valor: number | undefined; mudou: boolean; liberado: boolean; aoEscolher: (v: number) => void }) {
  const dono = s === "entrada" ? rotuloDoCanal(posicao) : `Saída ${posicao}`;
  const textoValor = (v: number | undefined): string => {
    if (v === undefined) return "—";
    if (v === 0) return "Nenhum";
    return s === "entrada" ? `Conector ${v}` : rotuloDoAux(v);
  };
  const opcoes = Array.from({ length: totalDe(s) + 1 }, (_, v) => v);
  return (
    <li class={`rota-linha${mudou ? " rota-mudou" : ""}`}>
      <span class="rota-dono">{s === "entrada" ? <RotuloComNome rotulo={`CH ${posicao}`} nome={nomeDado(String(posicao))} /> : dono}</span>
      <span aria-hidden="true">←</span>
      {liberado ? (
        <select class="seletor" aria-label={`${dono}: ${s === "entrada" ? "de qual conector vem" : "qual retorno sai por ela"}`} value={valor === undefined ? "" : String(valor)} onChange={(e) => aoEscolher(Number((e.currentTarget as HTMLSelectElement).value))}>
          {valor === undefined && <option value="">—</option>}
          {opcoes.map((v) => {
            const outro = v > 0 ? quemUsa(s, v, posicao) : undefined;
            const rotulo = textoValor(v) + (outro !== undefined ? ` (hoje em ${s === "entrada" ? rotuloDoCanal(outro) : `saída ${outro}`}; ela fica sem)` : "");
            return (
              <option key={v} value={String(v)}>
                {rotulo}
              </option>
            );
          })}
        </select>
      ) : (
        <span class="rota-valor">{textoValor(valor)}</span>
      )}
      {mudou && <span class="etiqueta">Diferente da fábrica</span>}
    </li>
  );
}

/**
 * Roteamento de entradas e saídas (SYSTEM > INPUT e OUTPUT da mesa). Só o administrador.
 * Abre só para olhar. Para mexer, é preciso digitar SIM: trocar isto muda o caminho do sinal na mesa.
 */
export function ModalRoteamento({ aoFechar }: { aoFechar: () => void }) {
  const [sentido, setSentido] = useState<Sentido>("entrada");
  const [palavra, setPalavra] = useState("");
  const [liberado, setLiberado] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  const podeMexer = admin.value && !somenteLeitura.value && estadoLido.value;
  const lista = linhas(sentido, lido);
  const mudados = lista.filter((l) => l.mudou).length;
  const dobrados = repetidos(sentido, lido);
  const semLeitura = lista.every((l) => l.valor === undefined);

  const aplicar = async (plano: Array<[number, number]>) => {
    setOcupado(true);
    try {
      for (let i = 0; i < plano.length; i++) {
        definir(plano[i]![0], plano[i]![1]);
        if (i < plano.length - 1) await esperar(PAUSA_MS);
      }
    } finally {
      setOcupado(false);
    }
  };

  const escolher = (posicao: number, valor: number) => {
    const plano = planejarTroca(sentido, posicao, valor, lido);
    if (plano.length === 0) return;
    void aplicar(plano);
    mostrarAviso(resumoDaTroca(sentido, posicao, valor, rotuloDoCanal, rotuloDoAux), "sucesso", 3000);
  };

  const voltarFabrica = async () => {
    const plano = planejarFabrica(sentido, lido);
    if (plano.length === 0) {
      mostrarAviso("Já está como veio de fábrica.", "sucesso", 3000);
      return;
    }
    const ok = await confirmar({
      titulo: "Voltar o roteamento ao padrão de fábrica?",
      texto: `${plano.length} ${plano.length === 1 ? "ajuste muda" : "ajustes mudam"} nas ${sentido === "entrada" ? "entradas" : "saídas"}: cada ${sentido === "entrada" ? "canal volta a vir do conector de mesmo número" : "saída volta a levar o retorno de mesmo número"}. Isto muda o caminho do som agora.`,
      confirmar: "Voltar ao padrão",
      perigo: true,
    });
    if (ok) await aplicar(plano);
  };

  return (
    <Modal aberto titulo="Roteamento de entradas e saídas" aoFechar={aoFechar} larga acoes={<Botao onClick={aoFechar}>Fechar</Botao>}>
      <p class="suave">
        {sentido === "entrada"
          ? "Entradas: de qual conector de trás da mesa vem o som de cada canal do painel. De fábrica, o canal 1 vem do conector 1, o 2 do 2, e assim por diante."
          : "Saídas: qual retorno (AUX) sai por cada saída de trás da mesa. De fábrica, a saída 1 leva o AUX 1, a 2 leva o AUX 2, e assim por diante."}
      </p>

      <div class="linha" role="tablist" aria-label="Tipo de roteamento">
        <Botao role="tab" aria-selected={sentido === "entrada"} variante={sentido === "entrada" ? "primario" : undefined} onClick={() => setSentido("entrada")}>
          Entradas (CH1–24)
        </Botao>
        <Botao role="tab" aria-selected={sentido === "saida"} variante={sentido === "saida" ? "primario" : undefined} onClick={() => setSentido("saida")}>
          Saídas (AUX1–8)
        </Botao>
      </div>

      {!estadoLido.value && <p class="msg-erro">A mesa ainda não foi lida. Espere a conexão para ver o roteamento.</p>}
      {!semLeitura && (mudados === 0 ? <p class="suave">Tudo como veio de fábrica.</p> : <p>{mudados === 1 ? "1 posição está diferente da fábrica." : `${mudados} posições estão diferentes da fábrica.`}</p>)}
      {dobrados.length > 0 && <p class="msg-erro">Atenção: {sentido === "entrada" ? "o conector" : "o AUX"} {dobrados.map((v) => (sentido === "entrada" ? String(v) : auxNaLista(v))).join(", ")} aparece em mais de um lugar.</p>}

      {!liberado ? (
        <div class="rota-trava">
          <p>
            <strong>Só olhando.</strong> Trocar o roteamento muda o caminho do som na mesa na hora. Se não tiver certeza, deixe como está.
          </p>
          <label class="rota-trava-campo">
            <span>Para liberar a troca, digite SIM:</span>
            <input class="campo-entrada" value={palavra} disabled={!podeMexer} autoComplete="off" onInput={(e) => setPalavra((e.currentTarget as HTMLInputElement).value)} />
          </label>
          <Botao variante="perigo" disabled={!podeMexer || !palavraLiberada(palavra)} onClick={() => setLiberado(true)}>
            Liberar a troca
          </Botao>
          {!admin.value && <p class="suave">Só o administrador troca o roteamento.</p>}
        </div>
      ) : (
        <div class="linha">
          <span class="etiqueta etiqueta-ativa">Troca liberada</span>
          <Botao variante="fantasma" onClick={() => { setLiberado(false); setPalavra(""); }}>
            Travar de novo
          </Botao>
          <Botao disabled={ocupado || mudados === 0} onClick={() => void voltarFabrica()}>
            Voltar ao padrão de fábrica
          </Botao>
        </div>
      )}

      <ul class="rota-lista" aria-label={sentido === "entrada" ? "Entradas" : "Saídas"}>
        {lista.map((l) => (
          <Linha key={`${sentido}-${l.posicao}`} s={sentido} posicao={l.posicao} valor={l.valor} mudou={l.mudou} liberado={liberado && podeMexer && !ocupado} aoEscolher={(v) => escolher(l.posicao, v)} />
        ))}
      </ul>
      <p class="suave">Trocar não apaga nada: o painel só muda de onde o som vem. Cenas e fotos da configuração nunca mexem aqui.</p>
    </Modal>
  );
}
