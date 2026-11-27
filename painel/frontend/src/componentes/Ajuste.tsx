import { useState } from "preact/hooks";
import { definir } from "../estado/comandos";
import { valorDe } from "../estado/mesa";

interface Props {
  id: number;
  /** Outros IDs que recebem o mesmo valor (L e R juntos). */
  tambem?: number[];
  rotulo: string;
  /** Faixa do controle NA TELA (pode ser em dB, como o limiar do gate). */
  min: number;
  max: number;
  step?: number;
  /** Valor da mesa → posição do controle. Padrão: igual. */
  daMesa?: (v: number) => number;
  /** Posição do controle → valor da mesa. Padrão: arredonda. */
  paraMesa?: (p: number) => number;
  /** Texto mostrado (recebe o valor DA MESA). Nada de %. */
  texto: (v: number) => string;
  desabilitado?: boolean;
  /** Valor da mesa usado só para mostrar enquanto ela não informa (nunca é enviado). */
  padrao?: number;
}

/** Slider com rótulo e valor, ligado a um parâmetro da mesa (ganho, pan, limiar, Q…). */
export function Ajuste({ id, tambem, rotulo, min, max, step = 1, daMesa = (v) => v, paraMesa = Math.round, texto, desabilitado = false, padrao }: Props) {
  const bruto = valorDe(id).value;
  const [arrastando, setArrastando] = useState<number | null>(null);
  const lido = bruto !== undefined;
  const valorMesa = bruto ?? padrao;
  const pos = arrastando ?? (valorMesa === undefined ? min : daMesa(valorMesa));

  const mover = (e: Event) => {
    const p = Number((e.target as HTMLInputElement).value);
    setArrastando(p);
    const v = paraMesa(p);
    definir(id, v);
    tambem?.forEach((o) => definir(o, v));
  };
  const soltar = () => setArrastando(null);
  const mostrado = arrastando !== null ? texto(paraMesa(arrastando)) : valorMesa === undefined ? "—" : texto(valorMesa);

  return (
    <div class="ajuste">
      <span class="ajuste-topo">
        <span aria-hidden="true">{rotulo}</span>
        <output class="ajuste-valor" aria-hidden="true">{lido || arrastando !== null ? mostrado : "—"}</output>
      </span>
      <input
        type="range"
        class="fader"
        min={min}
        max={max}
        step={step}
        value={pos}
        disabled={desabilitado || !lido}
        aria-label={rotulo}
        aria-valuetext={lido ? mostrado : "sem leitura"}
        onInput={mover}
        onChange={soltar}
        onPointerUp={soltar}
        onBlur={soltar}
        style={{ "--pos": `${((pos - min) / (max - min)) * 100}%` }}
      />
    </div>
  );
}

/** Botão liga/desliga de um parâmetro 0/1 (gate, compressor, GEQ…). */
export function Interruptor({ ids, rotulo, desabilitado = false, ligadoQuando = 1 }: { ids: number[]; rotulo: string; desabilitado?: boolean; ligadoQuando?: number }) {
  const v = valorDe(ids[0]!).value;
  const ligado = v === ligadoQuando;
  return (
    <button
      type="button"
      role="switch"
      class="interruptor"
      aria-checked={ligado}
      aria-label={rotulo}
      title={rotulo}
      disabled={desabilitado || v === undefined}
      onClick={() => {
        const novo = ligado ? (ligadoQuando === 1 ? 0 : 1) : ligadoQuando;
        ids.forEach((id) => definir(id, novo));
      }}
    >
      <span />
    </button>
  );
}
