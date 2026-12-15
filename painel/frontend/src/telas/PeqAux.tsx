import { useState } from "preact/hooks";
import { Ajuste } from "../componentes/Ajuste";
import { eqGanhoParaDbTexto, eqQParaTexto } from "../dominio/db";
import { freqDoX, hzDaMesa, hzTexto, valorDeHz, xDaFreq } from "../dominio/eq";
import { HP_DESLIGADO, LP_DESLIGADO, LP_MAX, LP_MIN, hpHz, hpLigado, hpParaMesa, lpHz, lpLigado, lpParaMesa, textoFiltro } from "../dominio/filtros";
import { idHpAux, idLpAux, idPeqAux } from "../dominio/ids";
import { definir } from "../estado/comandos";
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
        <Filtro k={k} hp={aba === "HP"} travado={travado} />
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

const ULTIMA = new Map<string, number>();

/** Corta-graves (HP) ou corta-agudos (LP) do retorno: liga e desliga pelo valor especial da mesa (confirmado em 2026-12-14). */
function Filtro({ k, hp, travado }: { k: number; hp: boolean; travado: boolean }) {
  const id = hp ? idHpAux(k) : idLpAux(k);
  const v = valorDe(id).value;
  const ligado = hp ? hpLigado(v) : lpLigado(v);
  const chave = `${hp ? "hp" : "lp"}${k}`;
  if (ligado && v !== undefined) ULTIMA.set(chave, hp ? hpHz(v) : lpHz(v));
  const nome = hp ? "Corta-graves" : "Corta-agudos";
  const valorLigado = (): number => (hp ? hpParaMesa(ULTIMA.get(chave) ?? 100) : lpParaMesa(ULTIMA.get(chave) ?? 8000));
  return (
    <>
      <header class="cartao-cabecalho">
        <h4>{nome}: {textoFiltro(v, hp)}</h4>
        <button
          type="button"
          class="botao botao-alternar"
          aria-pressed={ligado}
          disabled={travado || v === undefined}
          onClick={() => definir(id, ligado ? (hp ? HP_DESLIGADO : LP_DESLIGADO) : valorLigado())}
        >
          {v === undefined ? `${nome}: —` : ligado ? `${nome}: ligado` : `${nome}: desligado`}
        </button>
      </header>
      <Ajuste
        id={id}
        rotulo={`Frequência do ${hp ? "corta-graves" : "corta-agudos"}`}
        min={hp ? 20 : LP_MIN}
        max={hp ? 400 : LP_MAX}
        daMesa={(x) => (hp ? hpHz(x) : lpHz(x))}
        paraMesa={(hz) => (hp ? hpParaMesa(hz) : lpParaMesa(hz))}
        texto={(x) => textoFiltro(x, hp)}
        desabilitado={travado || !ligado}
      />
      <small class="suave">Desligado, a mesa não guarda a frequência: ao ligar de novo o painel volta à última usada.</small>
    </>
  );
}
