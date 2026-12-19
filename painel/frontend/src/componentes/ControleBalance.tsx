import { textoBalance } from "../dominio/retornos";
import { definir } from "../estado/comandos";
import { valorDe } from "../estado/mesa";

interface Props {
  id: number;
  rotulo: string;
  /** Outros IDs que levam o mesmo valor (ex.: o lado R do DIGI). */
  tambem?: number[];
  desabilitado?: boolean;
  compacto?: boolean;
}

/**
 * Balance ou PAN de um par de AUX linkado (0..200, 100 = centro). Dois toques no controle voltam ao centro.
 * Vale para o envio de uma fonte para o par e para o PAN do próprio par.
 */
export function ControleBalance({ id, rotulo, tambem = [], desabilitado = false, compacto = false }: Props) {
  const v = valorDe(id).value;
  const gravar = (valor: number) => [id, ...tambem].forEach((i) => definir(i, valor));
  return (
    <label class={`balance${compacto ? " balance-compacto" : ""}`}>
      <span class="balance-rotulo">{rotulo}</span>
      <input
        type="range"
        min={0}
        max={200}
        step={1}
        value={v ?? 100}
        disabled={desabilitado || v === undefined}
        aria-label={rotulo}
        onInput={(e) => gravar(Number((e.currentTarget as HTMLInputElement).value))}
        onDblClick={() => gravar(100)}
      />
      <output class="balance-valor">{textoBalance(v)}</output>
    </label>
  );
}
