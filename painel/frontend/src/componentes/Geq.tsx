import { useState } from "preact/hooks";
import { EQ_GANHO_MAX, EQ_GANHO_MIN, EQ_GANHO_ZERO, GEQ_BANDAS, GEQ_FREQS, geqTextoDb } from "../dominio/eq";
import { mostrarAviso } from "../estado/avisos";
import { definir } from "../estado/comandos";
import { estadoLido, valorDe } from "../estado/mesa";
import { Botao } from "./Botao";
import { confirmar } from "./Confirmacao";

interface Props {
  titulo: string;
  sub: string;
  /** IDs que cada banda (1..15) escreve: Master escreve L e R juntos; AUX só um. */
  idsBanda: (b: number) => number[];
  idsOn: number[];
  desabilitado?: boolean;
}

function BandaGeq({ b, ids, desabilitado }: { b: number; ids: number[]; desabilitado: boolean }) {
  const bruto = valorDe(ids[0]!).value;
  const [arrastando, setArrastando] = useState<number | null>(null);
  const v = arrastando ?? bruto ?? EQ_GANHO_ZERO;
  return (
    <div class="geq-banda">
      <output class="geq-valor">{bruto === undefined && arrastando === null ? "—" : geqTextoDb(v)}</output>
      <input
        type="range"
        class="fader geq-slider"
        min={EQ_GANHO_MIN}
        max={EQ_GANHO_MAX}
        step={1}
        value={v}
        disabled={desabilitado || bruto === undefined}
        aria-label={`GEQ ${GEQ_FREQS[b - 1]} Hz`}
        aria-valuetext={`${geqTextoDb(v)} dB`}
        onInput={(e) => {
          const n = Number((e.target as HTMLInputElement).value);
          setArrastando(n);
          ids.forEach((id) => definir(id, n));
        }}
        onChange={() => setArrastando(null)}
        onPointerUp={() => setArrastando(null)}
        onBlur={() => setArrastando(null)}
        style={{ "--pos": `${((v - EQ_GANHO_MIN) / (EQ_GANHO_MAX - EQ_GANHO_MIN)) * 100}%` }}
      />
      <span class="geq-freq">{GEQ_FREQS[b - 1]}</span>
    </div>
  );
}

/** Equalizador gráfico de 15 bandas (±12 dB). Serve para a saída principal e para cada AUX. */
export function Geq({ titulo, sub, idsBanda, idsOn, desabilitado = false }: Props) {
  const on = valorDe(idsOn[0]!).value;
  const travado = desabilitado || !estadoLido.value;

  const zerar = async () => {
    const ok = await confirmar({
      titulo: "Zerar o GEQ?",
      texto: "As 15 bandas voltam para 0,0 dB. O som muda na hora.",
      confirmar: "Zerar GEQ",
    });
    if (!ok) return;
    for (let b = 1; b <= GEQ_BANDAS; b++) idsBanda(b).forEach((id) => definir(id, EQ_GANHO_ZERO));
    mostrarAviso("GEQ zerado (0 dB em todas as bandas).", "sucesso", 2000);
  };

  return (
    <section class="cartao">
      <header class="cartao-cabecalho">
        <div>
          <h2>{titulo}</h2>
          <span class="suave">{sub}</span>
        </div>
        <div class="linha">
          <Botao disabled={travado} onClick={() => void zerar()}>
            Zerar
          </Botao>
          <button
            type="button"
            class="botao botao-alternar"
            aria-pressed={on === 1}
            disabled={travado || on === undefined}
            onClick={() => on !== undefined && idsOn.forEach((id) => definir(id, on === 1 ? 0 : 1))}
          >
            {on === undefined ? "GEQ: —" : on === 1 ? "GEQ: ligado" : "GEQ: desligado"}
          </button>
        </div>
      </header>
      <div class="geq-grade" role="group" aria-label={titulo}>
        {Array.from({ length: GEQ_BANDAS }, (_, i) => i + 1).map((b) => (
          <BandaGeq key={b} b={b} ids={idsBanda(b)} desabilitado={travado} />
        ))}
      </div>
    </section>
  );
}
