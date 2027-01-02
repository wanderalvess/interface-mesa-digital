import { NumeroDoCanal } from "../componentes/NumeroDoCanal";
import { useState } from "preact/hooks";
import { Botao } from "../componentes/Botao";
import { CampoTexto } from "../componentes/CampoTexto";
import { Modal } from "../componentes/Modal";
import { alternarCanal, nomePadrao, type Visao } from "../dominio/visoes";
import { nomeDoCanal } from "../estado/mesa";
import { excluirVisao, salvarVisao, visoes } from "../estado/visoes";

/** Cria ou edita uma visão: o nome e quais canais aparecem (na ordem em que são marcados). */
export function EditorDeVisao({ visao, canaisLiberados, aoFechar, aoSalvar }: { visao?: Visao; canaisLiberados: number[]; aoFechar: () => void; aoSalvar: (id: string) => void }) {
  const [nome, setNome] = useState(visao?.nome ?? nomePadrao(visoes.value));
  const [canais, setCanais] = useState<number[]>(visao ? visao.canais.filter((c) => canaisLiberados.includes(c)) : []);
  const salvar = () => aoSalvar(salvarVisao({ id: visao?.id, nome, canais }));
  return (
    <Modal
      aberto
      larga
      titulo={visao ? `Editar a visão "${visao.nome}"` : "Nova visão do mixer"}
      aoFechar={aoFechar}
      acoes={
        <>
          {visao && (
            <Botao
              variante="perigo"
              onClick={() => {
                excluirVisao(visao.id);
                aoFechar();
              }}
            >
              Excluir visão
            </Botao>
          )}
          <Botao variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao variante="primario" disabled={canais.length === 0 || !nome.trim()} onClick={salvar}>
            Salvar visão
          </Botao>
        </>
      }
    >
      <CampoTexto rotulo="Nome da visão (até 24 letras)" value={nome} maxLength={24} onInput={(e) => setNome((e.target as HTMLInputElement).value)} />
      <p class="suave">Toque nos canais que quer ver. Eles aparecem na ordem em que forem marcados. A visão fica só neste aparelho.</p>
      <div class="protecao-grade">
        {canaisLiberados.map((c) => {
          const pos = canais.indexOf(c);
          return (
            <button key={c} type="button" class="botao botao-alternar protecao-canal" aria-pressed={pos >= 0} aria-label={`Canal ${c} ${nomeDoCanal(c)}`} onClick={() => setCanais(alternarCanal(canais, c))}>
              <NumeroDoCanal c={c}>{pos >= 0 && <small class="visao-pos"> · {pos + 1}º</small>}</NumeroDoCanal>
            </button>
          );
        })}
      </div>
    </Modal>
  );
}
