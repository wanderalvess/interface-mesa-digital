import { valorDe } from "../estado/mesa";
import { definirPrePos } from "../estado/comandos";
import { estadoLido } from "../estado/mesa";

interface Props {
  id: number;
  desabilitado?: boolean;
}

/** Botão PRE/POST para envios AUX/FX. O bit 15 do valor indica PRE (1) ou POST (0). */
export function BotaoPrePos({ id, desabilitado = false }: Props) {
  const bruto = valorDe(id).value;
  const lido = bruto !== undefined && estadoLido.value;
  const pre = lido ? (bruto! & 0x8000) !== 0 : false;

  return (
    <button
      type="button"
      class={`botao-pre-pos${pre ? " botao-pre-pos-pre" : ""}`}
      disabled={desabilitado || !lido}
      onClick={() => lido && definirPrePos(id, !pre)}
      title={pre ? "Pré-fader (clique para pós-fader)" : "Pós-fader (clique para pré-fader)"}
    >
      {pre ? "PRE" : "POST"}
    </button>
  );
}
