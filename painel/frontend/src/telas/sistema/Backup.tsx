import { useRef, useState } from "preact/hooks";
import { api, baixarArquivo } from "../../api/rest";
import { Botao } from "../../componentes/Botao";
import { confirmar } from "../../componentes/Confirmacao";
import { Modal } from "../../componentes/Modal";
import { mensagemDe } from "../../componentes/useCarga";
import {
  dataDoBackup, escolhasIniciais, paraConsulta, resumoDeApagados, resumoRestaurado,
  type Escolha, type ModoRestauracao, type PreviaBackup,
} from "../../dominio/backup";
import { mostrarAviso } from "../../estado/avisos";

/** Backup completo: exporta tudo em um arquivo e restaura escolhendo o quê e como. Só administrador. */
export function ModalBackup({ aoFechar }: { aoFechar: () => void }) {
  const campoArquivo = useRef<HTMLInputElement>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [previa, setPrevia] = useState<PreviaBackup | null>(null);
  const [escolhas, setEscolhas] = useState<Record<string, Escolha>>({});
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");

  const exportar = async () => {
    setOcupado(true);
    setErro("");
    try {
      const { blob, nome } = await baixarArquivo("/api/backup/exportar");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = nome;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      mostrarAviso("Backup salvo. Guarde o arquivo num lugar seguro.", "sucesso");
    } catch (e) {
      setErro(mensagemDe(e, "Não foi possível gerar o backup."));
    } finally {
      setOcupado(false);
    }
  };

  const abrir = async (f: File | null) => {
    setPrevia(null);
    setErro("");
    setArquivo(f);
    if (!f) return;
    setOcupado(true);
    try {
      const p = await api.backupPrevia(f);
      setPrevia(p);
      setEscolhas(escolhasIniciais(p));
    } catch (e) {
      setErro(mensagemDe(e, "Não foi possível ler este arquivo."));
    } finally {
      setOcupado(false);
    }
  };

  const mudar = (id: string, parcial: Partial<Escolha>) =>
    setEscolhas((atual) => ({ ...atual, [id]: { marcado: false, modo: "somar", ...atual[id], ...parcial } }));

  const restaurar = async () => {
    if (!previa || !arquivo) return;
    const itens = paraConsulta(previa, escolhas);
    if (!itens) {
      setErro("Marque pelo menos um item para restaurar.");
      return;
    }
    const apagar = resumoDeApagados(previa, escolhas);
    if (apagar.itens > 0) {
      const ok = await confirmar({
        titulo: "Substituir o que existe hoje?",
        texto: `${apagar.itens === 1 ? "Um item marcado como" : `${apagar.itens} itens marcados como`} “Substituir” vai apagar o que não estiver no arquivo (hoje: ${apagar.existentes} no painel). Isso não tem volta.`,
        confirmar: "Substituir",
        perigo: true,
      });
      if (!ok) return;
    }
    setOcupado(true);
    setErro("");
    try {
      const r = await api.backupRestaurar(arquivo, itens);
      const rotulos = Object.fromEntries(previa.itens.map((i) => [i.id, i.rotulo]));
      mostrarAviso(`Backup restaurado. ${resumoRestaurado(r.restaurados, rotulos)}`, "sucesso", 6000);
      setTimeout(() => window.location.reload(), 1500); // nomes e perfis passam a valer em todas as telas
    } catch (e) {
      setErro(mensagemDe(e, "Não foi possível restaurar o backup."));
      setOcupado(false);
    }
  };

  const data = previa ? dataDoBackup(previa.criado_em) : "";
  return (
    <Modal
      aberto
      titulo="Backup e restauração"
      aoFechar={aoFechar}
      acoes={
        <>
          <Botao variante="fantasma" onClick={aoFechar}>
            Fechar
          </Botao>
          {previa && (
            <Botao variante="primario" ocupado={ocupado} onClick={() => void restaurar()}>
              Restaurar o que marquei
            </Botao>
          )}
        </>
      }
    >
      <section aria-labelledby="backup-exportar">
        <h3 id="backup-exportar">Guardar tudo em um arquivo</h3>
        <p class="suave">Cenas, presets, nomes de canais e perfis de acesso. Não leva PIN, senhas nem usuários, então dá para mandar por WhatsApp.</p>
        <Botao variante="primario" ocupado={ocupado} onClick={() => void exportar()}>
          Exportar backup
        </Botao>
      </section>

      <section aria-labelledby="backup-restaurar">
        <h3 id="backup-restaurar">Restaurar de um arquivo</h3>
        <p class="suave">Escolha o arquivo e confira o que há nele antes de gravar. Nada muda até você apertar “Restaurar”.</p>
        <input
          ref={campoArquivo}
          type="file"
          accept=".zip,application/zip"
          aria-label="Escolher arquivo de backup"
          disabled={ocupado}
          onChange={(e) => void abrir((e.currentTarget as HTMLInputElement).files?.[0] ?? null)}
        />
        {erro && (
          <p class="msg-erro" role="alert">
            {erro}
          </p>
        )}
        {previa && (
          <>
            <p class="suave">{data ? `Backup de ${data}.` : "Backup sem data."} {previa.versao_painel && `Feito no painel ${previa.versao_painel}.`}</p>
            <ul class="lista-usuarios">
              {previa.itens.map((i) => {
                const e = escolhas[i.id] ?? { marcado: false, modo: "somar" as ModoRestauracao };
                const ruim = i.erros.length > 0;
                return (
                  <li key={i.id} class="usuario">
                    <label class="usuario-info">
                      <span class="linha">
                        <input
                          type="checkbox"
                          checked={e.marcado && !ruim}
                          disabled={ruim || i.no_arquivo === 0 || ocupado}
                          onChange={(ev) => mudar(i.id, { marcado: (ev.currentTarget as HTMLInputElement).checked })}
                        />
                        <strong>{i.rotulo}</strong>
                      </span>
                      <small>{`${i.no_arquivo} no arquivo · ${i.no_painel} no painel agora`}</small>
                      <small>{i.descricao}</small>
                      {ruim && <small class="msg-erro">{i.erros[0]}</small>}
                    </label>
                    <select
                      aria-label={`Como restaurar ${i.rotulo}`}
                      value={e.modo}
                      disabled={ruim || !e.marcado || ocupado}
                      onChange={(ev) => mudar(i.id, { modo: (ev.currentTarget as HTMLSelectElement).value as ModoRestauracao })}
                    >
                      <option value="somar">Somar (mantém o que já existe)</option>
                      <option value="substituir">Substituir (apaga o resto)</option>
                    </select>
                  </li>
                );
              })}
            </ul>
            <p class="suave">Fica de fora, sempre: {previa.fora}.</p>
          </>
        )}
      </section>
    </Modal>
  );
}
