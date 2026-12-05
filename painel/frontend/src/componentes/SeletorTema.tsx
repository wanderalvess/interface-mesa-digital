import { useEffect, useRef, useState } from "preact/hooks";
import { TEMAS, aplicarTema, previaTema, tema } from "../estado/tema";

type Cores = { fundo: string; card: string; texto: string; destaque: string };
const vars = (c: Cores) => ({ "--p-fundo": c.fundo, "--p-card": c.card, "--p-texto": c.texto, "--p-destaque": c.destaque });

/** Bolinha de duas cores (botão fechado). */
function Amostra({ fundo, destaque }: { fundo: string; destaque: string }) {
  return <span class="tema-amostra" style={{ "--amostra-fundo": fundo, "--amostra-destaque": destaque }} aria-hidden="true" />;
}

/** Miniatura de uma tela com as cores do tema: fundo, cartão, texto e destaque. */
function Miniatura({ cores }: { cores: Cores }) {
  return (
    <span class="tema-mini" style={vars(cores)} aria-hidden="true">
      <span class="tema-mini-topo" />
      <span class="tema-mini-card">
        <span class="tema-mini-linha" />
        <span class="tema-mini-linha curta" />
        <span class="tema-mini-botao" />
      </span>
    </span>
  );
}

/** Escolha do tema visual: botão com a cor atual que abre um menu de amostras. Vale para o aparelho todo e fica salvo nele. */
export function SeletorTema({ class: classe }: { class?: string }) {
  const [aberto, setAberto] = useState(false);
  const raiz = useRef<HTMLSpanElement>(null);
  const atual = TEMAS.find((t) => t.id === tema.value) ?? TEMAS[0];

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      if (raiz.current && !raiz.current.contains(e.target as Node)) setAberto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAberto(false);
        raiz.current?.querySelector<HTMLElement>(".tema-botao")?.focus();
      }
    };
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", tecla);
      previaTema(null); // fechou o menu: volta ao tema escolhido
    };
  }, [aberto]);

  return (
    <span class={`tema ${classe ?? ""}`} ref={raiz}>
      <button type="button" class="tema-botao" aria-haspopup="menu" aria-expanded={aberto} aria-label={`Tema: ${atual.rotulo}. Trocar`} onClick={() => setAberto(!aberto)}>
        <Amostra fundo={atual.fundo} destaque={atual.destaque} />
        <span class="tema-nome">{atual.rotulo}</span>
        <svg class="tema-seta" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
          <path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
      {aberto && (
        <div class="tema-menu" role="menu" aria-label="Escolher tema" onPointerLeave={() => previaTema(null)}>
          {TEMAS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="menuitemradio"
              aria-checked={t.id === tema.value}
              class="tema-opcao"
              onPointerEnter={() => previaTema(t.id)}
              onFocus={() => previaTema(t.id)}
              onClick={() => {
                aplicarTema(t.id);
                setAberto(false);
              }}
            >
              <Miniatura cores={t} />
              <span class="tema-opcao-texto">
                <strong>{t.rotulo}</strong>
                <small>{t.detalhe}</small>
              </span>
              {t.id === tema.value && (
                <svg class="tema-ok" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                  <path d="M3 8.5l3.2 3.2L13 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              )}
            </button>
          ))}
        </div>
      )}
    </span>
  );
}
