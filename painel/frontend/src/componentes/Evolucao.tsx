import { EVOLUCAO, ROTULO_ESTADO } from "../dominio/evolucao";

/** Linha do tempo de melhorias: cada versão com o que ficou disponível e o que falta conferir ou fazer. */
export function Evolucao() {
  return (
    <div class="evolucao">
      {EVOLUCAO.map((v) => (
        <section key={v.versao} class="evolucao-versao" aria-label={v.data ? `Versão ${v.versao}` : v.versao}>
          <h3>
            {v.data ? `Versão ${v.versao}` : v.versao}
            {v.data && <small class="suave"> · {v.data.split("-").reverse().join("/")}</small>}
          </h3>
          <p class="suave">{v.titulo}</p>
          <ul>
            {v.itens.map((i) => (
              <li key={i.texto}>
                <span class={`chip-evolucao chip-evolucao-${i.estado}`}>{ROTULO_ESTADO[i.estado]}</span> {i.texto}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
