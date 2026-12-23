import { useEffect, useRef, useState } from "preact/hooks";
import type { ComponentChildren } from "preact";
import { irPara, telaAtual, telasVisiveis } from "../estado/roteador";
import { useCamada } from "./useCamada";

/**
 * Menu de telas para o celular na tela cheia: um botão com o nome da tela atual que abre a lista de todas as telas,
 * em vez de uma fileira de abas que precisa rolar para o lado.
 */
export function MenuTelasCompacto({ extras }: { extras?: ComponentChildren } = {}) {
  const [aberto, setAberto] = useState(false);
  useCamada(aberto, () => setAberto(false));
  const raiz = useRef<HTMLDivElement>(null);
  const atual = telasVisiveis.value.find((t) => t.id === telaAtual.value);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      if (raiz.current && !raiz.current.contains(e.target as Node)) setAberto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAberto(false);
    };
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", tecla);
    };
  }, [aberto]);

  return (
    <div class="menu-compacto" ref={raiz}>
      <button type="button" class="botao menu-compacto-botao" aria-haspopup="menu" aria-expanded={aberto} aria-label={`Tela: ${atual?.rotulo ?? "Telas"}. Trocar de tela`} onClick={() => setAberto(!aberto)}>
        <span>{atual?.rotulo ?? "Telas"}</span>
        <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
          <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
      {aberto && (
        <div class="menu-compacto-lista" role="menu" aria-label="Telas">
          {telasVisiveis.value.map((t) => (
            <button
              key={t.id}
              type="button"
              role="menuitem"
              class="botao menu-compacto-item"
              aria-current={telaAtual.value === t.id ? "page" : undefined}
              onClick={() => {
                irPara(t.id);
                setAberto(false);
              }}
            >
              {t.rotulo}
            </button>
          ))}
          {extras && <div class="menu-compacto-extras">{extras}</div>}
        </div>
      )}
    </div>
  );
}
