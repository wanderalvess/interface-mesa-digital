// Nome de um DCA ou grupo de mute. A mesa não guarda nomes: fica no painel (ou neste aparelho, no app direto).
import { useState } from "preact/hooks";
import { renomearGrupo } from "../estado/controlador";
import { mostrarAviso } from "../estado/avisos";
import { nomes } from "../estado/mesa";
import { Botao } from "./Botao";
import { CampoTexto } from "./CampoTexto";
import { Modal } from "./Modal";
import { mensagemDe } from "./useCarga";

export function RenomearGrupo({ tipo, k, aoFechar }: { tipo: "dca" | "mute"; k: number; aoFechar: () => void }) {
  const [nome, setNome] = useState(nomes.peek()[`${tipo}${k}`] ?? "");
  const [ocupado, setOcupado] = useState(false);
  const grupo = tipo === "dca" ? `DCA ${k}` : `grupo de mute ${k}`;

  const salvar = async (e?: Event) => {
    e?.preventDefault();
    setOcupado(true);
    try {
      await renomearGrupo(tipo, k, nome.trim());
      mostrarAviso(nome.trim() ? `O ${grupo} agora se chama "${nome.trim()}".` : `O ${grupo} voltou ao nome padrão.`, "sucesso");
      aoFechar();
    } catch (err) {
      mostrarAviso(mensagemDe(err, "Não foi possível renomear o grupo."), "erro", 6000);
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Modal
      aberto
      titulo={`Nome do ${grupo}`}
      aoFechar={aoFechar}
      acoes={
        <>
          <Botao variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao variante="primario" ocupado={ocupado} onClick={() => void salvar()}>
            Salvar nome
          </Botao>
        </>
      }
    >
      <form onSubmit={(e) => void salvar(e)}>
        <CampoTexto rotulo="Nome" value={nome} maxLength={30} placeholder="ex.: Vozes (vazio volta ao padrão)" onInput={(e) => setNome((e.target as HTMLInputElement).value)} />
      </form>
    </Modal>
  );
}
