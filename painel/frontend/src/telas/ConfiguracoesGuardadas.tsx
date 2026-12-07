import { useRef, useState } from "preact/hooks";
import { Botao } from "../componentes/Botao";
import { CampoTexto } from "../componentes/CampoTexto";
import { confirmar } from "../componentes/Confirmacao";
import { mostrarAviso } from "../estado/avisos";
import { aplicar, apagar, contarMudancas, deArquivo, guardar, listar, paraArquivo, tirarFoto, type Instantaneo } from "../estado/instantaneos";
import { estadoLido } from "../estado/mesa";

function quando(t: number): string {
  return new Date(t).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

/** Guardar tudo o que está na mesa agora, repor depois e levar para outro aparelho (arquivo). */
export function ConfiguracoesGuardadas() {
  const [lista, setLista] = useState<Instantaneo[]>(listar);
  const [nome, setNome] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [anterior, setAnterior] = useState<Instantaneo | null>(null);
  const arquivo = useRef<HTMLInputElement>(null);
  const lido = estadoLido.value;
  const erro = (e: unknown) => mostrarAviso(e instanceof Error ? e.message : "Não foi possível.", "erro", 6000);

  const guardarAgora = () => {
    try {
      guardar(tirarFoto(nome));
      setNome("");
      setLista(listar());
      mostrarAviso("Configuração guardada neste aparelho.", "sucesso");
    } catch (e) {
      erro(e);
    }
  };

  const repor = async (i: Instantaneo) => {
    const n = contarMudancas(i);
    const ok = await confirmar({
      titulo: `Repor "${i.nome}"?`,
      texto: n === 0 ? "A mesa já está igual a esta configuração." : `Vai mudar ${n} valores na mesa (faders, mutes, EQ, dinâmica, envios). O som muda na hora: faça com os amplificadores desligados ou em passagem de som. 48 V, Hi-Z e roteamento nunca são mexidos. Dá para desfazer logo depois.`,
      confirmar: "Repor",
    });
    if (!ok || n === 0) return;
    setOcupado(true);
    try {
      const r = await aplicar(i);
      setAnterior(r.anterior);
      mostrarAviso(`${r.escritos} valores repostos.`, "sucesso");
    } catch (e) {
      erro(e);
    } finally {
      setOcupado(false);
    }
  };

  const desfazer = async () => {
    if (!anterior) return;
    setOcupado(true);
    try {
      await aplicar(anterior);
      setAnterior(null);
      mostrarAviso("Voltou ao que estava antes.", "sucesso");
    } catch (e) {
      erro(e);
    } finally {
      setOcupado(false);
    }
  };

  const exportar = (i: Instantaneo) => {
    const url = URL.createObjectURL(new Blob([paraArquivo(i)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `mesa-${i.nome.replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "config"}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const importar = async (e: Event) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    (e.target as HTMLInputElement).value = "";
    if (!f) return;
    try {
      guardar(deArquivo(await f.text()));
      setLista(listar());
      mostrarAviso("Configuração importada.", "sucesso");
    } catch (err) {
      erro(err);
    }
  };

  return (
    <section class="cartao" aria-labelledby="titulo-guardadas">
      <h2 id="titulo-guardadas">Configurações guardadas</h2>
      <p class="suave">Guarda uma foto de tudo o que está na mesa agora (faders, mutes, EQ, dinâmica, envios, GEQ) para repor depois, por exemplo no próximo culto. Também dá para levar para outro aparelho em arquivo. Não inclui 48 V, Hi-Z nem roteamento.</p>
      <form
        class="linha"
        onSubmit={(e) => {
          e.preventDefault();
          guardarAgora();
        }}
      >
        <CampoTexto rotulo="Nome (ex.: Culto de domingo)" value={nome} maxLength={40} onInput={(e) => setNome((e.target as HTMLInputElement).value)} />
        <Botao variante="primario" disabled={!lido || !nome.trim()} onClick={guardarAgora}>
          Guardar o que está na mesa
        </Botao>
        <Botao onClick={() => arquivo.current?.click()}>Importar arquivo</Botao>
        <input ref={arquivo} type="file" accept="application/json,.json" hidden onChange={(e) => void importar(e)} />
      </form>
      {anterior && (
        <p>
          <Botao disabled={ocupado} onClick={() => void desfazer()}>
            Desfazer a última reposição
          </Botao>
        </p>
      )}
      {lista.length === 0 ? (
        <p class="vazio">Nenhuma configuração guardada ainda.</p>
      ) : (
        <ul class="lista-simples">
          {lista.map((i) => (
            <li key={i.id} class="linha">
              <span>
                <strong>{i.nome}</strong> <small class="suave">{quando(i.criado)}</small>
              </span>
              <Botao disabled={!lido || ocupado} onClick={() => void repor(i)}>
                Repor
              </Botao>
              <Botao onClick={() => exportar(i)}>Exportar</Botao>
              <Botao
                variante="fantasma"
                onClick={() => {
                  apagar(i.id);
                  setLista(listar());
                }}
              >
                Apagar
              </Botao>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
