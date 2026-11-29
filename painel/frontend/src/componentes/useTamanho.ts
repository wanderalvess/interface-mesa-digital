import { useEffect, useRef, useState } from "preact/hooks";

/** Mede o elemento (em pixels reais) e acompanha mudanças de tamanho, para os gráficos em SVG não distorcerem. */
export function useTamanho<T extends Element>(inicial: { w: number; h: number }) {
  const ref = useRef<T>(null);
  const [tam, setTam] = useState(inicial);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const medir = () => {
      const r = el.getBoundingClientRect();
      const w = Math.round(r.width);
      const h = Math.round(r.height);
      if (w > 0 && h > 0) setTam((t) => (t.w === w && t.h === h ? t : { w, h }));
    };
    medir();
    if (typeof ResizeObserver === "undefined") return;
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  return [ref, tam] as const;
}
