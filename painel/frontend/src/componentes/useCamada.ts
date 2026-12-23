import { useEffect, useRef } from "preact/hooks";
import { abrirCamada } from "../estado/voltar";

/** Enquanto `aberta`, o Voltar do Android fecha esta janela ou menu. Devolve se ela é a de cima (só ela responde ao Esc). */
export function useCamada(aberta: boolean, fechar: () => void): () => boolean {
  const atual = useRef(fechar);
  atual.current = fechar;
  const topo = useRef<() => boolean>(() => true);
  useEffect(() => {
    if (!aberta) return;
    const c = abrirCamada(() => atual.current());
    topo.current = c.noTopo;
    return c.retirar;
  }, [aberta]);
  return () => topo.current();
}
