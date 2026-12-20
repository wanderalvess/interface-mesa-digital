import { useState } from "preact/hooks";
import { EVOLUCAO, ROTULO_ESTADO, ROTULO_ONDE, ondeDe, valeNoApp, type ItemEvolucao } from "../dominio/evolucao";
import { modoDireto } from "../estado/modoDireto";

type Filtro = "todas" | "app" | "pc";

const FILTROS: ReadonlyArray<{ id: Filtro; rotulo: string }> = [
  { id: "todas", rotulo: "Todas" },
  { id: "app", rotulo: "No app" },
  { id: "pc", rotulo: "Só com o PC" },
];

function passa(i: ItemEvolucao, f: Filtro): boolean {
  if (f === "todas") return true;
  if (f === "app") return valeNoApp(i);
  return ondeDe(i) === "pc";
}

/**
 * Linha do tempo de melhorias: cada versão com o que ficou disponível, o que falta conferir na mesa e o que vem a seguir,
 * e ONDE cada coisa funciona (no app ligado direto na mesa, só com o PC, ou nos dois). No app, começa mostrando só o que
 * funciona nele, para ninguém procurar uma tela que só existe no painel do PC.
 */
export function Evolucao() {
  const [filtro, setFiltro] = useState<Filtro>(modoDireto.peek() ? "app" : "todas");
  const versoes = EVOLUCAO.map((v) => ({ ...v, itens: v.itens.filter((i) => passa(i, filtro)) })).filter((v) => v.itens.length > 0);
  return (
    <div class="evolucao">
      <p class="suave evolucao-legenda">
        <strong>App</strong>: celular ou tablet ligado direto na mesa, sem o PC. <strong>PC</strong>: painel aberto pelo computador da igreja (o
        celular também pode abrir o painel do PC pelo navegador).
      </p>
      <div class="abas abas-segmento evolucao-filtro" role="group" aria-label="Mostrar melhorias">
        {FILTROS.map((f) => (
          <button key={f.id} type="button" class="aba" aria-pressed={filtro === f.id} onClick={() => setFiltro(f.id)}>
            {f.rotulo}
          </button>
        ))}
      </div>
      {versoes.map((v) => (
        <section key={v.versao} class="evolucao-versao" aria-label={v.data ? `Versão ${v.versao}` : v.versao}>
          <h3>
            {v.data ? `Versão ${v.versao}` : v.versao}
            {v.data && <small class="suave"> · {v.data.split("-").reverse().join("/")}</small>}
          </h3>
          <p class="suave">{v.titulo}</p>
          <ul>
            {v.itens.map((i) => (
              <li key={i.texto}>
                <span class={`chip-evolucao chip-evolucao-${i.estado}`}>{ROTULO_ESTADO[i.estado]}</span>{" "}
                <span class={`chip-evolucao chip-onde chip-onde-${ondeDe(i)}`}>{ROTULO_ONDE[ondeDe(i)]}</span> {i.texto}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
