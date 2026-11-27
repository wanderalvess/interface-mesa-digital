import { useEffect, useRef } from "preact/hooks";
import { registrarMedidor } from "../estado/medidores";

interface Props {
  /** "1".."24", "digi", "digi_l" ou "digi_r". */
  fonte: string;
  /** Horizontal (barra deitada, ex.: gravador). Padrão: em pé ao lado do fader. */
  deitado?: boolean;
  /** Mostra o texto em dB ao lado (ex.: "−12 dB"). */
  comTexto?: boolean;
  rotulo?: string;
}

/**
 * Medidor de nível. O Preact desenha a caixa uma vez; depois quem mexe é o laço de
 * requestAnimationFrame de estado/medidores.ts, direto no DOM (transform), sem redesenhar nada.
 */
export function Medidor({ fonte, deitado = false, comTexto = false, rotulo }: Props) {
  const barra = useRef<HTMLSpanElement>(null);
  const pico = useRef<HTMLSpanElement>(null);
  const clip = useRef<HTMLSpanElement>(null);
  const texto = useRef<HTMLSpanElement>(null);

  useEffect(
    () => registrarMedidor({ fonte, deitado, barra: barra.current, pico: pico.current, clip: clip.current, texto: texto.current }),
    [fonte, deitado],
  );

  return (
    <span class={`medidor${deitado ? " medidor-deitado" : ""}`} role="img" aria-label={rotulo ?? `Nível ${fonte}`}>
      <span class="medidor-clip" ref={clip} aria-hidden="true" />
      <span class="medidor-trilha" aria-hidden="true">
        <span class="medidor-barra" ref={barra} />
        <span class="medidor-pico" ref={pico} />
      </span>
      {comTexto && (
        <span class="medidor-texto" ref={texto}>
          Sem sinal
        </span>
      )}
    </span>
  );
}
