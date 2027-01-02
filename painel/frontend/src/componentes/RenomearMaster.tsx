// Nomes da saída principal (Master) e de cada lado dela. A mesa não guarda nomes: ficam no painel (ou neste aparelho, no app direto).
import { useState } from "preact/hooks";
import { renomearMaster } from "../estado/controlador";
import { mostrarAviso } from "../estado/avisos";
import { nomes } from "../estado/mesa";
import { Botao } from "./Botao";
import { CampoTexto } from "./CampoTexto";
import { Modal } from "./Modal";
import { mensagemDe } from "./useCarga";

const CAMPOS = [
  { chave: "master", rotulo: "Nome da saída", exemplo: "ex.: Nave (vazio volta a Master)" },
  { chave: "master_l", rotulo: "Nome do lado L", exemplo: "ex.: Caixas (opcional)" },
  { chave: "master_r", rotulo: "Nome do lado R", exemplo: "ex.: Transmissão (opcional)" },
] as const;

export function RenomearMaster({ aoFechar }: { aoFechar: () => void }) {
  const [valores, setValores] = useState(() => {
    const n = nomes.peek();
    return { master: n.master ?? "", master_l: n.master_l ?? "", master_r: n.master_r ?? "" };
  });
  const [ocupado, setOcupado] = useState(false);

  const salvar = async (e?: Event) => {
    e?.preventDefault();
    setOcupado(true);
    try {
      await renomearMaster({ master: valores.master.trim(), master_l: valores.master_l.trim(), master_r: valores.master_r.trim() });
      mostrarAviso("Nomes da saída guardados.", "sucesso");
      aoFechar();
    } catch (err) {
      mostrarAviso(mensagemDe(err, "Não foi possível renomear a saída."), "erro", 6000);
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Modal
      aberto
      titulo="Nomes da saída (Master)"
      aoFechar={aoFechar}
      acoes={
        <>
          <Botao variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao variante="primario" ocupado={ocupado} onClick={() => void salvar()}>
            Salvar nomes
          </Botao>
        </>
      }
    >
      <form class="formulario" onSubmit={(e) => void salvar(e)}>
        {CAMPOS.map((c) => (
          <CampoTexto
            key={c.chave}
            rotulo={c.rotulo}
            value={valores[c.chave]}
            maxLength={30}
            placeholder={c.exemplo}
            onInput={(e) => {
              const v = (e.target as HTMLInputElement).value;
              setValores((a) => ({ ...a, [c.chave]: v }));
            }}
          />
        ))}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
