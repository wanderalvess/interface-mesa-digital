import { Ajuste } from "../componentes/Ajuste";
import { HP_DESLIGADO, LP_DESLIGADO, LP_MAX, LP_MIN, hpHz, hpLigado, hpParaMesa, lpHz, lpLigado, lpParaMesa, textoFiltro } from "../dominio/filtros";
import { definir } from "../estado/comandos";
import { valorDe } from "../estado/mesa";

const ULTIMA = new Map<number, number>();

/** Corta-graves (HP) ou corta-agudos (LP) de um retorno AUX, retorno FX ou canal: liga e desliga pelo valor especial da mesa (confirmado em 2026-12-14). */
export function FiltroPassa({ id, hp, travado }: { id: number; hp: boolean; travado: boolean }) {
  const v = valorDe(id).value;
  const ligado = hp ? hpLigado(v) : lpLigado(v);
  const chave = id;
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
