import { signal } from "@preact/signals";
import { useEffect, useState } from "preact/hooks";
import type { LeituraRta } from "../api/tipos";
import { Ajuste } from "../componentes/Ajuste";
import { Botao } from "../componentes/Botao";
import { confirmar } from "../componentes/Confirmacao";
import { CurvaEq } from "../componentes/CurvaEq";
import { Geq } from "../componentes/Geq";
import { mensagemDe } from "../componentes/useCarga";
import { ATRASO_CANAL_MAX, atrasoParaMsTexto, compThresholdParaDb, dbParaCompThreshold, eqGanhoParaDbTexto, eqQParaTexto } from "../dominio/db";
import { EQ_GANHO_ZERO, FREQ_PADRAO_MASTER, dbParaGanho, ganhoParaDb, hzTexto, type BandaEq } from "../dominio/eq";
import { IDS_GEQ_MASTER_ON, idEqMaster, idEqMasterBanda, idGeqMaster, idsCompSaida } from "../dominio/ids";
import { textoGanhoComp, textoLigado, textoMs, textoRatio, textoThreshold } from "../dominio/retornos";
import { api } from "../api/rest";
import { mostrarAviso } from "../estado/avisos";
import { definir } from "../estado/comandos";
import { estadoLido, valorDe } from "../estado/mesa";
import { modoDireto } from "../estado/modoDireto";
import { irPara } from "../estado/roteador";

const BANDAS = [1, 2, 3, 4, 5, 6, 7];
const bandaAtiva = signal("3");

/** RTA por trás da curva: só LÊ o RTA que já está ligado na tela Medição (não liga nem desliga nada). */
function useRtaAoFundo(ligado: boolean): { leitura: LeituraRta | null; aviso: string } {
  const [leitura, setLeitura] = useState<LeituraRta | null>(null);
  const [aviso, setAviso] = useState("");
  useEffect(() => {
    if (!ligado) {
      setLeitura(null);
      setAviso("");
      return;
    }
    let vivo = true;
    const ler = async () => {
      try {
        const d = await api.rtaLer();
        if (vivo) {
          setLeitura(d);
          setAviso("");
        }
      } catch {
        if (vivo) {
          setLeitura(null);
          setAviso("Ligue o RTA na tela Medição primeiro.");
        }
      }
    };
    void ler();
    const t = setInterval(() => void ler(), 250);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [ligado]);
  return { leitura, aviso };
}

/** Lado que a tela mostra e edita: "lr" mexe nos dois (mostra o L), "l" ou "r" só no escolhido. */
type Lado = "lr" | "l" | "r";
const lado = signal<Lado>("lr");
const ladoLeitura = (): "l" | "r" => (lado.value === "r" ? "r" : "l");
const ladosEscrita = (): Array<"l" | "r"> => (lado.value === "lr" ? ["l", "r"] : [lado.value]);
const textoLado = () => (lado.value === "lr" ? "L e R" : lado.value.toUpperCase());

function bandasMaster(): BandaEq[] {
  return BANDAS.map((b) => {
    const f = valorDe(idEqMasterBanda(ladoLeitura(), "freq", b)).value;
    const g = valorDe(idEqMasterBanda(ladoLeitura(), "ganho", b)).value;
    const q = valorDe(idEqMasterBanda(ladoLeitura(), "q", b)).value;
    return { b, f: f === undefined ? FREQ_PADRAO_MASTER[b - 1]! : f & 0x7fff, gDb: ganhoParaDb(g ?? EQ_GANHO_ZERO), q: (q ?? 100) / 100 };
  });
}

function CompSaida({ travado }: { travado: boolean }) {
  const on = valorDe(idsCompSaida("on")[0]!).value;
  const ratio = valorDe(idsCompSaida("ratio")[0]!).value;
  // L e R recebem o mesmo valor (o primeiro ID é o L, o segundo o R).
  const par = (campo: "attack" | "release" | "threshold" | "gain") => ({ id: idsCompSaida(campo)[0]!, tambem: idsCompSaida(campo).slice(1) });
  return (
    <section class="cartao">
      <header class="cartao-cabecalho">
        <div>
          <h2>Compressor da saída</h2>
          <span class="suave">Vale para L e R juntos. A razão (ratio) só é mostrada; o resto pode ser ajustado aqui.</span>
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
        <div class="leitura">
          <dt>Ratio</dt>
          <dd>
            {ratio === undefined ? "—" : textoRatio(ratio)} <small class="suave">somente leitura</small>
          </dd>
        </div>
      </dl>
      <Ajuste {...par("threshold")} rotulo="Limiar (threshold)" min={-80} max={0} step={0.5} daMesa={compThresholdParaDb} paraMesa={(db) => dbParaCompThreshold(db, 80)} texto={textoThreshold} desabilitado={travado} />
      <Ajuste {...par("attack")} rotulo="Ataque (attack)" min={30} max={10000} step={10} texto={textoMs} desabilitado={travado} />
      <Ajuste {...par("release")} rotulo="Liberação (release)" min={100} max={50000} step={100} texto={textoMs} desabilitado={travado} />
      <Ajuste {...par("gain")} rotulo="Ganho de saída" min={1200} max={1400} texto={textoGanhoComp} desabilitado={travado} />
    </section>
  );
}

/** EQ da saída principal: 7 bandas (só o ganho muda daqui), bypass, filtros, GEQ e compressor. Escolha L, R ou L+R (os dois juntos). */
export function EqSaida() {
  const [mostrarRta, setMostrarRta] = useState(false);
  const rta = useRtaAoFundo(mostrarRta);
  const lido = estadoLido.value;
  const travado = !lido;
  const bypassV = valorDe(idEqMaster(ladoLeitura(), "bypass")).value;
  const eqAtivo = bypassV === undefined ? true : bypassV === 1; // 1 = EQ ativo, 0 = bypass (confirmado na mesa)
  const hpV = valorDe(idEqMaster(ladoLeitura(), "hp")).value;
  const lpV = valorDe(idEqMaster(ladoLeitura(), "lp")).value;
  const hp = hpV === undefined ? 20 : hpV & 0x7fff;
  const lp = lpV === undefined ? 20000 : lpV & 0x7fff;
  const atraso = valorDe(idEqMaster(ladoLeitura(), "delay")).value;
  const bandas = bandasMaster();
  const ativa = bandaAtiva.value;
  const b = Number(ativa);

  const passoAtraso = (delta: number) => {
    if (atraso === undefined) return;
    const novo = Math.max(0, Math.min(ATRASO_CANAL_MAX, atraso + delta));
    for (const l of ladosEscrita()) definir(idEqMaster(l, "delay"), novo);
  };

  const alternarBypass = () => {
    const novo = eqAtivo ? 0 : 1;
    for (const l of ladosEscrita()) definir(idEqMaster(l, "bypass"), novo);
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
          {!modoDireto.value && (
            <button type="button" class="botao botao-alternar" aria-pressed={mostrarRta} onClick={() => setMostrarRta(!mostrarRta)}>
              {mostrarRta ? "RTA ao fundo: ligado" : "Mostrar RTA ao fundo"}
            </button>
          )}
        </div>
      </header>

      <div class="abas abas-segmento" role="group" aria-label="Lado da saída">
        {(["lr", "l", "r"] as const).map((x) => (
          <button key={x} type="button" class="aba" aria-pressed={lado.value === x} onClick={() => (lado.value = x)}>
            {x === "lr" ? "L + R" : x.toUpperCase()}
          </button>
        ))}
      </div>

      <section class="cartao">
        {rta.aviso && <p class="suave" role="status">{rta.aviso}</p>}
        <CurvaEq
          rta={rta.leitura}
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
                  for (const l of ladosEscrita()) definir(idEqMasterBanda(l, "ganho", banda), v);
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
            <dt>Atraso da saída ({textoLado()})</dt>
            <dd>{atraso === undefined ? "não informado" : atraso === 0 ? "Sem atraso" : atrasoParaMsTexto(atraso)}</dd>
          </div>
        </dl>
        <div class="linha-passos" role="group" aria-label="Atraso da saída">
          <span>Atraso</span>
          {([[-10, "−1", "Diminuir 1 ms"], [-1, "−0,1", "Diminuir 0,1 ms"], [1, "+0,1", "Aumentar 0,1 ms"], [10, "+1", "Aumentar 1 ms"]] as const).map(([d, txt, rot]) => (
            <Botao key={rot} aria-label={rot} disabled={travado || atraso === undefined} onClick={() => passoAtraso(d)}>
              {txt}
            </Botao>
          ))}
          <Botao aria-label="Zerar o atraso" disabled={travado || atraso === undefined || atraso === 0} onClick={() => ladosEscrita().forEach((l) => definir(idEqMaster(l, "delay"), 0))}>
            Zerar
          </Botao>
        </div>
        <p class="suave">O atraso vai de 0 a 10,0 ms e muda o som das caixas na hora (serve para alinhar caixas de apoio). Mude devagar.</p>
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
            Frequência: {hzTexto(bandas[b - 1]!.f)} · Largura (Q): {eqQParaTexto(valorDe(idEqMasterBanda(ladoLeitura(), "q", b)).value)} <small>(somente leitura)</small>
          </p>
          <Ajuste key={`${lado.value}${b}`} id={idEqMasterBanda(ladosEscrita()[0]!, "ganho", b)} tambem={ladosEscrita().slice(1).map((l) => idEqMasterBanda(l, "ganho", b))} rotulo={`Ganho da banda (${textoLado()})`} min={380} max={620} texto={(v) => eqGanhoParaDbTexto(v)} desabilitado={travado} />
        </section>
      )}

      <Geq titulo="Equalizador gráfico (GEQ)" sub={`15 bandas, ±12 dB. Vale para: ${textoLado()}.`} idsBanda={(n) => ladosEscrita().map((l) => idGeqMaster(l, n))} idsOn={IDS_GEQ_MASTER_ON} />
      <CompSaida travado={travado} />
    </section>
  );
}
