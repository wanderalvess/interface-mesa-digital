import { useState } from "preact/hooks";
import { Botao } from "../componentes/Botao";
import { confirmar } from "../componentes/Confirmacao";
import { GEQ_BANDAS, GEQ_FREQS } from "../dominio/eq";
import { GEQ_INSERT_MAX, GEQ_INSERT_MIN, geqDoCanal, geqInsertTexto, geqLivre, gravarGanhoNoPar, lerGanhoDoPar, nomeDoGeq } from "../dominio/geqInsert";
import { IDS_GEQ_INSERT_CANAL, idGeqInsertBanda, idsGeqInsertBanco } from "../dominio/ids";
import { mostrarAviso } from "../estado/avisos";
import { definir } from "../estado/comandos";
import { valorDe } from "../estado/mesa";

function BandaGeqInsert({ g, b, desabilitado }: { g: number; b: number; desabilitado: boolean }) {
  const { id, alto } = idGeqInsertBanda(g, b);
  const palavra = valorDe(id).value;
  const [arrastando, setArrastando] = useState<number | null>(null);
  const v = arrastando ?? (palavra === undefined ? 0 : lerGanhoDoPar(palavra, alto));
  return (
    <div class="geq-banda">
      <output class="geq-valor">{palavra === undefined && arrastando === null ? "—" : geqInsertTexto(v)}</output>
      <input
        type="range"
        class="fader geq-slider"
        min={GEQ_INSERT_MIN}
        max={GEQ_INSERT_MAX}
        step={1}
        value={v}
        disabled={desabilitado || palavra === undefined}
        aria-label={`GEQ do canal ${GEQ_FREQS[b - 1]} Hz`}
        aria-valuetext={`${geqInsertTexto(v)} dB`}
        onInput={(e) => {
          const n = Number((e.target as HTMLInputElement).value);
          setArrastando(n);
          // A outra banda que mora no mesmo ID é preservada: troca-se só o byte desta.
          definir(id, gravarGanhoNoPar(valorDe(id).value ?? 0, alto, n));
        }}
        onChange={() => setArrastando(null)}
        onPointerUp={() => setArrastando(null)}
        onBlur={() => setArrastando(null)}
        style={{ "--pos": `${((v - GEQ_INSERT_MIN) / (GEQ_INSERT_MAX - GEQ_INSERT_MIN)) * 100}%` }}
      />
      <span class="geq-freq">{GEQ_FREQS[b - 1]}</span>
    </div>
  );
}

/**
 * GEQ de 15 bandas encaixado só neste canal (firmware 1.0.3). A mesa tem dois (A e B); cada um vale para um canal por vez.
 * Ligar escolhe o que estiver livre e o deixa zerado (como o app original); desligar solta o GEQ sem mexer nos ganhos.
 */
export function GeqInsertCanal({ c, travado }: { c: number; travado: boolean }) {
  const ocupados = IDS_GEQ_INSERT_CANAL.map((id) => valorDe(id).value);
  const meu = geqDoCanal(ocupados, c);
  const livre = geqLivre(ocupados);
  const semLeitura = ocupados.some((v) => v === undefined);

  const ligar = () => {
    if (livre < 0) return;
    idsGeqInsertBanco(livre).forEach((id) => definir(id, 0)); // entra zerado
    definir(IDS_GEQ_INSERT_CANAL[livre]!, c);
  };
  const desligar = () => {
    if (meu >= 0) definir(IDS_GEQ_INSERT_CANAL[meu]!, 0);
  };
  const zerar = async () => {
    if (meu < 0) return;
    const ok = await confirmar({ titulo: "Zerar o GEQ do canal?", texto: "As 15 bandas voltam para 0,0 dB. O som muda na hora.", confirmar: "Zerar GEQ" });
    if (!ok) return;
    idsGeqInsertBanco(meu).forEach((id) => definir(id, 0));
    mostrarAviso("GEQ do canal zerado.", "sucesso", 2000);
  };

  const outroUsa = (g: number) => ocupados[g] !== undefined && ocupados[g] !== 0 && ocupados[g] !== c;
  const usados = [0, 1].filter(outroUsa).map((g) => `GEQ ${nomeDoGeq(g)}: CH ${ocupados[g]}`).join(" · ");

  return (
    <section class="cartao" aria-labelledby="t-geq-insert">
      <header class="cartao-cabecalho">
        <div>
          <h2 id="t-geq-insert">GEQ do canal</h2>
          <span class="suave">
            {meu >= 0 ? `GEQ ${nomeDoGeq(meu)} encaixado neste canal. 15 bandas, ±12 dB.` : "Equalizador gráfico de 15 bandas só para este canal. A mesa tem 2 para dividir entre os canais."}
          </span>
        </div>
        <div class="linha">
          {meu >= 0 && (
            <Botao disabled={travado} onClick={() => void zerar()}>
              Zerar
            </Botao>
          )}
          <button
            type="button"
            class="botao botao-alternar"
            aria-pressed={meu >= 0}
            disabled={travado || semLeitura || (meu < 0 && livre < 0)}
            onClick={() => (meu >= 0 ? desligar() : ligar())}
          >
            {semLeitura ? "GEQ: —" : meu >= 0 ? "GEQ: ligado" : "GEQ: desligado"}
          </button>
        </div>
      </header>
      {meu < 0 && !semLeitura && livre < 0 && (
        <p class="suave" role="status">
          Os dois GEQs da mesa já estão em uso ({usados}). Desligue um deles no outro canal para usar aqui.
        </p>
      )}
      {meu >= 0 && (
        <div class="geq-grade" role="group" aria-label="GEQ do canal">
          {Array.from({ length: GEQ_BANDAS }, (_, i) => i + 1).map((b) => (
            <BandaGeqInsert key={b} g={meu} b={b} desabilitado={travado} />
          ))}
        </div>
      )}
    </section>
  );
}
