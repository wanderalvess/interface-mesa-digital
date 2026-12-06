import { useState } from "preact/hooks";
import { filtrarGlossario } from "../dominio/glossario";

/** Ajuda: glossário dos termos do painel (RTA, RT60, gate, EQ etc.) com busca. */
export function Ajuda() {
  const [busca, setBusca] = useState("");
  const grupos = filtrarGlossario(busca);
  return (
    <section class="tela" aria-labelledby="titulo-ajuda">
      <header class="tela-cabecalho">
        <h1 id="titulo-ajuda">Ajuda</h1>
        <p class="suave">O que significam as siglas e os termos do painel.</p>
      </header>

      <section class="cartao">
        <input
          class="entrada-texto"
          type="search"
          aria-label="Buscar termo"
          placeholder="Buscar (ex.: RTA, gate, microfonia)"
          value={busca}
          onInput={(e) => setBusca((e.target as HTMLInputElement).value)}
        />
      </section>

      {grupos.length === 0 && (
        <p class="suave" role="status">
          Nenhum termo encontrado para "{busca}".
        </p>
      )}

      {grupos.map((g) => (
        <section class="cartao" key={g.titulo} aria-label={g.titulo}>
          <h2>{g.titulo}</h2>
          <dl class="glossario">
            {g.termos.map((t) => (
              <div key={t.termo} class="glossario-item">
                <dt>{t.termo}</dt>
                <dd>{t.explicacao}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </section>
  );
}
