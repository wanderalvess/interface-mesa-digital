import { useEffect, useRef, useState } from "preact/hooks";
import { POSICAO_MAX, posicaoParaValor, valorParaPosicao } from "../dominio/fader";
import { DICA_TRAVADO, definir, volumeTravado } from "../estado/comandos";
import { valorDe } from "../estado/mesa";

interface Props {
  /** ID do parâmetro na mesa (veja dominio/ids.ts). */
  id: number;
  /** Outros parâmetros que recebem o mesmo valor (ex.: DIGI R junto com o DIGI L). */
  tambem?: number[];
  rotulo: string;
  /** Maior valor do fader: 1300 (+10 dB) para faders; 1200 (0 dB) para envios. */
  max: number;
  /** Escala do curso (padrão: igual a `max`). Os envios passam 1300 para o 0 dB ficar à mesma altura dos outros faders, com o curso e o trilho parando nele. */
  escala?: number;
  /** Valor da mesa → texto em dB. Nunca em porcentagem. */
  texto: (valor: number) => string;
  /** Envios de AUX/FX trazem o bit PRE/POS no bit 15; ele não faz parte do nível. */
  mascaraPre?: boolean;
  vertical?: boolean;
  desabilitado?: boolean;
  /** ID do mute do canal: com "Travar o volume do canal mutado" ligado, o fader não mexe enquanto ele estiver mutado. */
  idMute?: number;
  class?: string;
}

/** Marcas ao lado do fader: valor da mesa de 0 dB (a unidade, destacada), −10, −20 e −40 dB. */
const MARCAS = [1200, 1100, 1000, 800];

/** Fader (slider) ligado a um parâmetro da mesa. Redesenha só quando aquele parâmetro muda. */
export function Fader({ id, tambem, rotulo, max, texto, escala, mascaraPre = false, vertical = false, desabilitado = false, idMute, class: classe }: Props) {
  const bruto = valorDe(id).value;
  const [arrastando, setArrastando] = useState<number | null>(null);
  const emUso = useRef(false);
  const lido = bruto !== undefined;
  const valorMesa = lido ? (mascaraPre ? bruto & 0x7fff : bruto) : 0;
  const valor = arrastando ?? valorMesa;
  const esc = escala ?? max;
  const posicao = valorParaPosicao(Math.min(valor, max), esc);
  // Escala maior que o máximo: acima do máximo não há para onde ir, então o trilho não é desenhado ali.
  const teto = esc > max ? valorParaPosicao(max, esc) / POSICAO_MAX : null;

  const travado = volumeTravado(idMute);
  // mutou no meio do arrasto: larga o fader e volta a mostrar o valor da mesa
  useEffect(() => {
    if (!travado) return;
    emUso.current = false;
    setArrastando(null);
  }, [travado]);

  const aoMover = (e: Event) => {
    if (travado) return;
    const v = Math.min(posicaoParaValor(Number((e.target as HTMLInputElement).value), esc), max);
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
    <div class={`fader-bloco${vertical ? " fader-vertical" : ""}${travado ? " fader-travado" : ""}${teto === null ? "" : " fader-com-teto"} ${classe ?? ""}`} title={travado ? DICA_TRAVADO : undefined}>
      <span class="fader-trilho">
        <input
          type="range"
          class="fader"
          min={0}
          max={POSICAO_MAX}
          step={5}
          value={posicao}
          disabled={desabilitado || !lido || travado}
          aria-label={rotulo}
          aria-valuetext={!lido ? "sem leitura" : travado ? `${texto(valor)}, travado: canal mutado` : texto(valor)}
          onInput={aoMover}
          onChange={soltou}
          onPointerUp={soltou}
          onPointerCancel={soltou}
          onBlur={soltou}
          style={{ "--pos": `${posicao / 10}%`, ...(teto === null ? {} : { "--teto": String(teto) }) }}
        />
        <span class="fader-marcas" aria-hidden="true">
          {MARCAS.filter((m) => m <= max).map((m) => (
            <i key={m} class={m === 1200 ? "unidade" : ""} style={{ "--p": valorParaPosicao(m, esc) / POSICAO_MAX }} />
          ))}
        </span>
      </span>
      <output class="fader-valor">{lido ? texto(valor) : "—"}</output>
    </div>
  );
}
