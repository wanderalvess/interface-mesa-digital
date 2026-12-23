import type { ComponentChildren, JSX } from "preact";
import { useEffect, useState } from "preact/hooks";
import { PRINCIPAIS_DO_INICIO } from "../dominio/inicio";
import type { Tela } from "../dominio/permissoes";
import { irPara, telaAtual, telasVisiveis } from "../estado/roteador";
import { useCamada } from "./useCamada";
import { IconeFone, IconeMais, IconeMixer, IconeRetornos, IconeVolume } from "./Icones";

const ICONES: Record<string, () => JSX.Element> = {
  simples: () => <IconeVolume tamanho={24} />,
  mixer: () => <IconeMixer tamanho={24} />,
  retornos: () => <IconeRetornos tamanho={24} />,
  meu_retorno: () => <IconeFone tamanho={24} />,
};

/** Rótulos curtos: cabem em 5 colunas de um celular em pé. */
const CURTOS: Partial<Record<Tela, string>> = { simples: "Volume", config: "Config.", medicao: "Medição" };

/**
 * Navegação do celular em pé: as telas de uso diário fixas na base da tela (alcance do polegar) e um "Mais" que abre
 * uma folha com o resto. Substitui a lista suspensa do topo, que escondia as telas atrás de um toque e de uma rolagem.
 */
export function BarraInferior({ extras }: { extras?: ComponentChildren } = {}) {
  const [mais, setMais] = useState(false);
  useCamada(mais, () => setMais(false));
  const visiveis = telasVisiveis.value;
  const fixas = PRINCIPAIS_DO_INICIO.map((id) => visiveis.find((t) => t.id === id)).filter((t) => t !== undefined);
  const resto = visiveis.filter((t) => !fixas.some((f) => f.id === t.id));
  const atualNoResto = resto.some((t) => t.id === telaAtual.value);

  useEffect(() => {
    if (!mais) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMais(false);
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [mais]);

  return (
    <>
      {mais && (
        <div class="folha-fundo" onClick={() => setMais(false)}>
          <div class="folha" role="dialog" aria-label="Todas as telas" onClick={(e) => e.stopPropagation()}>
            {resto.map((t) => (
              <button
                key={t.id}
                type="button"
                class="botao folha-item"
                aria-current={telaAtual.value === t.id ? "page" : undefined}
                onClick={() => {
                  irPara(t.id);
                  setMais(false);
                }}
              >
                {t.rotulo}
              </button>
            ))}
            {extras && <div class="folha-extras">{extras}</div>}
          </div>
        </div>
      )}
      <nav class="barra-inferior" aria-label="Telas">
        {fixas.map((t) => (
          <button key={t.id} type="button" class="barra-inferior-item" aria-current={telaAtual.value === t.id ? "page" : undefined} onClick={() => { setMais(false); irPara(t.id); }}>
            {ICONES[t.id]?.()}
            <span>{CURTOS[t.id] ?? t.rotulo}</span>
          </button>
        ))}
        {(resto.length > 0 || extras) && (
          <button type="button" class="barra-inferior-item" aria-expanded={mais} aria-current={atualNoResto ? "page" : undefined} onClick={() => setMais(!mais)}>
            <IconeMais tamanho={24} />
            <span>{atualNoResto ? (CURTOS[telaAtual.value] ?? telasVisiveis.value.find((t) => t.id === telaAtual.value)?.rotulo ?? "Mais") : "Mais"}</span>
          </button>
        )}
      </nav>
    </>
  );
}
