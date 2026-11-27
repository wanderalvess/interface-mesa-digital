import { useRef, useState } from "preact/hooks";
import { definir } from "../estado/comandos";
import { valorDe } from "../estado/mesa";

interface Props {
  /** ID do parâmetro na mesa (veja dominio/ids.ts). */
  id: number;
  /** Outros parâmetros que recebem o mesmo valor (ex.: DIGI R junto com o DIGI L). */
  tambem?: number[];
  rotulo: string;
  /** Maior valor do fader: 1300 (+10 dB) para faders; 1200 (0 dB) para envios. */
  max: number;
  /** Valor da mesa → texto em dB. Nunca em porcentagem. */
  texto: (valor: number) => string;
  /** Envios de AUX/FX trazem o bit PRE/POS no bit 15; ele não faz parte do nível. */
  mascaraPre?: boolean;
  vertical?: boolean;
  desabilitado?: boolean;
  class?: string;
}

/** Fader (slider) ligado a um parâmetro da mesa. Redesenha só quando aquele parâmetro muda. */
export function Fader({ id, tambem, rotulo, max, texto, mascaraPre = false, vertical = false, desabilitado = false, class: classe }: Props) {
  const bruto = valorDe(id).value;
  const [arrastando, setArrastando] = useState<number | null>(null);
  const emUso = useRef(false);
  const lido = bruto !== undefined;
  const valorMesa = lido ? (mascaraPre ? bruto & 0x7fff : bruto) : 0;
  const valor = arrastando ?? valorMesa;

  const aoMover = (e: Event) => {
    const v = Number((e.target as HTMLInputElement).value);
    emUso.current = true;
    setArrastando(v);
    definir(id, v);
    tambem?.forEach((o) => definir(o, v));
  };
  const soltou = () => {
    emUso.current = false;
    setArrastando(null);
  };

  return (
    <div class={`fader-bloco${vertical ? " fader-vertical" : ""} ${classe ?? ""}`}>
      <input
        type="range"
        class="fader"
        min={0}
        max={max}
        step={1}
        value={valor}
        disabled={desabilitado || !lido}
        aria-label={rotulo}
        aria-valuetext={lido ? texto(valor) : "sem leitura"}
        onInput={aoMover}
        onChange={soltou}
        onPointerUp={soltou}
        onBlur={soltou}
        style={{ "--pos": `${(valor / max) * 100}%` }}
      />
      <output class="fader-valor">{lido ? texto(valor) : "—"}</output>
    </div>
  );
}
