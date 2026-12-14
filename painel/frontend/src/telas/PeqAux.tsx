import { useState } from "preact/hooks";
import { Ajuste } from "../componentes/Ajuste";
import { eqGanhoParaDbTexto, eqQParaTexto } from "../dominio/db";
import { bandaDesligada, freqComBit, freqDoX, hzTexto, xDaFreq } from "../dominio/eq";
import { idHpAux, idLpAux, idPeqAux } from "../dominio/ids";
import { definir } from "../estado/comandos";
import { HP_MAX, HP_MIN, hpParaMesa } from "../estado/eqCanal";
import { estadoLido, lerValor, valorDe } from "../estado/mesa";

const BANDAS = [1, 2, 3, 4, 5, 6, 7];

/** Liga/desliga de um filtro pelo bit 15 da frequência (bit ligado = filtro desligado). */
function Chave({ id, rotulo, desabilitado }: { id: number; rotulo: string; desabilitado: boolean }) {
  const v = valorDe(id).value;
  const ligado = v !== undefined && !bandaDesligada(v);
  return (
    <button
      type="button"
      class="botao botao-alternar"
      aria-pressed={ligado}
      disabled={desabilitado || v === undefined}
      onClick={() => v !== undefined && definir(id, ligado ? v | 0x8000 : v & 0x7fff)}
    >
      {rotulo}: {v === undefined ? "—" : ligado ? "ligado" : "desligado"}
    </button>
  );
}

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
      {aba === "HP" ? (
        <>
          <Chave id={idHpAux(k)} rotulo="Corta-graves" desabilitado={travado} />
          <Ajuste
            id={idHpAux(k)}
            rotulo="Frequência do corta-graves"
            min={HP_MIN}
            max={HP_MAX}
            daMesa={(v) => Math.max(HP_MIN, Math.min(HP_MAX, v & 0x7fff))}
            paraMesa={(hz) => hpParaMesa(hz, !bandaDesligada(lerValor(idHpAux(k))))}
            texto={(v) => hzTexto(v & 0x7fff)}
            desabilitado={travado}
          />
        </>
      ) : aba === "LP" ? (
        <>
          <Chave id={idLpAux(k)} rotulo="Corta-agudos" desabilitado={travado} />
          <Ajuste
            id={idLpAux(k)}
            rotulo="Frequência do corta-agudos"
            min={0}
            max={1000}
            daMesa={(v) => xDaFreq(v & 0x7fff, 1000)}
            paraMesa={(p) => freqComBit(freqDoX(p, 1000), lerValor(idLpAux(k)))}
            texto={(v) => hzTexto(v & 0x7fff)}
            desabilitado={travado}
          />
        </>
      ) : (
        <>
          <Ajuste
            id={idPeqAux(k, "freq", b)}
            rotulo="Frequência"
            min={0}
            max={1000}
            daMesa={(v) => xDaFreq(v & 0x7fff, 1000)}
            paraMesa={(p) => freqComBit(freqDoX(p, 1000), lerValor(idPeqAux(k, "freq", b)))}
            texto={(v) => hzTexto(v & 0x7fff)}
            desabilitado={travado}
          />
          <Ajuste id={idPeqAux(k, "ganho", b)} rotulo="Ganho da banda" min={380} max={620} texto={eqGanhoParaDbTexto} desabilitado={travado} />
          <Ajuste id={idPeqAux(k, "q", b)} rotulo="Largura (Q)" min={10} max={1000} step={5} texto={eqQParaTexto} desabilitado={travado} />
        </>
      )}
      <p class="suave">Vale só para este retorno. Uma banda com a frequência "desligada" na mesa continua assim; use a chave do HP e do LP para ligá-los.</p>
    </section>
  );
}
