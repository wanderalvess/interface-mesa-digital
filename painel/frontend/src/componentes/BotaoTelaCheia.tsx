import { alternarTelaCheia, telaCheia } from "../estado/telaCheia";

/** Botão que entra e sai da tela cheia (modo palco). Ícone de quatro cantos, com texto para quem não vê o ícone. */
export function BotaoTelaCheia({ comTexto = true }: { comTexto?: boolean }) {
  const ligada = telaCheia.value;
  const rotulo = ligada ? "Sair da tela cheia" : "Tela cheia";
  return (
    <button type="button" class="botao botao-fantasma botao-tela-cheia" aria-pressed={ligada} aria-label={rotulo} title={`${rotulo}: ${ligada ? "volta o cabeçalho" : "esconde o cabeçalho para ver só o que interessa no culto"}`} onClick={() => void alternarTelaCheia()}>
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
        {ligada ? (
          <path d="M6 2v4H2M10 2v4h4M6 14v-4H2M10 14v-4h4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
        ) : (
          <path d="M2 6V2h4M14 6V2h-4M2 10v4h4M14 10v4h-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
        )}
      </svg>
      {comTexto && <span class="botao-tela-cheia-texto">{rotulo}</span>}
    </button>
  );
}
