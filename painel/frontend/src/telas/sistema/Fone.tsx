import { RotuloComNome } from "../../componentes/RotuloComNome";
import { Botao } from "../../componentes/Botao";
import { Modal } from "../../componentes/Modal";
import { foneEmPre, modoDoValor, soloDaFonteLigado, valorDoModo, type ModoSolo } from "../../dominio/fone";
import { ID_LIMPAR_SOLO, ID_MODO_SOLO, fontesFone, type FonteFone } from "../../dominio/ids";
import { definir, definirPrePos } from "../../estado/comandos";
import { estadoLido, nomeDado, nomeDadoDoLado, valorDe } from "../../estado/mesa";
import { somenteLeitura } from "../../estado/sessao";

const GRUPOS: Array<{ id: FonteFone["grupo"]; titulo: string }> = [
  { id: "canais", titulo: "Canais" },
  { id: "retornos", titulo: "Retornos (AUX)" },
  { id: "efeitos", titulo: "Efeitos e mídia" },
  { id: "principal", titulo: "Principal" },
];

/** A fonte está em PRE? Lê o primeiro ID da fonte; sem leitura ainda, não sabe. */
const emPre = (f: FonteFone): boolean | undefined => {
  const v = valorDe(f.ids[0]!).value;
  return v === undefined ? undefined : foneEmPre(v);
};

/** O nome dado à fonte ("" se não tem). O lado da saída sem nome usa o da saída inteira. */
const nomeDaFonte = (f: FonteFone): string => (f.chave === "master_l" ? nomeDadoDoLado("l") : f.chave === "master_r" ? nomeDadoDoLado("r") : f.chave ? nomeDado(f.chave) : "");
const rotuloDaFonte = (f: FonteFone): string => (nomeDaFonte(f) ? `${f.rotulo} (${nomeDaFonte(f)})` : f.rotulo);

function definirFonteFone(f: FonteFone, pre: boolean): void {
  for (const id of f.ids) definirPrePos(id, pre);
}

/**
 * Fone e solo (firmware 1.0.3): modo de solo, limpar todos os solos e o que o fone escuta em cada fonte.
 * PRE = o fone ouve antes do volume (continua ouvindo com o fader baixo); POST = depois do volume.
 */
export function ModalFone({ aoFechar }: { aoFechar: () => void }) {
  const lido = estadoLido.value;
  const travado = !lido || somenteLeitura.value;
  const fontes = fontesFone();
  const modo = modoDoValor(valorDe(ID_MODO_SOLO).value);
  const ligados = fontes.filter((f) => soloDaFonteLigado(valorDe(f.ids[0]!).value));

  const escolherModo = (m: ModoSolo) => definir(ID_MODO_SOLO, valorDoModo(m));
  const limpar = () => {
    definir(ID_LIMPAR_SOLO, 1);
    valorDe(ID_LIMPAR_SOLO).value = 0; // é um comando, não um estado
  };

  return (
    <Modal aberto larga titulo="Fone e solo" aoFechar={aoFechar} acoes={<Botao onClick={aoFechar}>Fechar</Botao>}>
      <section class="cartao fone-modo" aria-labelledby="t-modo-solo">
        <h3 id="t-modo-solo">Modo de solo</h3>
        <div class="abas abas-segmento" role="radiogroup" aria-labelledby="t-modo-solo">
          <button type="button" role="radio" class="aba" aria-checked={modo === "um"} disabled={travado || modo === undefined} onClick={() => escolherModo("um")}>
            Um por vez
            <span class="suave"> · o solo novo apaga o anterior</span>
          </button>
          <button type="button" role="radio" class="aba" aria-checked={modo === "varios"} disabled={travado || modo === undefined} onClick={() => escolherModo("varios")}>
            Vários juntos
            <span class="suave"> · os solos se somam no fone</span>
          </button>
        </div>
        <div class="linha">
          <Botao disabled={travado || ligados.length === 0} onClick={limpar}>
            Limpar todos os solos
          </Botao>
          <span class="suave" role="status">
            {ligados.length === 0 ? "Nenhum solo ligado." : `Solo ligado: ${ligados.map(rotuloDaFonte).join(", ")}.`}
          </span>
        </div>
        <p class="suave">Limpar não mexe no PRE/POST do fone.</p>
      </section>

      <section class="cartao" aria-labelledby="t-fone-fonte">
        <header class="cartao-cabecalho">
          <h3 id="t-fone-fonte">O que o fone escuta em cada solo</h3>
          <span class="suave">
            <strong>PRE</strong> = antes do volume · <strong>POST</strong> = depois do volume
          </span>
        </header>
        <div class="linha" role="group" aria-label="Todas as fontes de uma vez">
          <span class="suave">Todas:</span>
          <Botao disabled={travado} onClick={() => fontes.forEach((f) => definirFonteFone(f, true))}>
            PRE
          </Botao>
          <Botao disabled={travado} onClick={() => fontes.forEach((f) => definirFonteFone(f, false))}>
            POST
          </Botao>
        </div>
        {GRUPOS.map((g) => (
          <div key={g.id}>
            <h4 class="suave">{g.titulo}</h4>
            <div class="fone-grade">
              {fontes
                .filter((f) => f.grupo === g.id)
                .map((f) => {
                  const pre = emPre(f);
                  return (
                    <button
                      key={f.rotulo}
                      type="button"
                      class="botao botao-alternar fone-fonte"
                      aria-pressed={pre === true}
                      aria-label={`${rotuloDaFonte(f)}: ${pre === undefined ? "sem leitura" : pre ? "PRE" : "POST"}`}
                      disabled={travado || pre === undefined}
                      onClick={() => definirFonteFone(f, !pre)}
                    >
                      <RotuloComNome rotulo={f.rotulo} nome={nomeDaFonte(f)} />
                      <strong>{pre === undefined ? "—" : pre ? "PRE" : "POST"}</strong>
                    </button>
                  );
                })}
            </div>
          </div>
        ))}
      </section>
    </Modal>
  );
}
