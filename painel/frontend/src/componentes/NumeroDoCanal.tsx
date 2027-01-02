import type { ComponentChildren } from "preact";
import { nomeDado } from "../estado/mesa";

/** Dentro dos botões das grades de canais: o número (com um sinal ao lado, se houver) e o nome dado embaixo. */
export function NumeroDoCanal({ c, children }: { c: number; children?: ComponentChildren }) {
  const nome = nomeDado(String(c));
  return (
    <>
      <span class="protecao-num">
        {c}
        {children}
      </span>
      {nome && (
        <span class="canal-grupo-nome" title={nome}>
          {nome}
        </span>
      )}
    </>
  );
}
