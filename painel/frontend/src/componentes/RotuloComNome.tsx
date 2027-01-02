interface Props {
  /** Como a mesa chama: "AUX 1", "CH 3", "MAIN L". */
  rotulo: string;
  /** O nome dado pela pessoa; vazio = só o rótulo. */
  nome: string;
}

/** O que a mesa chama e, embaixo, o nome dado (só se houver). Nome comprido termina em reticências e aparece inteiro no toque longo ou no mouse. */
export function RotuloComNome({ rotulo, nome }: Props) {
  return (
    <span class="rotulo-nome" title={nome || undefined}>
      <span class="rotulo-nome-mesa">{rotulo}</span>
      {nome && <small class="rotulo-nome-dado">{nome}</small>}
    </span>
  );
}
