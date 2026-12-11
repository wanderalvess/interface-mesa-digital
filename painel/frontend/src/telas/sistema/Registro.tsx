import { useEffect, useState } from "preact/hooks";
import { api } from "../../api/rest";
import { Botao } from "../../componentes/Botao";
import { confirmar } from "../../componentes/Confirmacao";
import { ListaAlteracoes } from "../../componentes/ListaAlteracoes";
import { Modal } from "../../componentes/Modal";
import { mensagemDe } from "../../componentes/useCarga";
import type { Alteracao } from "../../dominio/alteracoes";
import { mostrarAviso } from "../../estado/avisos";

/** Registro de alterações do painel do PC: quem mexeu em quê e quando. Só administrador. */
export function ModalRegistro({ aoFechar }: { aoFechar: () => void }) {
  const [registros, setRegistros] = useState<Alteracao[] | null>(null);
  const [limite, setLimite] = useState(0);
  const [erro, setErro] = useState("");

  const carregar = async () => {
    setErro("");
    try {
      const r = await api.auditoria();
      setRegistros(r.registros.map((x) => ({ t: x.t * 1000, quem: x.quem, acao: x.acao })));
      setLimite(r.limite);
    } catch (e) {
      setErro(mensagemDe(e, "Não foi possível ler o registro."));
    }
  };
  useEffect(() => void carregar(), []);

  const limpar = async () => {
    if (!(await confirmar({ titulo: "Limpar o registro?", texto: "Todas as linhas serão apagadas. Não dá para desfazer.", confirmar: "Limpar", perigo: true }))) return;
    try {
      await api.limparAuditoria();
      mostrarAviso("Registro limpo.", "sucesso");
      await carregar();
    } catch (e) {
      setErro(mensagemDe(e, "Não foi possível limpar o registro."));
    }
  };

  return (
    <Modal aberto titulo="Registro de alterações" aoFechar={aoFechar} acoes={<Botao variante="primario" onClick={aoFechar}>Fechar</Botao>}>
      <p class="suave">
        Volume, mute, 48 V, envios, grupos, cenas, macros e quem entrou no painel. Mexidas seguidas no mesmo controle viram uma linha só.
        Fica só neste computador{limite ? ` (guarda as últimas ${limite})` : ""}; senhas e PINs nunca entram aqui.
      </p>
      {erro && <p class="msg-erro" role="alert">{erro}</p>}
      {registros === null && !erro && <p class="suave">Lendo o registro…</p>}
      {registros !== null && (
        <ListaAlteracoes
          registros={registros}
          acoes={
            <>
              <Botao onClick={() => void carregar()}>Atualizar</Botao>
              <Botao variante="perigo" disabled={registros.length === 0} onClick={() => void limpar()}>Limpar registro</Botao>
            </>
          }
        />
      )}
    </Modal>
  );
}
