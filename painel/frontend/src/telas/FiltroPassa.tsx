import { Ajuste } from "../componentes/Ajuste";
import { INCLINACOES_FILTRO, TIPOS_FILTRO, HP_DESLIGADO, LP_DESLIGADO, LP_MAX, LP_MIN, hpHz, hpLigado, hpParaMesa, lpHz, lpLigado, lpParaMesa, textoFiltro, inclinacaoDoModo, modoParaMesa, modoValido, textoInclinacaoFiltro, tipoDoModo, type InclinacaoFiltro } from "../dominio/filtros";
import { definir } from "../estado/comandos";
import { valorDe } from "../estado/mesa";

const ULTIMA = new Map<number, number>();

/** Corta-graves (HP) ou corta-agudos (LP) de um retorno AUX, retorno FX ou canal: liga e desliga pelo valor especial da mesa (confirmado em 2026-12-14). */
export function ModoFiltro({ idModo, hp, travado }: { idModo: number; hp: boolean; travado: boolean }) {
  const m = valorDe(idModo).value;
  const lido = modoValido(m, hp);
  const tipo = lido && m !== undefined ? tipoDoModo(m, hp) : 0;
  const inc = lido && m !== undefined ? inclinacaoDoModo(m, hp) : 24;
  const nome = hp ? "corta-graves" : "corta-agudos";
  return (
    <div class="linha-filtro-modo">
      <label>
        Tipo do {nome}{" "}
        <select class="seletor" disabled={travado || !lido} value={lido ? String(tipo) : ""} onChange={(e) => definir(idModo, modoParaMesa(Number((e.currentTarget as HTMLSelectElement).value), inc, hp))}>
          {!lido && <option value="">—</option>}
          {TIPOS_FILTRO.map((t, i) => <option key={t} value={String(i)}>{t}</option>)}
        </select>
      </label>{" "}
      <label>
        Inclinação do {nome}{" "}
        <select class="seletor" disabled={travado || !lido} value={lido ? String(inc) : ""} onChange={(e) => definir(idModo, modoParaMesa(tipo, Number((e.currentTarget as HTMLSelectElement).value) as InclinacaoFiltro, hp))}>
          {!lido && <option value="">—</option>}
          {INCLINACOES_FILTRO.map((i) => <option key={i} value={String(i)}>{textoInclinacaoFiltro(i)}</option>)}
        </select>
      </label>
    </div>
  );
}

export function FiltroPassa({ id, hp, travado, idModo }: { id: number; hp: boolean; travado: boolean; idModo?: number }) {
  const v = valorDe(id).value;
  const ligado = hp ? hpLigado(v) : lpLigado(v);
  const chave = id;
  // Perto da ponta é o caminho de desligar arrastando na curva: não vira a "última frequência usada".
  if (ligado && v !== undefined && (hp ? hpHz(v) > 25 : lpHz(v) < 18000)) ULTIMA.set(chave, hp ? hpHz(v) : lpHz(v));
  const nome = hp ? "Corta-graves" : "Corta-agudos";
  const valorLigado = (): number => (hp ? hpParaMesa(ULTIMA.get(chave) ?? 100) : lpParaMesa(ULTIMA.get(chave) ?? 8000));
  return (
    <>
      <header class="cartao-cabecalho">
        <h4>{nome}{ligado && `: ${textoFiltro(v, hp)}`}</h4>
        <button
          type="button"
          class="botao botao-alternar"
          aria-pressed={ligado}
          disabled={travado || v === undefined}
          aria-label={v === undefined ? `${nome}: —` : ligado ? `${nome}: ligado` : `${nome}: desligado`}
          onClick={() => definir(id, ligado ? (hp ? HP_DESLIGADO : LP_DESLIGADO) : valorLigado())}
        >
          {v === undefined ? "—" : ligado ? "Ligado" : "Desligado"}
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
      {idModo !== undefined && <ModoFiltro idModo={idModo} hp={hp} travado={travado} />}
      <small class="suave">Desligado, a mesa não guarda a frequência: ao ligar de novo o painel volta à última usada.</small>
    </>
  );
}
