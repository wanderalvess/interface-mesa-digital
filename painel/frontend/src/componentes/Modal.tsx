import type { ComponentChildren } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { IconeFechar } from "./Icones";
import { useCamada } from "./useCamada";

interface Props {
  aberto: boolean;
  titulo: string;
  aoFechar: () => void;
  children: ComponentChildren;
  /** Botões do rodapé. */
  acoes?: ComponentChildren;
  /** Clicar no fundo fecha? Desligue em confirmações perigosas. */
  fecharAoClicarFora?: boolean;
  /** Janela larga, para telas com muitos controles. */
  larga?: boolean;
  /** Ocupa a tela inteira (editor do GEQ do retorno): o corpo vira uma área flexível sem rolagem própria. */
  cheia?: boolean;
}

const FOCAVEIS = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Modal({ aberto, titulo, aoFechar, children, acoes, fecharAoClicarFora = true, larga = false, cheia = false }: Props) {
  const caixa = useRef<HTMLDivElement>(null);
  const noTopo = useCamada(aberto, aoFechar);

  useEffect(() => {
    if (!aberto) return;
    const antes = document.activeElement as HTMLElement | null;
    const focaveis = () => Array.from(caixa.current?.querySelectorAll<HTMLElement>(FOCAVEIS) ?? []);
    // Foca o primeiro campo; se não houver, o botão de fechar.
    (caixa.current?.querySelector<HTMLElement>("input, select, textarea") ?? focaveis()[0])?.focus();

    const aoTeclar = (e: KeyboardEvent) => {
      if (!noTopo()) return; // há outra janela por cima (ex.: uma confirmação): só ela responde
      if (e.key === "Escape") {
        e.stopPropagation();
        aoFechar();
      } else if (e.key === "Tab") {
        const lista = focaveis();
        const primeiro = lista[0];
        const ultimo = lista[lista.length - 1];
        if (!primeiro || !ultimo) return;
        if (e.shiftKey && document.activeElement === primeiro) {
          e.preventDefault();
          ultimo.focus();
        } else if (!e.shiftKey && document.activeElement === ultimo) {
          e.preventDefault();
          primeiro.focus();
        }
      }
    };
    // Com o teclado do celular aberto, traz o campo para a parte visível.
    const aoFocar = (e: FocusEvent) => {
      const alvo = e.target as HTMLElement | null;
      if (alvo?.matches("input, textarea, select")) setTimeout(() => alvo.scrollIntoView?.({ block: "center", behavior: "smooth" }), 300);
    };
    const caixaAtual = caixa.current;
    caixaAtual?.addEventListener("focusin", aoFocar);
    document.addEventListener("keydown", aoTeclar);
    return () => {
      document.removeEventListener("keydown", aoTeclar);
      caixaAtual?.removeEventListener("focusin", aoFocar);
      antes?.focus?.();
    };
  }, [aberto, aoFechar]);

  if (!aberto) return null;
  return (
    <div
      class={cheia ? "modal-fundo modal-fundo-cheio" : "modal-fundo"}
      onMouseDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (fecharAoClicarFora) aoFechar();
        else e.preventDefault(); // não deixa o foco escapar do modal
      }}
    >
      <div class={cheia ? "modal modal-cheia" : larga ? "modal modal-larga" : "modal"} role="dialog" aria-modal="true" aria-label={titulo} ref={caixa}>
        <header class="modal-topo">
          <h2>{titulo}</h2>
          <button type="button" class="modal-fechar" aria-label="Fechar" onClick={aoFechar}>
            <IconeFechar />
          </button>
        </header>
        <div class="modal-corpo">{children}</div>
        {acoes && <footer class="modal-rodape">{acoes}</footer>}
      </div>
    </div>
  );
}
