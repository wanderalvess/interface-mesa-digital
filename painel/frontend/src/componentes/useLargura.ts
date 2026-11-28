import { useEffect, useState } from "preact/hooks";

/** Largura da janela, atualizada ao redimensionar (para trocar entre "todos os canais" e bancos). */
export function useLargura(): number {
  const [w, setW] = useState(typeof window === "undefined" ? 1280 : window.innerWidth);
  useEffect(() => {
    const ao = () => setW(window.innerWidth);
    window.addEventListener("resize", ao);
    return () => window.removeEventListener("resize", ao);
  }, []);
  return w;
}
