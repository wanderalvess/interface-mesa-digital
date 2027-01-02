import { useState } from "preact/hooks";
import { api } from "../../api/rest";
import { Botao } from "../../componentes/Botao";
import { confirmar } from "../../componentes/Confirmacao";
import { ListaNumerada } from "../../componentes/ListaNumerada";
import { Modal } from "../../componentes/Modal";
import { mensagemDe, useCarga } from "../../componentes/useCarga";
import { CAPACIDADES, TEXTO_PERFIL, TOTAL_AUX, TOTAL_CANAIS, descreverPermissoes } from "../../dominio/perfis";
import type { Permissoes } from "../../dominio/permissoes";
import { irPara, telaInicial } from "../../estado/roteador";
import { verComoPerfil } from "../../estado/sessao";
import { nomeDado, canalNaLista, auxNaLista } from "../../estado/mesa";

function EditorPerfil({ papel, inicial, aoRestaurar }: { papel: string; inicial: Permissoes; aoRestaurar: () => void }) {
  const [perms, setPerms] = useState<Permissoes>(inicial);
  const [msg, setMsg] = useState<{ texto: string; erro: boolean } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const salvar = async () => {
    setOcupado(true);
    try {
      const corpo = { ...perms };
      delete corpo.admin; // o servidor não aceita mexer em "admin" por aqui
      await api.salvarPerfil(papel, corpo);
      setMsg({ texto: "Salvo. Quem já está conectado recebe a mudança na hora; as telas se ajustam ao recarregar.", erro: false });
    } catch (e) {
      setMsg({ texto: mensagemDe(e, "Não foi possível salvar."), erro: true });
    } finally {
      setOcupado(false);
    }
  };

  const restaurar = async () => {
    const ok = await confirmar({
      titulo: "Restaurar padrão",
      texto: "Voltar este perfil ao padrão de fábrica? As mudanças que você fez nele serão perdidas.",
      confirmar: "Restaurar",
    });
    if (!ok) return;
    try {
      await api.restaurarPerfil(papel);
      aoRestaurar();
    } catch (e) {
      setMsg({ texto: mensagemDe(e, "Não foi possível restaurar."), erro: true });
    }
  };

  return (
    <div class="formulario">
      <p class="suave">Marque o que este perfil pode fazer. O que ficar desmarcado nem aparece na tela da pessoa.</p>
      <ListaNumerada titulo="Canais:" total={TOTAL_CANAIS} rotuloItem="Canal" nomeDe={(n) => nomeDado(String(n))} valor={perms.canais} aoMudar={(v) => setPerms({ ...perms, canais: v })} />
      <ListaNumerada titulo="Retornos (AUX):" total={TOTAL_AUX} rotuloItem="Retorno" nomeDe={(n) => nomeDado(`aux${n}`)} valor={perms.retornos} aoMudar={(v) => setPerms({ ...perms, retornos: v })} />
      <div class="capacidades">
        {CAPACIDADES.map(([k, rotulo]) => (
          <label key={k} class="capacidade">
            <input type="checkbox" checked={perms[k] === true} onChange={(e) => setPerms({ ...perms, [k]: (e.target as HTMLInputElement).checked })} />
            <span>{rotulo}</span>
          </label>
        ))}
      </div>
      <div class="linha">
        <Botao variante="primario" ocupado={ocupado} onClick={() => void salvar()}>
          Salvar
        </Botao>
        <Botao onClick={() => void restaurar()}>Restaurar padrão</Botao>
        {msg && (
          <span role="status" class={msg.erro ? "msg-erro" : "suave"}>
            {msg.texto}
          </span>
        )}
      </div>
    </div>
  );
}

export function ModalPerfis({ aoFechar }: { aoFechar: () => void }) {
  const carga = useCarga(() => api.perfis());
  // Depois de "Restaurar padrão" os editores precisam ser refeitos com os valores novos.
  const [versao, setVersao] = useState(0);
  const perfis = carga.dados?.perfis ?? {};

  const ver = (papel: string, nome: string, perms: Permissoes) => {
    verComoPerfil(papel, nome, perms);
    irPara(telaInicial());
    aoFechar();
  };

  return (
    <Modal aberto titulo="Perfis de acesso" aoFechar={aoFechar} acoes={<Botao onClick={aoFechar}>Fechar</Botao>}>
      {carga.carregando && <p class="suave">Carregando…</p>}
      {carga.erro && <p class="msg-erro">Não foi possível carregar: {carga.erro}</p>}
      <div class="lista-perfis">
        {Object.entries(perfis).map(([papel, perms]) => {
          const [nome, desc] = TEXTO_PERFIL[papel] ?? [papel, ""];
          return (
            <section key={`${papel}-${versao}`} class="cartao perfil">
              <header class="perfil-cabecalho">
                <div>
                  <strong>{nome}</strong>
                  <br />
                  <small class="suave">{desc}</small>
                </div>
                <Botao onClick={() => ver(papel, nome, perms)}>Ver como este perfil</Botao>
              </header>
              {papel === "admin" ? (
                <ul class="perfil-permissoes">
                  {descreverPermissoes(perms, canalNaLista, auxNaLista).map(([rot, pode, nota]) => (
                    <li key={rot} class={pode ? "pode" : "nao-pode"}>
                      {pode ? "Pode" : "Não pode"}: {rot}
                      {nota && pode ? ` (${nota})` : ""}
                    </li>
                  ))}
                </ul>
              ) : (
                <EditorPerfil
                  papel={papel}
                  inicial={perms}
                  aoRestaurar={() => {
                    carga.recarregar();
                    setVersao((v) => v + 1);
                  }}
                />
              )}
            </section>
          );
        })}
      </div>
    </Modal>
  );
}
