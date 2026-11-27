import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { ErroApi } from "../api/rest";

export interface Carga<T> {
  dados: T | null;
  erro: string;
  carregando: boolean;
  recarregar: () => void;
}

/** Busca dados ao abrir (e a cada `intervaloMs`, se informado). Mostra o erro em português. */
export function useCarga<T>(buscar: () => Promise<T>, intervaloMs?: number): Carga<T> {
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const funcao = useRef(buscar);
  funcao.current = buscar;
  const vivo = useRef(true);

  const recarregar = useCallback(() => {
    funcao
      .current()
      .then((d) => {
        if (!vivo.current) return;
        setDados(d);
        setErro("");
      })
      .catch((e: unknown) => {
        if (!vivo.current) return;
        setErro(e instanceof ErroApi ? e.message : "Não foi possível carregar.");
      })
      .finally(() => {
        if (vivo.current) setCarregando(false);
      });
  }, []);

  useEffect(() => {
    vivo.current = true;
    recarregar();
    const t = intervaloMs ? setInterval(recarregar, intervaloMs) : null;
    return () => {
      vivo.current = false;
      if (t) clearInterval(t);
    };
  }, [recarregar, intervaloMs]);

  return { dados, erro, carregando, recarregar };
}

export function mensagemDe(e: unknown, padrao: string): string {
  return e instanceof ErroApi ? e.message : padrao;
}
