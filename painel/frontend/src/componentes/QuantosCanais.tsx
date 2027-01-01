/**
 * Quantos canais ver de cada vez (Mixer, Retornos e Meu retorno). Com uma opção só não há o que escolher e nada aparece.
 * "atual" vazio: nenhuma quantidade acesa (no Mixer, quando uma visão montada pela pessoa está aberta).
 */
export function QuantosCanais({ opcoes, atual, aoEscolher }: { opcoes: number[]; atual: number | undefined; aoEscolher: (quantos: number) => void }) {
  if (opcoes.length < 2) return null;
  return (
    <span class="abas-segmento quantos-canais" role="group" aria-label="Canais por tela" title="Quantos canais ver de cada vez">
      <span class="quantos-canais-rotulo" aria-hidden="true">
        Canais
      </span>
      {opcoes.map((n) => (
        <button key={n} type="button" class="aba" aria-pressed={n === atual} aria-label={`${n} canais por tela`} onClick={() => aoEscolher(n)}>
          {n}
        </button>
      ))}
    </span>
  );
}
