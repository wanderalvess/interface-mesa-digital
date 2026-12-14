import { useRef, useState } from "preact/hooks";
import { Ajuste } from "../componentes/Ajuste";
import { eqGanhoParaDbTexto, eqQParaTexto } from "../dominio/db";
import { hzDaBandaFx, nomeDoEfeito, paramsDoEfeito, temTap, textoFiltroFx, textoHzFx, valorDaBandaFx, valorDoTap } from "../dominio/efeitos";
import { freqDoX, xDaFreq } from "../dominio/eq";
import { idFxP1, idFxP2, idFxPeq, idFxPeqBypass, idFxPeqHp, idFxPeqLp, idFxTipo } from "../dominio/ids";
import { definir } from "../estado/comandos";
import { estadoLido, valorDe } from "../estado/mesa";

const ABAS = ["HP", "LP", "LOW", "L MID", "H MID", "HIGH"];

/** Frequência de uma banda do PEQ (80,0 Hz fica guardado como 33568: bit 15 + décimos de hertz). */
function FreqBandaFx({ id, desabilitado }: { id: number; desabilitado: boolean }) {
  return (
    <Ajuste id={id} rotulo="Frequência" min={0} max={1000} daMesa={(v) => xDaFreq(hzDaBandaFx(v), 1000)}
      paraMesa={(p) => valorDaBandaFx(freqDoX(p, 1000))} texto={(v) => textoHzFx(hzDaBandaFx(v))} desabilitado={desabilitado} />
  );
}

/** Parâmetros do efeito e TAP TEMPO. O tipo do efeito continua sendo escolhido na própria mesa. */
function ParametrosEfeito({ n }: { n: number }) {
  const travado = !estadoLido.value;
  const tipo = valorDe(idFxTipo(n)).value;
  const params = paramsDoEfeito(n, tipo);
  const ultimoToque = useRef<number | null>(null);
  const [aviso, setAviso] = useState("");
  const tocar = () => {
    const agora = performance.now();
    const antes = ultimoToque.current;
    ultimoToque.current = agora;
    if (antes === null || agora - antes > 2000) {
      setAviso("Toque de novo no ritmo desejado.");
      return;
    }
    const max = params?.[0].max ?? 135;
    const v = valorDoTap(agora - antes, max);
    definir(idFxP1(n), v);
    setAviso(`Tempo ajustado: ${v * 5} ms.`);
  };
  return (
    <section class="cartao" aria-label={`Efeito do FX${n}`}>
      <h3>Efeito: {nomeDoEfeito(n, tipo)}</h3>
      {params ? (
        <>
          <Ajuste id={idFxP1(n)} rotulo={params[0].rotulo} min={0} max={params[0].max} texto={params[0].texto} desabilitado={travado} />
          <Ajuste id={idFxP2(n)} rotulo={params[1].rotulo} min={0} max={params[1].max} texto={params[1].texto} desabilitado={travado} />
        </>
      ) : (
        <p class="suave">Esperando a mesa informar o efeito.</p>
      )}
      {temTap(n, tipo) && (
        <>
          <button type="button" class="botao" disabled={travado} onClick={tocar}>
            TAP TEMPO
          </button>
          <p class="suave" aria-live="polite">{aviso || "Dois toques seguidos (até 2 s entre eles) ajustam o tempo do eco."}</p>
        </>
      )}
      <p class="suave">Para trocar o tipo do efeito, use a mesa ou o app original. Os valores de cada tipo ficam guardados na mesa.</p>
    </section>
  );
}

/** EQ do retorno FX: HP, LP e 4 bandas (mapeado em 2026-12-14). */
function PeqFx({ n }: { n: number }) {
  const [aba, setAba] = useState("LOW");
  const travado = !estadoLido.value;
  const b = ABAS.indexOf(aba) - 1; // LOW = 1
  const byp = valorDe(idFxPeqBypass(n)).value;
  return (
    <section class="cartao" aria-label={`EQ do retorno FX${n}`}>
      <h3>EQ do retorno</h3>
      <button type="button" class="botao botao-alternar" aria-pressed={byp === 1} disabled={travado || byp === undefined}
        onClick={() => byp !== undefined && definir(idFxPeqBypass(n), byp === 1 ? 0 : 1)}>
        EQ: {byp === undefined ? "—" : byp === 1 ? "ativo" : "desligado"}
      </button>
      <div class="abas eq-bandas" role="tablist" aria-label="Banda do EQ do retorno FX">
        {ABAS.map((a) => (
          <button key={a} type="button" role="tab" class="aba" aria-selected={aba === a} onClick={() => setAba(a)}>
            {a}
          </button>
        ))}
      </div>
      {aba === "HP" || aba === "LP" ? (
        <p aria-live="polite">
          {aba === "HP" ? "Corta-graves" : "Corta-agudos"}: <strong>{textoFiltroFx(valorDe(aba === "HP" ? idFxPeqHp(n) : idFxPeqLp(n)).value, aba === "HP")}</strong>
          <br />
          <small class="suave">Só leitura: o painel ainda não escreve nos filtros do retorno FX (a regra de ligar e desligar não foi confirmada). Use o app original.</small>
        </p>
      ) : (
        <>
          <FreqBandaFx id={idFxPeq(n, "freq", b)} desabilitado={travado} />
          <Ajuste id={idFxPeq(n, "ganho", b)} rotulo="Ganho da banda" min={380} max={620} texto={eqGanhoParaDbTexto} desabilitado={travado} />
          <Ajuste id={idFxPeq(n, "q", b)} rotulo="Largura (Q)" min={10} max={1000} step={5} texto={eqQParaTexto} desabilitado={travado} />
        </>
      )}
      <p class="suave">O tipo do filtro (Butterworth, Bessel…) e a inclinação ainda se escolhem no app original.</p>
    </section>
  );
}

export function EfeitoFx({ n }: { n: number }) {
  return (
    <>
      <ParametrosEfeito n={n} />
      <PeqFx n={n} />
    </>
  );
}
