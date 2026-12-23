import { Botao } from "../../componentes/Botao";
import { Modal } from "../../componentes/Modal";
import { DENSIDADES, MODOS } from "../../dominio/interface";
import { densidade, escolherDensidade, escolherModo, escolherTravarMutado, modoConsole, travarMutado } from "../../estado/interface";

/** Como o painel aparece neste aparelho: modo do mixer, tamanho dos elementos e trava do volume do canal mutado. Fica salvo só aqui. */
export function ModalInterface({ aoFechar }: { aoFechar: () => void }) {
  return (
    <Modal aberto titulo="Aparência do mixer" aoFechar={aoFechar} acoes={<Botao onClick={aoFechar}>Fechar</Botao>}>
      <fieldset class="copia-grupo">
        <legend>Modo do mixer</legend>
        {MODOS.map((m) => (
          <label key={m.id} class="copia-opcao">
            <input type="radio" name="modo-console" checked={modoConsole.value === m.id} onChange={() => escolherModo(m.id)} />
            <span>
              <strong>{m.rotulo}</strong> <span class="suave">{m.dica}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <fieldset class="copia-grupo">
        <legend>Tamanho dos elementos</legend>
        {DENSIDADES.map((d) => (
          <label key={d.id} class="copia-opcao">
            <input type="radio" name="densidade" checked={densidade.value === d.id} onChange={() => escolherDensidade(d.id)} />
            <span>
              <strong>{d.rotulo}</strong> <span class="suave">{d.dica}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <fieldset class="copia-grupo">
        <legend>Proteção</legend>
        <label class="copia-opcao">
          <input type="checkbox" checked={travarMutado.value} onChange={(e) => escolherTravarMutado((e.target as HTMLInputElement).checked)} />
          <span>
            <strong>Travar o volume do canal mutado</strong>{" "}
            <span class="suave">O volume fica apagado e não mexe enquanto o canal estiver mutado. Abriu o canal, volta ao normal.</span>
          </span>
        </label>
      </fieldset>
      <p class="suave">A escolha vale só para este aparelho. Para manter a tela acesa, veja as opções do aparelho.</p>
    </Modal>
  );
}
