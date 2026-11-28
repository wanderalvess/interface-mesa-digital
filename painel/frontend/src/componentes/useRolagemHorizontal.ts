import { useEffect, useState } from "preact/hooks";

/**
 * Faixa que rola para o lado sem barra de rolagem visível: a roda do mouse comum (vertical) anda para o
 * lado e o mouse também arrasta. No toque, o navegador já rola sozinho. Só interfere quando há o que rolar.
 */
export function useRolagemHorizontal<T extends HTMLElement>() {
  // referência por função: o efeito liga de novo se o elemento só aparecer depois ou for trocado
  const [el, ref] = useState<T | null>(null);

  useEffect(() => {
    if (!el) return;

    const aoRolar = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      // no começo ou no fim da faixa a roda volta a rolar a página
      const max = el.scrollWidth - el.clientWidth;
      if ((e.deltaY < 0 && el.scrollLeft <= 0) || (e.deltaY > 0 && el.scrollLeft >= max - 1)) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };

    let inicioX = 0;
    let inicioScroll = 0;
    let arrastando = false;
    let moveu = false;
    const aoApertar = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0 || el.scrollWidth <= el.clientWidth) return;
      // arrastar um fader ou campo é do próprio controle, não da faixa
      if ((e.target as HTMLElement).closest("input, select, textarea")) return;
      arrastando = true;
      moveu = false;
      inicioX = e.clientX;
      inicioScroll = el.scrollLeft;
    };
    const aoMover = (e: PointerEvent) => {
      if (!arrastando) return;
      const dx = e.clientX - inicioX;
      if (Math.abs(dx) > 5) moveu = true;
      if (moveu) el.scrollLeft = inicioScroll - dx;
    };
    const aoSoltar = () => {
      arrastando = false;
    };
    // depois de arrastar, o clique que o navegador gera ao soltar não deve abrir a tela
    const aoClicar = (e: MouseEvent) => {
      if (moveu) {
        e.preventDefault();
        e.stopPropagation();
        moveu = false;
      }
    };

    el.addEventListener("wheel", aoRolar, { passive: false });
    el.addEventListener("pointerdown", aoApertar);
    window.addEventListener("pointermove", aoMover);
    window.addEventListener("pointerup", aoSoltar);
    el.addEventListener("click", aoClicar, true);
    return () => {
      el.removeEventListener("wheel", aoRolar);
      el.removeEventListener("pointerdown", aoApertar);
      window.removeEventListener("pointermove", aoMover);
      window.removeEventListener("pointerup", aoSoltar);
      el.removeEventListener("click", aoClicar, true);
    };
  }, [el]);

  return ref;
}
