import { api } from "../../api/rest";
import { Botao } from "../../componentes/Botao";
import { Modal } from "../../componentes/Modal";
import { useCarga } from "../../componentes/useCarga";
import { rotuloPapel } from "../../dominio/perfis";
import { rotuloOperador, seguiveis } from "../../dominio/seguir";
import { seguindo } from "../../estado/espelho";
import { minhaConexao } from "../../estado/mesa";
import { iniciarSeguir, pararSeguir } from "../../estado/seguir";

/** Escolher outro aparelho para acompanhar: a tela dele aparece aqui, só para olhar (nada do que se toca aqui muda a mesa). */
export function ModalSeguir({ aoFechar }: { aoFechar: () => void }) {
  const carga = useCarga(() => api.operadores(), 4000);
  const lista = seguiveis(carga.dados?.operadores ?? [], minhaConexao.value);
  return (
    <Modal aberto titulo="Seguir outro aparelho" aoFechar={aoFechar} acoes={<Botao onClick={aoFechar}>Fechar</Botao>}>
      <p class="suave">Seu aparelho passa a mostrar a mesma tela do escolhido e fica só olhando: não dá para mexer na mesa enquanto segue.</p>
      {seguindo.value && (
        <p>
          Seguindo <strong>{seguindo.value.usuario || "outro aparelho"}</strong>.{" "}
          <Botao
            onClick={() => {
              pararSeguir();
              aoFechar();
            }}
          >
            Parar de seguir
          </Botao>
        </p>
      )}
      {carga.erro && <p class="msg-erro">Não foi possível carregar: {carga.erro}</p>}
      {carga.dados && lista.length === 0 && <p>Nenhum outro aparelho conectado agora.</p>}
      <ul class="lista-usuarios">
        {lista.map((o) => (
          <li key={o.id} class="usuario">
            <span class="ponto-ok" aria-hidden="true" />
            <div class="usuario-info">
              <strong>{rotuloOperador(o)}</strong>
              <small>{`tela: ${o.tela || "—"}`}</small>
            </div>
            <span class="chip-papel">{rotuloPapel(o.papel)}</span>
            <Botao
              variante="primario"
              aria-label={`Seguir ${rotuloOperador(o)}`}
              onClick={() => {
                iniciarSeguir(o.id, rotuloOperador(o));
                aoFechar();
              }}
            >
              Seguir
            </Botao>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
