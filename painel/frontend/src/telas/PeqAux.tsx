import { useState } from "preact/hooks";
import { Ajuste } from "../componentes/Ajuste";
import { eqGanhoParaDbTexto, eqQParaTexto } from "../dominio/db";
import { textoFiltroFx } from "../dominio/efeitos";
import { freqDoX, hzDaMesa, hzTexto, valorDeHz, xDaFreq } from "../dominio/eq";
import { idHpAux, idLpAux, idPeqAux } from "../dominio/ids";
import { estadoLido, valorDe } from "../estado/mesa";

const BANDAS = [1, 2, 3, 4, 5, 6, 7];

/** HP, LP e as 7 bandas paramétricas de um retorno (escrita confirmada na mesa real em 2026-12-14). */
export function PeqAux({ k }: { k: number }) {
  const [aba, setAba] = useState("1");
  const travado = !estadoLido.value;
  const b = Number(aba);
  return (
    <section class="cartao" aria-label={`EQ paramétrico do AUX ${k}`}>
      <h3>EQ paramétrico, corta-graves e corta-agudos</h3>
      <div class="abas eq-bandas" role="tablist" aria-label="Banda do EQ do retorno">
        {["HP", "LP", ...BANDAS.map(String)].map((n) => (
          <button key={n} type="button" role="tab" class="aba" aria-selected={aba === n} onClick={() => setAba(n)}>
            {n === "HP" || n === "LP" ? n : `Banda ${n}`}
          </button>
        ))}
      </div>
      {aba === "HP" || aba === "LP" ? (
        <p aria-live="polite">
          {aba === "HP" ? "Corta-graves" : "Corta-agudos"}: <strong>{textoFiltroFx(valorDe(aba === "HP" ? idHpAux(k) : idLpAux(k)).value, aba === "HP")}</strong>
          <br />
          <small class="suave">Só leitura: a regra de ligar e desligar esse filtro na mesa não foi confirmada. Use o app original.</small>
        </p>
      ) : (
        <>
          <Ajuste
            id={idPeqAux(k, "freq", b)}
            rotulo="Frequência"
            min={0}
            max={1000}
            daMesa={(v) => xDaFreq(hzDaMesa(v), 1000)}
            paraMesa={(p) => valorDeHz(freqDoX(p, 1000))}
            texto={(v) => hzTexto(hzDaMesa(v))}
            desabilitado={travado}
          />
          <Ajuste id={idPeqAux(k, "ganho", b)} rotulo="Ganho da banda" min={380} max={620} texto={eqGanhoParaDbTexto} desabilitado={travado} />
          <Ajuste id={idPeqAux(k, "q", b)} rotulo="Largura (Q)" min={10} max={1000} step={5} texto={eqQParaTexto} desabilitado={travado} />
        </>
      )}
      <p class="suave">Vale só para este retorno. Abaixo de 100 Hz a mesa guarda a frequência em décimos de hertz; o painel já converte.</p>
    </section>
  );
}
