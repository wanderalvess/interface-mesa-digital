import { useState } from "preact/hooks";
import { Ajuste, Interruptor } from "../componentes/Ajuste";
import { Botao } from "../componentes/Botao";
import { CurvaCompressor } from "../componentes/CurvaCompressor";
import { PainelGate } from "../componentes/PainelGate";
import { ratioDaMesa } from "../dominio/compressor";
import { ATRASO_CANAL_MAX, atrasoParaMsTexto, compGanhoParaDb, compRatioParaTexto, compThresholdParaDb, dbParaCompThreshold, eqGanhoParaDbTexto, eqQParaTexto, gateThresholdParaDb } from "../dominio/db";
import { hzDoX, hzDaMesa, hzTexto, valorDeHz, xDaFreq } from "../dominio/eq";
import { idDigiProc } from "../dominio/ids";
import { faseTexto, panTexto } from "../dominio/mixer";
import { definir } from "../estado/comandos";
import { estadoLido, valorDe } from "../estado/mesa";
import { FiltroPassa } from "./FiltroPassa";
import { escalaDeTempo } from "../dominio/gate";

/** Tempos do gate: controle mais fino nos valores curtos. */
const DECAIMENTO = escalaDeTempo(5, 5000);
const ESPERA = escalaDeTempo(0, 2000);

const sinal = (db: number, casas = 1): string => `${db > 0 ? "+" : ""}${db.toFixed(casas).replace(".", ",")} dB`.replace("-", "−");
const msTexto = (v: number): string => `${(v / 10).toFixed(1).replace(".", ",")} ms`;
const ABAS = ["Entrada", "Gate", "Compressor", "EQ"] as const;
const BANDAS = [1, 2, 3, 4];

function Entrada({ lido }: { lido: boolean }) {
  const atraso = valorDe(idDigiProc("atraso")).value;
  const fase = valorDe(idDigiProc("fase")).value;
  const passoAtraso = (delta: number) => {
    if (atraso === undefined) return;
    definir(idDigiProc("atraso"), Math.max(0, Math.min(ATRASO_CANAL_MAX, atraso + delta)));
  };
  return (
    <section class="cartao">
      <h2>Entrada do DIGI</h2>
      <Ajuste id={idDigiProc("pan")} rotulo="Panorâmico (pan)" min={0} max={200} texto={panTexto} desabilitado={!lido} />
      <div class="linha-passos">
        <span>Atraso</span>
        <Botao aria-label="Diminuir 1 ms" disabled={!lido || atraso === undefined || atraso <= 0} onClick={() => passoAtraso(-10)}>
          −1
        </Botao>
        <Botao aria-label="Diminuir 0,1 ms" disabled={!lido || atraso === undefined || atraso <= 0} onClick={() => passoAtraso(-1)}>
          −0,1
        </Botao>
        <output class="ajuste-valor">{atraso === undefined ? "—" : atrasoParaMsTexto(atraso)}</output>
        <Botao aria-label="Aumentar 0,1 ms" disabled={!lido || atraso === undefined || atraso >= ATRASO_CANAL_MAX} onClick={() => passoAtraso(1)}>
          +0,1
        </Botao>
        <Botao aria-label="Aumentar 1 ms" disabled={!lido || atraso === undefined || atraso >= ATRASO_CANAL_MAX} onClick={() => passoAtraso(10)}>
          +1
        </Botao>
      </div>
      <div class="linha">
        <button type="button" class="botao botao-alternar" aria-pressed={fase === 0} disabled={!lido || fase === undefined} onClick={() => fase !== undefined && definir(idDigiProc("fase"), fase === 1 ? 0 : 1)}>
          {faseTexto(fase)}
        </button>
      </div>
    </section>
  );
}

function Gate({ lido }: { lido: boolean }) {
  return (
    <section class="cartao">
      <header class="cartao-cabecalho">
        <h2>Gate (porta de ruído)</h2>
        <Interruptor ids={[idDigiProc("gate")]} rotulo="Ligar o gate do DIGI" desabilitado={!lido} />
      </header>
      <PainelGate
        entrada={25}
        travado={!lido}
        ids={{ liga: idDigiProc("gate"), limiar: idDigiProc("gate_threshold"), ataque: idDigiProc("gate_attack"), espera: idDigiProc("gate_hold"), decaimento: idDigiProc("gate_decay") }}
      />
      <div class="gate-caixas">
        <Ajuste
          id={idDigiProc("gate_threshold")}
          rotulo="Limiar (threshold)"
          min={-80}
          max={0}
          daMesa={(v) => gateThresholdParaDb(v)}
          paraMesa={(db) => Math.round(-db)}
          texto={(v) => `${gateThresholdParaDb(v)} dB`.replace("-", "−")}
          desabilitado={!lido}
        />
        <Ajuste id={idDigiProc("gate_attack")} rotulo="Ataque (attack)" min={0} max={200} texto={(v) => `${v} ms`} desabilitado={!lido} />
        <Ajuste id={idDigiProc("gate_decay")} rotulo="Decaimento (decay)" {...DECAIMENTO} texto={(v) => `${v} ms`} desabilitado={!lido} />
        <Ajuste id={idDigiProc("gate_hold")} rotulo="Espera (hold)" {...ESPERA} texto={(v) => `${v} ms`} desabilitado={!lido} />
      </div>
    </section>
  );
}

function Compressor({ lido }: { lido: boolean }) {
  return (
    <section class="cartao">
      <header class="cartao-cabecalho">
        <h2>Compressor</h2>
        <Interruptor ids={[idDigiProc("compressor")]} rotulo="Ligar o compressor do DIGI" desabilitado={!lido} />
      </header>
      <div class="digi-comp-corpo">
      <CurvaCompressor
        limiarDb={compThresholdParaDb(valorDe(idDigiProc("comp_threshold")).value ?? 0)}
        ratio={ratioDaMesa(valorDe(idDigiProc("comp_ratio")).value ?? 100)}
        ganhoDb={compGanhoParaDb(valorDe(idDigiProc("comp_ganho")).value)}
        ligado={Boolean(valorDe(idDigiProc("compressor")).value)}
      />
        <div class="digi-comp-ajustes">
          <Ajuste id={idDigiProc("comp_threshold")} rotulo="Limiar" min={-80} max={0} step={0.5} daMesa={compThresholdParaDb} paraMesa={(db) => dbParaCompThreshold(db, 80)} texto={(v) => sinal(compThresholdParaDb(v))} desabilitado={!lido} />
          <Ajuste
        id={idDigiProc("comp_ratio")}
        rotulo="Razão (ratio)"
        min={100}
        max={4000}
        daMesa={(v) => Math.min(v, 4000)}
        paraMesa={(p) => Math.round(p)}
        texto={compRatioParaTexto}
        desabilitado={!lido}
      />
          <Ajuste id={idDigiProc("comp_attack")} rotulo="Ataque" min={1} max={10000} texto={msTexto} desabilitado={!lido} />
          <Ajuste id={idDigiProc("comp_release")} rotulo="Liberação" min={50} max={50000} step={50} texto={msTexto} desabilitado={!lido} />
          <Ajuste id={idDigiProc("comp_ganho")} rotulo="Ganho de saída" min={1200} max={1400} texto={(v) => sinal(compGanhoParaDb(v))} desabilitado={!lido} />
        </div>
      </div>
    </section>
  );
}

function Eq({ lido }: { lido: boolean }) {
  const [banda, setBanda] = useState(1);
  const bypassV = valorDe(idDigiProc("eq_bypass")).value;
  const eqAtivo = bypassV === undefined ? true : bypassV === 1; // 1 = EQ ativo, 0 = bypass (como no canal e no Master)
  return (
    <div class="digi-proc-eq">
      <section class="cartao">
        <header class="cartao-cabecalho">
          <h2>Equalizador do DIGI</h2>
          <button
            type="button"
            class="botao botao-alternar"
            aria-pressed={eqAtivo}
            disabled={!lido || bypassV === undefined}
            onClick={() => definir(idDigiProc("eq_bypass"), eqAtivo ? 0 : 1)}
          >
            {eqAtivo ? "EQ ativo" : "EQ desligado (bypass)"}
          </button>
        </header>
        <div class="abas" role="tablist" aria-label="Banda do EQ do DIGI">
          {BANDAS.map((n) => (
            <button key={n} type="button" role="tab" class="aba" aria-selected={banda === n} onClick={() => setBanda(n)}>
              Banda {n}
            </button>
          ))}
        </div>
        <Ajuste
          id={idDigiProc(`eq_freq_${banda}`)}
          rotulo="Frequência"
          min={0}
          max={1000}
          daMesa={(v) => xDaFreq(hzDaMesa(v), 1000)}
          paraMesa={(p) => valorDeHz(hzDoX(p, 1000))}
          texto={(v) => hzTexto(hzDaMesa(v))}
          desabilitado={!lido}
        />
        <Ajuste id={idDigiProc(`eq_ganho_${banda}`)} rotulo="Ganho da banda" min={380} max={620} texto={(v) => eqGanhoParaDbTexto(v)} desabilitado={!lido} />
        <Ajuste id={idDigiProc(`eq_q_${banda}`)} rotulo="Largura (Q)" min={10} max={1000} step={5} texto={eqQParaTexto} desabilitado={!lido} />
      </section>
      <div class="digi-proc-filtros">
        <section class="cartao">
          <FiltroPassa id={idDigiProc("hp_freq")} idModo={idDigiProc("hp_modo")} hp travado={!lido} />
        </section>
        <section class="cartao">
          <FiltroPassa id={idDigiProc("lp_freq")} idModo={idDigiProc("lp_modo")} hp={false} travado={!lido} />
        </section>
      </div>
    </div>
  );
}

/** Gate, compressor e EQ do DIGI (entrada digital, estéreo). Cada ajuste vai para o L e o R juntos, como no app original. */
export function DigiProc() {
  const [aba, setAba] = useState<(typeof ABAS)[number]>("Entrada");
  const lido = estadoLido.value;
  return (
    <div class="digi-proc">
      <div class="abas" role="tablist" aria-label="Processamento do DIGI">
        {ABAS.map((a) => (
          <button key={a} type="button" role="tab" class="aba" aria-selected={aba === a} onClick={() => setAba(a)}>
            {a}
          </button>
        ))}
      </div>
      <p class="suave digi-proc-aviso">Vale para o DIGI L e R juntos. Mude devagar com a mídia tocando: o som muda na hora.</p>
      {aba === "Entrada" ? <Entrada lido={lido} /> : aba === "Gate" ? <Gate lido={lido} /> : aba === "Compressor" ? <Compressor lido={lido} /> : <Eq lido={lido} />}
    </div>
  );
}
