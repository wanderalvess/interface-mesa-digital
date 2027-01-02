import { useEffect } from "preact/hooks";
import { canalSelecionado } from "../estado/canal";
import { useRolagemHorizontal } from "./useRolagemHorizontal";
import { nomeDado, rotuloDoCanal } from "../estado/mesa";

interface Props {
  /** Canais que o perfil pode ver, em ordem. */
  visiveis: number[];
  /** Canal atual. */
  c: number;
}

/** Setas de canal anterior/seguinte e abas numeradas para trocar de canal (telas Canal e EQ do canal). */
export function AbasCanais({ visiveis, c }: Props) {
  const ref = useRolagemHorizontal<HTMLDivElement>();
  const i = visiveis.indexOf(c);
  const anterior = i > 0 ? visiveis[i - 1] : undefined;
  const seguinte = i >= 0 && i < visiveis.length - 1 ? visiveis[i + 1] : undefined;

  // lê o canal no momento do clique, para cliques rápidos seguidos não repetirem o mesmo destino
  const andar = (passo: 1 | -1) => {
    const atual = visiveis.includes(canalSelecionado.value) ? canalSelecionado.value : c;
    const destino = visiveis[visiveis.indexOf(atual) + passo];
    if (destino !== undefined) canalSelecionado.value = destino;
  };

  // a aba do canal atual sempre fica à vista, também ao usar as setas
  useEffect(() => {
    document.querySelector<HTMLElement>('.abas-canais [aria-selected="true"]')?.scrollIntoView?.({ block: "nearest", inline: "center" });
  }, [c]);

  return (
    <div class="abas-canais-linha">
      <button type="button" class="botao botao-seta" aria-label="Canal anterior" title={anterior === undefined ? "Canal anterior" : `Canal anterior: ${rotuloDoCanal(anterior)}`} disabled={anterior === undefined} onClick={() => andar(-1)}>
        ‹
      </button>
      <div class="abas abas-canais" role="tablist" aria-label="Escolher canal" ref={ref}>
        {visiveis.map((n) => (
          <button key={n} type="button" role="tab" class="aba" aria-selected={n === c} title={nomeDado(String(n)) ? rotuloDoCanal(n) : undefined} onClick={() => (canalSelecionado.value = n)}>
            {n}
          </button>
        ))}
      </div>
      <button type="button" class="botao botao-seta" aria-label="Próximo canal" title={seguinte === undefined ? "Próximo canal" : `Próximo canal: ${rotuloDoCanal(seguinte)}`} disabled={seguinte === undefined} onClick={() => andar(1)}>
        ›
      </button>
    </div>
  );
}
