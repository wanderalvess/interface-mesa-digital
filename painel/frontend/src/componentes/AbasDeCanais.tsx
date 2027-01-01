import { useEffect, useRef } from "preact/hooks";
import { rotuloBanco } from "../dominio/mixer";

/** Abas dos grupos de canais ("1–4", "5–8"...). Com um grupo só (todos à vista) não aparecem. */
export function AbasDeCanais({ rotulo, bancos, indice, aoEscolher }: { rotulo: string; bancos: number[][]; indice: number; aoEscolher: (indice: number) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  // Com 4 por vez são seis abas e, no celular, a fileira rola: a aba aberta vem para a parte visível.
  useEffect(() => {
    ref.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [indice, bancos.length]);
  if (bancos.length < 2) return null;
  return (
    <div class="abas abas-de-canais" role="tablist" aria-label={rotulo} ref={ref}>
      {bancos.map((lista, i) => (
        <button key={lista[0]} type="button" role="tab" class="aba" aria-selected={i === indice} onClick={() => aoEscolher(i)}>
          {rotuloBanco(lista)}
        </button>
      ))}
    </div>
  );
}
