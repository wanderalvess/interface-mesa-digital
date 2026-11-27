import type { ButtonHTMLAttributes } from "preact";

export type VarianteBotao = "primario" | "secundario" | "perigo" | "fantasma";

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: VarianteBotao;
  /** Mostra "aguarde" e bloqueia cliques repetidos enquanto algo está sendo enviado. */
  ocupado?: boolean;
}

export function Botao({ variante = "secundario", ocupado = false, disabled, class: classe, children, type = "button", ...resto }: Props) {
  const cls = ["botao", `botao-${variante}`, ocupado ? "botao-ocupado" : "", classe ?? ""].filter(Boolean).join(" ");
  return (
    <button {...resto} type={type} class={cls} disabled={disabled || ocupado} aria-busy={ocupado || undefined}>
      {children}
    </button>
  );
}
