import { signal } from "@preact/signals";
import { useEffect, useState } from "preact/hooks";
import type { LeituraRta } from "../api/tipos";
import { FS_PADRAO, espectroTercoOitava } from "../dominio/rta";
import { CapturaMicrofone } from "../estado/microfone";
import { Ajuste } from "../componentes/Ajuste";
import { Botao } from "../componentes/Botao";
import { confirmar } from "../componentes/Confirmacao";
import { CurvaEq, corDaBanda } from "../componentes/CurvaEq";
import { Geq } from "../componentes/Geq";
import { FiltroPassa } from "./FiltroPassa";
import { mensagemDe } from "../componentes/useCarga";
import { ATRASO_CANAL_MAX, atrasoParaMsTexto, compThresholdParaDb, dbParaCompThreshold, eqGanhoParaDbTexto, eqQParaTexto } from "../dominio/db";
import { hpHz, hpLigado, lpHz, lpLigado } from "../dominio/filtros";
import { EQ_GANHO_ZERO, FREQ_PADRAO_MASTER, dbParaGanho, ganhoParaDb, hzDaMesa, hzTexto, type BandaEq } from "../dominio/eq";
import { IDS_GEQ_MASTER_ON, ID_LINK_MAIN, idEqMaster, idEqMasterBanda, idGeqMaster, idsCompSaida } from "../dominio/ids";
import { textoGanhoComp, textoLigado, textoMs, textoRatio, textoThreshold } from "../dominio/retornos";
import { api } from "../api/rest";
import { zerarEqMaster } from "../estado/controlador";
import { RenomearMaster } from "../componentes/RenomearMaster";
import { BIT_LINK_MAIN } from "../estado/linkMaster";
import { mostrarAviso } from "../estado/avisos";
import { definir } from "../estado/comandos";
import { estadoLido, nomes, valorDe } from "../estado/mesa";
import { admin } from "../estado/sessao";
import { modoDireto } from "../estado/modoDireto";

const BANDAS = [1, 2, 3, 4, 5, 6, 7];
const bandaAtiva = signal("3");

type Secao = "eq" | "geq" | "comp" | "atraso";
const SECOES: ReadonlyArray<{ id: Secao; rotulo: string }> = [
  { id: "eq", rotulo: "Paramétrico" },
  { id: "geq", rotulo: "Gráfico (GEQ)" },
  { id: "comp", rotulo: "Compressor" },
  { id: "atraso", rotulo: "Atraso e filtros" },
];
/** As quatro seções ficam todas montadas; só a escolhida aparece (assim nada perde o que estava sendo arrastado). */
const secao = signal<Secao>("eq");

/**
 * RTA por trás da curva. Com o PC, só LÊ o RTA que já está ligado na tela Medição (não liga nem desliga nada).
 * No app direto, usa o microfone do próprio aparelho enquanto o botão estiver ligado e o solta ao desligar ou sair da tela.
 */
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
    if (modoDireto.peek()) {
      const captura = new CapturaMicrofone();
      let t: ReturnType<typeof setInterval> | null = null;
      captura.iniciar().then(
        () => {
          if (!vivo) return void captura.parar();
          t = setInterval(() => {
            const e = espectroTercoOitava(captura.ler(), FS_PADRAO);
            setLeitura({ centros: e.centros, db: e.db, pico_dbfs: e.pico_dbfs });
          }, 250);
        },
        () => vivo && setAviso("Não foi possível ligar o microfone deste aparelho. Confira a permissão de microfone do app."),
      );
      return () => {
        vivo = false;
        if (t) clearInterval(t);
        void captura.parar();
      };
    }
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
/** Com o LINK L&R ligado na mesa, ganhos e liga/desliga do EQ valem para os dois lados, seja qual for o escolhido. */
const linkNaMesa = () => ((valorDe(ID_LINK_MAIN).value ?? 0) & BIT_LINK_MAIN) !== 0;
const ladoDoEq = (): Lado => (linkNaMesa() ? "lr" : lado.value);
const ladosDoEq = (): Array<"l" | "r"> => (linkNaMesa() ? ["l", "r"] : ladosEscrita());
const textoLadoDoEq = () => (ladoDoEq() === "lr" ? "L e R" : textoLado());

function bandasMaster(): BandaEq[] {
  return BANDAS.map((b) => {
    const f = valorDe(idEqMasterBanda(ladoLeitura(), "freq", b)).value;
    const g = valorDe(idEqMasterBanda(ladoLeitura(), "ganho", b)).value;
    const q = valorDe(idEqMasterBanda(ladoLeitura(), "q", b)).value;
    return { b, f: f === undefined ? FREQ_PADRAO_MASTER[b - 1]! : hzDaMesa(f), gDb: ganhoParaDb(g ?? EQ_GANHO_ZERO), q: (q ?? 100) / 100 };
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

/** Corta-graves/corta-agudos da saída: um lado por vez (L ou R); com L+R escolhido ficam travados para não gravar num lado só sem querer. */
function FiltroEscrita({ hp, travado }: { hp: boolean; travado: boolean }) {
  const id = idEqMaster(ladoLeitura(), hp ? "hp" : "lp");
  const idModo = idEqMaster(ladoLeitura(), hp ? "hp_modo" : "lp_modo");
  return <FiltroPassa id={id} idModo={idModo} hp={hp} travado={travado || lado.value === "lr"} />;
}

/** EQ da saída principal: 7 bandas (só o ganho muda daqui), bypass, filtros, GEQ e compressor. Escolha L, R ou L+R (os dois juntos). */
export function EqSaida() {
  const [mostrarRta, setMostrarRta] = useState(false);
  const [renomear, setRenomear] = useState(false);
  const rta = useRtaAoFundo(mostrarRta);
  const lido = estadoLido.value;
  const travado = !lido;
  const bypassV = valorDe(idEqMaster(ladoLeitura(), "bypass")).value;
  const eqAtivo = bypassV === undefined ? true : bypassV === 1; // 1 = EQ ativo, 0 = bypass (confirmado na mesa)
  const hpV = valorDe(idEqMaster(ladoLeitura(), "hp")).value;
  const lpV = valorDe(idEqMaster(ladoLeitura(), "lp")).value;
  const hp = hpV === undefined || !hpLigado(hpV) ? 20 : hpHz(hpV);
  const lp = lpV === undefined || !lpLigado(lpV) ? 20000 : lpHz(lpV);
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
    for (const l of ladosDoEq()) definir(idEqMaster(l, "bypass"), novo);
    mostrarAviso(`EQ da saída (${textoLadoDoEq()}): ${novo === 1 ? "ativo" : "desligado (bypass)"}`, "sucesso", 2000);
  };

  const zerar = async () => {
    const alvo = ladoDoEq(); // o lado de quando a pessoa tocou, e não o de quando confirmou
    const nomeAlvo = textoLadoDoEq();
    const ok = await confirmar({
      titulo: "Zerar ganhos do EQ?",
      texto: `Os ganhos das 7 bandas do EQ da saída principal (${nomeAlvo}) voltam para 0,0 dB. O som da igreja muda na hora. Abaixe o volume antes de continuar.`,
      confirmar: "Zerar ganhos",
      perigo: true,
    });
    if (!ok) return;
    try {
      await zerarEqMaster(alvo);
      mostrarAviso(`Ganhos do EQ da saída (${nomeAlvo}) zerados (0,0 dB).`, "sucesso");
    } catch (e) {
      mostrarAviso(mensagemDe(e, "Não foi possível zerar os ganhos."), "erro");
    }
  };

  const s = secao.value;
  const qAtiva = b >= 1 && b <= 7 ? valorDe(idEqMasterBanda(ladoLeitura(), "q", b)).value : undefined;

  return (
    <section class="tela tela-fixa tela-saida" aria-labelledby="titulo-eq-saida">
      <header class="saida-topo">
        <h1 id="titulo-eq-saida">
          EQ da saída{nomes.value.master && <span class="saida-nome"> · {nomes.value.master}</span>}
        </h1>
        <div class="abas abas-segmento" role="group" aria-label="Lado da saída">
          {(["lr", "l", "r"] as const).map((x) => (
            <button key={x} type="button" class="aba" aria-pressed={lado.value === x} onClick={() => (lado.value = x)}>
              {x === "lr" ? "L + R" : x.toUpperCase()}
              {x !== "lr" && nomes.value[`master_${x}`] && <> <span class="saida-lado-nome">{nomes.value[`master_${x}`]}</span></>}
            </button>
          ))}
        </div>
        {admin.value && <Botao class="saida-renomear" aria-label="Renomear a saída" onClick={() => setRenomear(true)}>Renomear</Botao>}
        <button type="button" class="botao botao-alternar" aria-pressed={eqAtivo} disabled={travado || bypassV === undefined} onClick={alternarBypass}>
          {eqAtivo ? "EQ ativo" : "EQ desligado (bypass)"}
        </button>
      </header>

      <div class="abas saida-secoes" role="tablist" aria-label="Seção do EQ da saída">
        {SECOES.map((x) => (
          <button key={x.id} type="button" role="tab" class="aba" aria-selected={s === x.id} onClick={() => (secao.value = x.id)}>
            {x.rotulo}
          </button>
        ))}
      </div>

      <div class="saida-corpo">
        <div class={`saida-secao saida-parametrico${s === "eq" ? " ativa" : ""}`}>
          <section class="cartao saida-curva">
            <header class="cartao-cabecalho">
              <span class="suave">Arraste um ponto para cima ou para baixo para mudar o ganho.</span>
              <div class="linha">
                <button type="button" class="botao botao-alternar" aria-pressed={mostrarRta} onClick={() => setMostrarRta(!mostrarRta)}>
                  {mostrarRta ? "RTA ao fundo: ligado" : "Mostrar RTA ao fundo"}
                </button>
                <Botao disabled={travado} onClick={() => void zerar()}>
                  Zerar ganhos
                </Botao>
              </div>
            </header>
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
                      for (const l of ladosDoEq()) definir(idEqMasterBanda(l, "ganho", banda), v);
                    }
              }
              rotulo="Curva do EQ da saída"
            />
          </section>
          <div class="saida-banda">
            <div class="abas eq-bandas saida-bandas" role="tablist" aria-label="Banda do EQ da saída">
              {BANDAS.map((n) => (
                <button key={n} type="button" role="tab" class="aba" style={{ "--cor-banda": corDaBanda(n) }} aria-label={`Banda ${n}`} aria-selected={ativa === String(n)} onClick={() => (bandaAtiva.value = String(n))}>
                  {n}
                </button>
              ))}
            </div>
            {b >= 1 && b <= 7 && (
              <section class="cartao">
                <h2>Banda {b}</h2>
                <dl class="saida-leituras">
                  <div class="leitura">
                    <dt>Frequência</dt>
                    <dd>{hzTexto(bandas[b - 1]!.f)}</dd>
                  </div>
                  <div class="leitura">
                    <dt>Largura (Q)</dt>
                    <dd>{eqQParaTexto(qAtiva)}</dd>
                  </div>
                </dl>
                <Ajuste key={`${lado.value}${b}`} id={idEqMasterBanda(ladosDoEq()[0]!, "ganho", b)} tambem={ladosDoEq().slice(1).map((l) => idEqMasterBanda(l, "ganho", b))} rotulo={`Ganho da banda (${textoLadoDoEq()})`} min={380} max={620} texto={(v) => eqGanhoParaDbTexto(v)} desabilitado={travado} />
                <p class="suave">Frequência e largura são ajustadas na própria mesa.</p>
                {linkNaMesa() && lado.value !== "lr" && <p class="suave">O LINK L&R está ligado na mesa: os ganhos valem para os dois lados.</p>}
              </section>
            )}
          </div>
        </div>

        <div class={`saida-secao${s === "geq" ? " ativa" : ""}`}>
          <Geq titulo="Equalizador gráfico (GEQ)" sub={`15 bandas, ±12 dB. Vale para: ${textoLado()}.`} idsBanda={(n) => ladosEscrita().map((l) => idGeqMaster(l, n))} idsOn={IDS_GEQ_MASTER_ON} />
        </div>

        <div class={`saida-secao${s === "comp" ? " ativa" : ""}`}>
          <CompSaida travado={travado} />
        </div>

        <div class={`saida-secao${s === "atraso" ? " ativa" : ""}`}>
          <section class="cartao saida-atraso">
            <header class="cartao-cabecalho">
              <div>
                <h2>Atraso da saída ({textoLado()})</h2>
                <span class="suave">De 0 a 10,0 ms. Serve para alinhar caixas de apoio; muda o som na hora, então mude devagar.</span>
              </div>
              <strong class="saida-valor">{atraso === undefined ? "não informado" : atraso === 0 ? "Sem atraso" : atrasoParaMsTexto(atraso)}</strong>
            </header>
            <div class="linha-passos" role="group" aria-label="Atraso da saída">
              {([[-10, "−1 ms", "Diminuir 1 ms"], [-1, "−0,1", "Diminuir 0,1 ms"], [1, "+0,1", "Aumentar 0,1 ms"], [10, "+1 ms", "Aumentar 1 ms"]] as const).map(([d, txt, rot]) => (
                <Botao key={rot} aria-label={rot} disabled={travado || atraso === undefined || (d < 0 ? atraso <= 0 : atraso >= ATRASO_CANAL_MAX)} onClick={() => passoAtraso(d)}>
                  {txt}
                </Botao>
              ))}
              <Botao aria-label="Zerar o atraso" disabled={travado || atraso === undefined || atraso === 0} onClick={() => ladosEscrita().forEach((l) => definir(idEqMaster(l, "delay"), 0))}>
                Zerar
              </Botao>
            </div>
          </section>
          <section class="cartao">
            <h2>Filtros</h2>
            <p class="suave">
              {lado.value === "lr"
                ? "Escolha L ou R para mudar os filtros: cada lado é ajustado separadamente (aqui aparece o L)."
                : `Lado ${ladoLeitura().toUpperCase()}. Corta o grave ou o agudo da saída principal: mude devagar com a música tocando.`}
            </p>
            <FiltroEscrita hp travado={travado} />
            <FiltroEscrita hp={false} travado={travado} />
          </section>
        </div>
      </div>
      {renomear && <RenomearMaster aoFechar={() => setRenomear(false)} />}
    </section>
  );
}
