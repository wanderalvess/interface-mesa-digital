import { Botao } from "../../componentes/Botao";
import { Modal } from "../../componentes/Modal";
import { DENSIDADES, MODOS } from "../../dominio/interface";
import { densidade, escolherDensidade, escolherModo, modoConsole } from "../../estado/interface";

/** Como o painel aparece neste aparelho: modo do mixer e tamanho dos elementos. Fica salvo só aqui. */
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
      <p class="suave">A escolha vale só para este aparelho. Para manter a tela acesa, veja as opções do aparelho.</p>
    </Modal>
  );
}
