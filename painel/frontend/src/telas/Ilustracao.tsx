// Desenhos da tela de entrada: linhas finas, sem brilho nem gradiente. As cores vêm do tema.

/** Marca: três faders. */
export function Marca({ tamanho = 36 }: { tamanho?: number }) {
  return (
    <svg class="marca-icone" width={tamanho} height={tamanho} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <rect x="1" y="1" width="34" height="34" rx="6" class="marca-fundo" />
      <path d="M10 8v20M18 8v20M26 8v20" class="marca-trilho" />
      <rect x="7" y="20" width="6" height="4" rx="1" class="marca-botao" />
      <rect x="15" y="11" width="6" height="4" rx="1" class="marca-botao marca-botao-destaque" />
      <rect x="23" y="16" width="6" height="4" rx="1" class="marca-botao" />
    </svg>
  );
}

const POSICOES = [150, 96, 128, 70, 110, 140, 84, 120]; // altura de cada botão (0 = topo)
const DESTAQUES = new Set([1, 3, 6]);

/** Painel de faders com uma linha de onda por baixo. Só enfeite. */
export function IlustracaoMesa({ animada = false }: { animada?: boolean } = {}) {
  return (
    <svg class={animada ? "ilustracao ilustracao-animada" : "ilustracao"} viewBox="0 0 360 250" fill="none" role="img" aria-label="Desenho de uma mesa de som com oito faders">
      {POSICOES.map((y, i) => {
        const x = 30 + i * 43;
        const destaque = DESTAQUES.has(i);
        return (
          <g key={x} class="il-fader" style={`--i:${i}`}>
            <line x1={x} y1="30" x2={x} y2="190" class="il-trilho" />
            {[0, 1, 2, 3, 4].map((t) => (
              <line key={t} x1={x - 7} y1={46 + t * 32} x2={x - 3} y2={46 + t * 32} class="il-marca" />
            ))}
            <rect x={x - 11} y={y - 10} width="22" height="20" rx="3" class={destaque ? "il-botao il-botao-destaque" : "il-botao"} />
            <line x1={x - 6} y1={y} x2={x + 6} y2={y} class={destaque ? "il-risco il-risco-destaque" : "il-risco"} />
          </g>
        );
      })}
      <path
        d="M10 225 C 40 225 40 205 70 205 S 100 245 130 225 S 160 200 190 218 S 225 248 255 224 S 290 205 320 222 S 345 228 352 225"
        class="il-onda"
      />
    </svg>
  );
}
