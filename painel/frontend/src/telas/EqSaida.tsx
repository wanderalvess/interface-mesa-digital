import { signal } from "@preact/signals";
import { Ajuste } from "../componentes/Ajuste";
import { Botao } from "../componentes/Botao";
import { confirmar } from "../componentes/Confirmacao";
import { CurvaEq } from "../componentes/CurvaEq";
import { Geq } from "../componentes/Geq";
import { mensagemDe } from "../componentes/useCarga";
import { eqGanhoParaDbTexto, eqQParaTexto } from "../dominio/db";
import { EQ_GANHO_ZERO, FREQ_PADRAO_MASTER, dbParaGanho, ganhoParaDb, hzTexto, type BandaEq } from "../dominio/eq";
import { IDS_GEQ_MASTER_ON, idEqMaster, idEqMasterBanda, idGeqMaster, idsCompSaida } from "../dominio/ids";
import { textoGanhoComp, textoLigado, textoMs, textoRatio, textoThreshold } from "../dominio/retornos";
import { api } from "../api/rest";
import { mostrarAviso } from "../estado/avisos";
import { definir } from "../estado/comandos";
import { estadoLido, valorDe } from "../estado/mesa";
import { irPara } from "../estado/roteador";

const BANDAS = [1, 2, 3, 4, 5, 6, 7];
const bandaAtiva = signal("3");

function bandasMaster(): BandaEq[] {
  return BANDAS.map((b) => {
    const f = valorDe(idEqMasterBanda("l", "freq", b)).value;
    const g = valorDe(idEqMasterBanda("l", "ganho", b)).value;
    const q = valorDe(idEqMasterBanda("l", "q", b)).value;
    return { b, f: f === undefined ? FREQ_PADRAO_MASTER[b - 1]! : f & 0x7fff, gDb: ganhoParaDb(g ?? EQ_GANHO_ZERO), q: (q ?? 100) / 100 };
  });
}

function CompSaida({ travado }: { travado: boolean }) {
  const on = valorDe(idsCompSaida("on")[0]!).value;
  const linhas: Array<[string, number, (v: number) => string]> = [
    ["Ratio", idsCompSaida("ratio")[0]!, textoRatio],
    ["Attack", idsCompSaida("attack")[0]!, textoMs],
    ["Release", idsCompSaida("release")[0]!, textoMs],
    ["Threshold", idsCompSaida("threshold")[0]!, textoThreshold],
    ["Ganho", idsCompSaida("gain")[0]!, textoGanhoComp],
  ];
  return (
    <section class="cartao">
      <header class="cartao-cabecalho">
        <div>
          <h2>Compressor da saída</h2>
          <span class="suave">Liga e desliga L e R juntos. Os demais valores só são mostrados.</span>
        </div>
        <button
          type="button"
          class="botao botao-alternar"
          aria-pressed={on === 1}
          disabled={travado || on === undefined}
          onClick={() => on !== undefined && idsCompSaida("on").forEach((id) => definir(id, on === 1 ? 0 : 1))}
        >
          Compressor: {textoLigado(on)}
        </button>
      </header>
      <dl class="leituras">
        {linhas.map(([rotulo, id, fmt]) => {
          const v = valorDe(id).value;
          return (
            <div key={rotulo} class="leitura">
              <dt>{rotulo}</dt>
              <dd>
                {v === undefined ? "—" : fmt(v)} <small class="suave">somente leitura</small>
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}

/** EQ da saída principal: 7 bandas (só o ganho muda daqui), bypass, filtros, GEQ e compressor. L e R andam juntos. */
export function EqSaida() {
  const lido = estadoLido.value;
  const travado = !lido;
  const bypassV = valorDe(idEqMaster("l", "bypass")).value;
  const eqAtivo = bypassV === undefined ? true : bypassV === 1; // 1 = EQ ativo, 0 = bypass (confirmado na mesa)
  const hpV = valorDe(idEqMaster("l", "hp")).value;
  const lpV = valorDe(idEqMaster("l", "lp")).value;
  const hp = hpV === undefined ? 20 : hpV & 0x7fff;
  const lp = lpV === undefined ? 20000 : lpV & 0x7fff;
  const atraso = valorDe(idEqMaster("l", "delay")).value;
  const bandas = bandasMaster();
  const ativa = bandaAtiva.value;
  const b = Number(ativa);

  const alternarBypass = () => {
    const novo = eqAtivo ? 0 : 1;
    definir(idEqMaster("l", "bypass"), novo);
    definir(idEqMaster("r", "bypass"), novo);
    mostrarAviso(`EQ da saída: ${novo === 1 ? "ativo" : "desligado (bypass)"}`, "sucesso", 2000);
  };

  const zerar = async () => {
    const ok = await confirmar({
      titulo: "Zerar ganhos do EQ?",
      texto: "Os ganhos das 7 bandas do EQ da saída principal (L e R) voltam para 0,0 dB. O som da igreja muda na hora. Abaixe o volume antes de continuar.",
      confirmar: "Zerar ganhos",
      perigo: true,
    });
    if (!ok) return;
    try {
      await api.zerarEqMaster();
      mostrarAviso("Ganhos do EQ da saída zerados (0,0 dB).", "sucesso");
    } catch (e) {
      mostrarAviso(mensagemDe(e, "Não foi possível zerar os ganhos."), "erro");
    }
  };

  return (
    <section class="tela tela-fixa tela-eq-saida" aria-labelledby="titulo-eq-saida">
      <header class="tela-cabecalho linha">
        <div>
          <Botao variante="fantasma" onClick={() => irPara("mixer")}>
            ‹ Mixer
          </Botao>
          <span class="suave"> SAÍDA PRINCIPAL L/R</span>
          <h1 id="titulo-eq-saida">EQ da saída</h1>
        </div>
        <div class="linha">
          <button type="button" class="botao botao-alternar" aria-pressed={eqAtivo} disabled={travado || bypassV === undefined} onClick={alternarBypass}>
            {eqAtivo ? "EQ ativo" : "EQ desligado (bypass)"}
          </button>
          <Botao disabled={travado} onClick={() => void zerar()}>
            Zerar ganhos
          </Botao>
        </div>
      </header>

      <section class="cartao">
        <CurvaEq
          bandas={bandas}
          hp={hp}
          lp={lp}
          ativa={ativa}
          bypass={!eqAtivo}
          arrastaFreq={false}
          aoEscolher={(x) => (bandaAtiva.value = x)}
          aoArrastar={
            travado
              ? undefined
              : (banda, _hz, db) => {
                  const v = dbParaGanho(db);
                  definir(idEqMasterBanda("l", "ganho", banda), v);
                  definir(idEqMasterBanda("r", "ganho", banda), v);
                }
          }
          rotulo="Curva do EQ da saída"
        />
        <dl class="leituras leituras-linha">
          <div class="leitura">
            <dt>Corta-graves (HP)</dt>
            <dd>{hp <= 20 ? "Desligado" : hzTexto(hp)}</dd>
          </div>
          <div class="leitura">
            <dt>Corta-agudos (LP)</dt>
            <dd>{lp >= 20000 ? "Desligado" : hzTexto(lp)}</dd>
          </div>
          <div class="leitura">
            <dt>Atraso da saída</dt>
            <dd>{atraso === undefined ? "não informado" : atraso === 0 ? "Sem atraso" : `Com atraso (valor ${atraso} na mesa)`}</dd>
          </div>
        </dl>
        <p class="suave">Arraste um ponto para cima ou para baixo para mudar o ganho. Frequência, largura e filtros são ajustados na própria mesa.</p>
      </section>

      <div class="abas" role="tablist" aria-label="Banda do EQ da saída">
        {BANDAS.map((n) => (
          <button key={n} type="button" role="tab" class="aba" aria-selected={ativa === String(n)} onClick={() => (bandaAtiva.value = String(n))}>
            Banda {n}
          </button>
        ))}
      </div>
      {b >= 1 && b <= 7 && (
        <section class="cartao">
          <h2>Banda {b}</h2>
          <p class="suave">
            Frequência: {hzTexto(bandas[b - 1]!.f)} · Largura (Q): {eqQParaTexto(valorDe(idEqMasterBanda("l", "q", b)).value)} <small>(somente leitura)</small>
          </p>
          <Ajuste id={idEqMasterBanda("l", "ganho", b)} tambem={[idEqMasterBanda("r", "ganho", b)]} rotulo="Ganho da banda (L e R)" min={380} max={620} texto={(v) => eqGanhoParaDbTexto(v)} desabilitado={travado} />
        </section>
      )}

      <Geq titulo="Equalizador gráfico (GEQ)" sub="15 bandas, ±12 dB. Vale para as saídas L e R juntas." idsBanda={(n) => [idGeqMaster("l", n), idGeqMaster("r", n)]} idsOn={IDS_GEQ_MASTER_ON} />
      <CompSaida travado={travado} />
    </section>
  );
}
