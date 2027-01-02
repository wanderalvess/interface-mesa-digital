import { useState } from "preact/hooks";
import type { Lista } from "../dominio/permissoes";
import { listaParaMarcados, normalizarLista } from "../dominio/perfis";

type Modo = "todos" | "nenhum" | "alguns";

interface Props {
  titulo: string;
  total: number;
  /** "Canal" → botões "Canal 3" para leitor de tela. */
  rotuloItem: string;
  /** Nome dado ao item ("" = sem nome): aparece embaixo do número. */
  nomeDe?: (n: number) => string;
  valor: Lista | undefined;
  aoMudar: (v: Lista) => void;
}

function modoDe(v: Lista | undefined): Modo {
  if (v === "*") return "todos";
  return Array.isArray(v) && v.length > 0 ? "alguns" : "nenhum";
}

/** Escolhe "todos", "nenhum" ou "só alguns" de uma lista numerada (canais 1–24, retornos 1–8). */
export function ListaNumerada({ titulo, total, rotuloItem, nomeDe = () => "", valor, aoMudar }: Props) {
  const [modo, setModo] = useState<Modo>(modoDe(valor));
  const marcados = listaParaMarcados(valor, total);
  const numeros = Array.from({ length: total }, (_, i) => i + 1);

  const trocarModo = (novo: Modo) => {
    setModo(novo);
    if (novo === "todos") aoMudar("*");
    else if (novo === "nenhum") aoMudar([]);
    else aoMudar(valor === "*" ? [] : marcados);
  };

  const alternar = (n: number) => {
    const novos = marcados.includes(n) ? marcados.filter((x) => x !== n) : [...marcados, n];
    // Em "só alguns", marcar tudo continua sendo uma lista (o servidor trata "*" e 1..N igual).
    aoMudar(modo === "alguns" ? novos.sort((a, b) => a - b) : normalizarLista(novos, total));
  };

  return (
    <div class="lista-numerada">
      <label class="campo-rotulo">
        {titulo}{" "}
        <select class="seletor" value={modo} onChange={(e) => trocarModo((e.target as HTMLSelectElement).value as Modo)}>
          <option value="todos">Todos</option>
          <option value="nenhum">Nenhum</option>
          <option value="alguns">Só alguns…</option>
        </select>
      </label>
      {modo === "alguns" && (
        <div class={`grade-numeros${numeros.some(nomeDe) ? " grade-numeros-nomes" : ""}`} role="group" aria-label={titulo}>
          {numeros.map((n) => (
            <button
              key={n}
              type="button"
              class="numero"
              aria-pressed={marcados.includes(n)}
              aria-label={`${rotuloItem} ${n}${nomeDe(n) ? ` ${nomeDe(n)}` : ""}`}
              title={nomeDe(n) || undefined}
              onClick={() => alternar(n)}
            >
              {n}
              {nomeDe(n) && <span class="canal-grupo-nome">{nomeDe(n)}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
