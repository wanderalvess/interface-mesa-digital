import { useState } from "preact/hooks";
import { alteracoesParaCsv, filtrarAlteracoes, nomeDoArquivoCsv, pessoasDe, type Alteracao } from "../dominio/alteracoes";
import { mostrarAviso } from "../estado/avisos";
import { Botao } from "./Botao";
import { entregarArquivo } from "./entregarArquivo";

const POR_PAGINA = 30;

const quando = (t: number): string =>
  new Date(t).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/** Entrega o CSV: compartilhar (celular e app) quando o aparelho oferece, senão baixar o arquivo. */
async function exportar(lista: Alteracao[]): Promise<void> {
  const nome = nomeDoArquivoCsv();
  const r = await entregarArquivo(nome, alteracoesParaCsv(lista), "text/csv");
  if (r === "baixado") mostrarAviso(`Arquivo ${nome} salvo.`, "sucesso");
  else if (r === "falhou") mostrarAviso("Não foi possível exportar o registro.", "erro");
}

/** Lista do registro de alterações com filtro por pessoa e por dia e exportação. `registros` do mais novo para o mais antigo. */
export function ListaAlteracoes({ registros, acoes }: { registros: Alteracao[]; acoes?: preact.ComponentChildren }) {
  const [quem, setQuem] = useState("");
  const [dia, setDia] = useState("");
  const [tudo, setTudo] = useState(false);
  const pessoas = pessoasDe(registros);
  const filtrados = filtrarAlteracoes(registros, quem, dia);
  const visiveis = tudo ? filtrados : filtrados.slice(0, POR_PAGINA);
  const filtrando = quem !== "" || dia !== "";
  return (
    <>
      <div class="registro-filtros">
        <label>
          <span>Quem</span>
          <select class="seletor" value={quem} onChange={(e) => setQuem((e.currentTarget as HTMLSelectElement).value)}>
            <option value="">Todos</option>
            {pessoas.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
        <label>
          <span>Dia</span>
          <input class="entrada-texto" type="date" value={dia} onInput={(e) => setDia((e.currentTarget as HTMLInputElement).value)} />
        </label>
        {filtrando && <Botao variante="fantasma" onClick={() => { setQuem(""); setDia(""); }}>Limpar filtro</Botao>}
      </div>
      {visiveis.length === 0 ? (
        <p class="suave">{filtrando ? "Nenhuma alteração com este filtro." : "Ainda não há alterações registradas."}</p>
      ) : (
        <ul class="registro-lista" aria-label="Alterações registradas">
          {visiveis.map((r, i) => (
            <li key={`${r.t}-${i}`}>
              <span class="registro-quando">{quando(r.t)}</span>
              <strong>{r.quem}</strong>
              <span>{r.acao}</span>
            </li>
          ))}
        </ul>
      )}
      <div class="perfil-acoes">
        {filtrados.length > POR_PAGINA && (
          <Botao onClick={() => setTudo(!tudo)}>{tudo ? "Mostrar só as últimas" : `Mostrar tudo (${filtrados.length})`}</Botao>
        )}
        <Botao disabled={filtrados.length === 0} onClick={() => void exportar(filtrados)}>
          {filtrando ? `Exportar o que está na lista (${filtrados.length})` : "Exportar"}
        </Botao>
        {acoes}
      </div>
    </>
  );
}
