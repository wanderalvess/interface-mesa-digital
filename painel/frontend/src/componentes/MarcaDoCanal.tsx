import { corDoCanal } from "../dominio/visualCanal";
import { visualCanais } from "../estado/visualCanais";
import { IconeInstrumento } from "./IconeInstrumento";

/** Ícone de instrumento do canal, na cor dele. Não desenha nada se o canal não tem ícone. */
export function MarcaDoCanal({ c, tamanho = 16 }: { c: number; tamanho?: number }) {
  const v = visualCanais.value[String(c)];
  if (!v?.icone) return null;
  return (
    <span class="marca-canal" style={{ color: corDoCanal(v) }}>
      <IconeInstrumento id={v.icone} tamanho={tamanho} />
    </span>
  );
}

/** Estilo que pinta a faixa de cima do cabeçalho com a cor do canal (se tiver). */
export function estiloDaCor(c: number): Record<string, string> | undefined {
  const cor = corDoCanal(visualCanais.value[String(c)]);
  return cor ? { "--cor-canal": cor } : undefined;
}
