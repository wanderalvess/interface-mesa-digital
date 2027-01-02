import { useState } from "preact/hooks";
import { api } from "../../api/rest";
import type { UsuarioLista } from "../../api/tipos";
import { Botao } from "../../componentes/Botao";
import { CampoTexto } from "../../componentes/CampoTexto";
import { confirmar } from "../../componentes/Confirmacao";
import { ListaNumerada } from "../../componentes/ListaNumerada";
import { Modal } from "../../componentes/Modal";
import { mensagemDe, useCarga } from "../../componentes/useCarga";
import {
  CAPACIDADES,
  PAPEIS_ESCOLHA,
  TOTAL_AUX,
  TOTAL_CANAIS,
  erroDoIdentificador,
  erroDoPin,
  montarPermissoes,
  permissoesPadraoDoPapel,
  podeExcluirUsuario,
  resumoPermissoes,
  rotuloPapel,
} from "../../dominio/perfis";
import type { Permissoes } from "../../dominio/permissoes";
import { somenteDigitos } from "../../dominio/pin";
import { mostrarAviso } from "../../estado/avisos";
import { usuario as logado } from "../../estado/sessao";
import { nomeDado, canalNaLista, auxNaLista } from "../../estado/mesa";

type Editor = { modo: "criar" } | { modo: "editar"; usuario: UsuarioLista };

function EditorUsuario({ editor, aoFechar, aoSalvar }: { editor: Editor; aoFechar: () => void; aoSalvar: () => void }) {
  const editando = editor.modo === "editar" ? editor.usuario : null;
  const [id, setId] = useState(editando?.id ?? "");
  const [nome, setNome] = useState(editando?.nome ?? "");
  const [senha, setSenha] = useState("");
  const [pin, setPin] = useState("");
  const [papel, setPapel] = useState(editando?.papel ?? "operador");
  const [perms, setPerms] = useState<Permissoes>(editando?.permissoes ?? permissoesPadraoDoPapel("operador"));
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  // Trocar o perfil carrega as permissões de fábrica dele; mexer em qualquer item depois vale como ajuste.
  const trocarPapel = (novo: string) => {
    setPapel(novo);
    setPerms(permissoesPadraoDoPapel(novo));
  };

  const salvar = async (e: Event) => {
    e.preventDefault();
    const idLimpo = id.trim().toLowerCase();
    if (!editando) {
      const eId = erroDoIdentificador(idLimpo);
      if (eId) return setErro(eId);
      if (!senha.trim()) return setErro("A senha é obrigatória para um usuário novo.");
    }
    const ePin = erroDoPin(pin.trim());
    if (ePin) return setErro(ePin);
    setErro("");
    setOcupado(true);
    const corpo = {
      nome: nome.trim() || idLimpo,
      papel,
      permissoes: montarPermissoes(perms, papel),
      ...(senha.trim() ? { senha: senha.trim() } : {}),
      ...(pin.trim() ? { pin: pin.trim() } : {}),
    };
    try {
      if (editando) await api.atualizarUsuario(editando.id, corpo);
      else await api.criarUsuario({ ...corpo, id: idLimpo });
      mostrarAviso(editando ? `Usuário "${corpo.nome}" atualizado.` : `Usuário "${corpo.nome}" criado.`, "sucesso");
      aoSalvar();
    } catch (err) {
      setErro(mensagemDe(err, "Não foi possível salvar o usuário."));
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Modal
      aberto
      titulo={editando ? `Editar usuário: ${editando.nome || editando.id}` : "Novo usuário"}
      aoFechar={aoFechar}
      fecharAoClicarFora={false}
      acoes={
        <>
          <Botao variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao variante="primario" ocupado={ocupado} onClick={salvar}>
            Salvar
          </Botao>
        </>
      }
    >
      <form class="formulario" onSubmit={salvar}>
        <CampoTexto rotulo="Identificador (login)" value={id} disabled={Boolean(editando)} onInput={(e) => setId((e.target as HTMLInputElement).value)} autocomplete="off" />
        <CampoTexto rotulo="Nome" value={nome} onInput={(e) => setNome((e.target as HTMLInputElement).value)} />
        <CampoTexto
          rotulo={editando ? "Nova senha (deixe em branco para manter a atual)" : "Senha"}
          type="password"
          revelavel
          value={senha}
          onInput={(e) => setSenha((e.target as HTMLInputElement).value)}
          autocomplete="new-password"
        />
        <CampoTexto
          rotulo={editando ? "Novo PIN, 4 a 6 números (opcional)" : "PIN rápido, 4 a 6 números (opcional)"}
          value={pin}
          inputMode="numeric"
          maxLength={6}
          onInput={(e) => setPin(somenteDigitos((e.target as HTMLInputElement).value))}
          autocomplete="off"
        />
        <label class="campo-rotulo">
          Perfil{" "}
          <select class="seletor" value={papel} onChange={(e) => trocarPapel((e.target as HTMLSelectElement).value)}>
            {PAPEIS_ESCOLHA.map((p) => (
              <option key={p} value={p}>
                {rotuloPapel(p)}
              </option>
            ))}
            {!PAPEIS_ESCOLHA.includes(papel as (typeof PAPEIS_ESCOLHA)[number]) && <option value={papel}>{rotuloPapel(papel)}</option>}
          </select>
        </label>
        <ListaNumerada key={`c-${papel}`} titulo="Canais:" total={TOTAL_CANAIS} rotuloItem="Canal" nomeDe={(n) => nomeDado(String(n))} valor={perms.canais} aoMudar={(v) => setPerms({ ...perms, canais: v })} />
        <ListaNumerada key={`r-${papel}`} titulo="Retornos (AUX):" total={TOTAL_AUX} rotuloItem="Retorno" nomeDe={(n) => nomeDado(`aux${n}`)} valor={perms.retornos} aoMudar={(v) => setPerms({ ...perms, retornos: v })} />
        <div class="capacidades">
          {CAPACIDADES.map(([k, rotulo]) => (
            <label key={k} class="capacidade">
              <input type="checkbox" checked={perms[k] === true} onChange={(e) => setPerms({ ...perms, [k]: (e.target as HTMLInputElement).checked })} />
              <span>{rotulo}</span>
            </label>
          ))}
        </div>
        {erro && (
          <p class="msg-erro" role="alert">
            {erro}
          </p>
        )}
      </form>
    </Modal>
  );
}

/** O administrador redefine a senha e/ou o PIN de outra pessoa (a própria pessoa não troca). */
export function RedefinirSenha({ alvo, aoFechar, aoSalvar }: { alvo: UsuarioLista; aoFechar: () => void; aoSalvar: () => void }) {
  const [senha, setSenha] = useState("");
  const [pin, setPin] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const enviar = async (e: Event) => {
    e.preventDefault();
    if (!senha.trim() && !pin.trim()) return setErro("Digite ao menos uma nova senha ou um novo PIN.");
    const ePin = erroDoPin(pin.trim());
    if (ePin) return setErro(ePin);
    setErro("");
    setOcupado(true);
    try {
      await api.redefinirSenha(alvo.id, senha.trim() || null, pin.trim() || null);
      mostrarAviso("Credenciais atualizadas.", "sucesso");
      aoSalvar();
    } catch (err) {
      setErro(mensagemDe(err, "Não foi possível redefinir."));
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Modal
      aberto
      titulo="Redefinir senha ou PIN"
      aoFechar={aoFechar}
      fecharAoClicarFora={false}
      acoes={
        <>
          <Botao variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao variante="primario" ocupado={ocupado} onClick={enviar}>
            Redefinir
          </Botao>
        </>
      }
    >
      <form class="formulario" onSubmit={enviar}>
        <p class="suave">
          Informe uma nova senha e/ou PIN para <strong>@{alvo.id}</strong>. A pessoa passa a entrar com o que você digitar aqui.
        </p>
        <CampoTexto rotulo="Nova senha" type="password" revelavel value={senha} onInput={(e) => setSenha((e.target as HTMLInputElement).value)} autocomplete="new-password" />
        <CampoTexto rotulo="Novo PIN (4 a 6 números)" value={pin} inputMode="numeric" maxLength={6} onInput={(e) => setPin(somenteDigitos((e.target as HTMLInputElement).value))} autocomplete="off" />
        {erro && (
          <p class="msg-erro" role="alert">
            {erro}
          </p>
        )}
      </form>
    </Modal>
  );
}

export function ModalUsuarios({ aoFechar }: { aoFechar: () => void }) {
  const carga = useCarga(() => api.usuarios());
  const [editor, setEditor] = useState<Editor | null>(null);
  const [redefinir, setRedefinir] = useState<UsuarioLista | null>(null);
  const lista = carga.dados?.usuarios ?? [];

  const excluir = async (u: UsuarioLista) => {
    const ok = await confirmar({
      titulo: "Excluir usuário",
      texto: `Tem certeza que deseja excluir o usuário "${u.nome || u.id}"? Esta ação não pode ser desfeita.`,
      confirmar: "Excluir",
      perigo: true,
    });
    if (!ok) return;
    try {
      await api.excluirUsuario(u.id);
      mostrarAviso(`Usuário "${u.nome || u.id}" excluído.`, "sucesso");
      carga.recarregar();
    } catch (e) {
      mostrarAviso(mensagemDe(e, "Não foi possível excluir."), "erro");
    }
  };

  return (
    <>
      <Modal
        aberto
        titulo="Usuários e permissões"
        aoFechar={aoFechar}
        acoes={
          <>
            <Botao variante="fantasma" onClick={aoFechar}>
              Fechar
            </Botao>
            <Botao variante="primario" onClick={() => setEditor({ modo: "criar" })}>
              Novo usuário
            </Botao>
          </>
        }
      >
        {carga.carregando && <p class="suave">Carregando usuários…</p>}
        {carga.erro && <p class="msg-erro">{carga.erro}</p>}
        {!carga.carregando && !carga.erro && lista.length === 0 && <p class="suave">Nenhum usuário cadastrado.</p>}
        <ul class="lista-usuarios">
          {lista.map((u) => (
            <li key={u.id} class={`usuario${logado.value?.id === u.id ? " usuario-logado" : ""}`}>
              <div class="usuario-avatar" aria-hidden="true">
                {(u.nome || u.id).charAt(0).toUpperCase()}
              </div>
              <div class="usuario-info">
                <div>
                  <strong>{u.nome || u.id}</strong> <span class="suave">@{u.id}</span> <span class="chip-papel">{rotuloPapel(u.papel)}</span>
                </div>
                <small>{resumoPermissoes(u.papel, u.permissoes ?? {}, canalNaLista, auxNaLista)}</small>
              </div>
              <div class="usuario-acoes">
                <Botao aria-label={`Editar ${u.nome || u.id}`} onClick={() => setEditor({ modo: "editar", usuario: u })}>
                  Editar
                </Botao>
                <Botao aria-label={`Redefinir senha ou PIN de ${u.nome || u.id}`} onClick={() => setRedefinir(u)}>
                  Senha / PIN
                </Botao>
                {podeExcluirUsuario(lista, u) && (
                  <Botao variante="perigo" aria-label={`Excluir ${u.nome || u.id}`} onClick={() => void excluir(u)}>
                    Excluir
                  </Botao>
                )}
              </div>
            </li>
          ))}
        </ul>
      </Modal>
      {editor && (
        <EditorUsuario
          editor={editor}
          aoFechar={() => setEditor(null)}
          aoSalvar={() => {
            setEditor(null);
            carga.recarregar();
          }}
        />
      )}
      {redefinir && (
        <RedefinirSenha
          alvo={redefinir}
          aoFechar={() => setRedefinir(null)}
          aoSalvar={() => {
            setRedefinir(null);
            carga.recarregar();
          }}
        />
      )}
    </>
  );
}
