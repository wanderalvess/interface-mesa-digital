import { RotuloComNome } from "../componentes/RotuloComNome";
import { AbasCanais } from "../componentes/AbasCanais";
import { useState } from "preact/hooks";
import { Ajuste, Interruptor } from "../componentes/Ajuste";
import { BotaoPrePos } from "../componentes/BotaoPrePos";
import { Botao } from "../componentes/Botao";
import { CurvaCompressor } from "../componentes/CurvaCompressor";
import { PainelGate } from "../componentes/PainelGate";
import type { ParteDinamica } from "../dominio/ajustesCanal";
import { ratioDaMesa } from "../dominio/compressor";
import { CampoTexto } from "../componentes/CampoTexto";
import { Fader } from "../componentes/Fader";
import { Medidor } from "../componentes/Medidor";
import { useLargura } from "../componentes/useLargura";
import { MedidorReducao, usePedirReducao } from "../componentes/MedidorReducao";
import { Modal } from "../componentes/Modal";
import { SoVer } from "../componentes/SoVer";
import { mensagemDe } from "../componentes/useCarga";
import {
  ATRASO_CANAL_MAX,
  atrasoParaMsTexto,
  compGanhoParaDb,
  compRatioParaTexto,
  compThresholdParaDb,
  dbParaCompThreshold,
  envioParaDbTexto,
  faderParaDbTexto,
  gateThresholdParaDb,
} from "../dominio/db";
import { alternarNaMascara, canaisDoGrupo } from "../dominio/grupos";
import { idCanal, idDca, idEnvioAux, idEqCanal, idHiz, idMuteGroup, idOrigem } from "../dominio/ids";
import { CAMPOS_COPIAR, canaisVisiveis, faseTexto, ganhoEntradaTexto, panTexto, permissaoDoCampo, podeNoCanalTela, soloLigado, valorDoSolo, type PodeNoCanal } from "../dominio/mixer";
import { mostrarAviso } from "../estado/avisos";
import { ajustesCopiados, canalSelecionado, secaoCanal } from "../estado/canal";
import { definir, valorDeMute } from "../estado/comandos";
import { canal48v, enviar } from "../estado/controlador";
import { mudoPeloGrupo } from "../estado/gruposMute";
import { canalNaLista, estadoLido, lerValor, nomeDado, nomeDadoDoLado, nomeDoCanal, nomes, rotuloDoCanal, valorDe } from "../estado/mesa";
import { desfazerNeutro, podeDesfazerNeutro, situacaoDoNeutro, voltarAoNeutro } from "../estado/neutro";
import { irPara, podeAbrir } from "../estado/roteador";
import { admin, permissoes, somenteLeitura } from "../estado/sessao";
import { CurvaEqDoCanal } from "./EqCanal";
import { IconeInstrumento } from "../componentes/IconeInstrumento";
import { MarcaDoCanal } from "../componentes/MarcaDoCanal";
import { ICONES, PALETA, type IconeId } from "../dominio/visualCanal";
import { salvarVisualDoCanal, visualCanais } from "../estado/visualCanais";
import { CopiarParaCanais, desfazerUltimaCopia, ultimaCopia } from "./CopiarParaCanais";
import { PresetsCanal } from "./PresetsCanal";
import { ResumoCanal } from "../componentes/ResumoCanal";
import { escalaDeTempo } from "../dominio/gate";

/** Tempos do gate: controle mais fino nos valores curtos. */
const DECAIMENTO = escalaDeTempo(5, 5000);
const ESPERA = escalaDeTempo(0, 2000);

const sinal = (db: number, casas = 1): string => `${db > 0 ? "+" : ""}${db.toFixed(casas).replace(".", ",")} dB`.replace("-", "−");

/** Ligar o 48 V exige confirmar que o microfone é condensador; o servidor faz a sequência segura (muta, espera, liga). */
export function Confirma48v({ c, aoFechar }: { c: number; aoFechar: () => void }) {
  const [ok, setOk] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const ligar = async () => {
    setOcupado(true);
    try {
      mostrarAviso(`Ligando 48 V no ${rotuloDoCanal(c)} com segurança… o canal fica mutado por um instante.`, "info", 4000);
      await canal48v(c, true, true);
      mostrarAviso(`48 V ligado no ${rotuloDoCanal(c)}.`, "sucesso");
      aoFechar();
    } catch (e) {
      mostrarAviso(mensagemDe(e, "Não foi possível ligar o 48 V."), "erro");
    } finally {
      setOcupado(false);
    }
  };
  return (
    <Modal
      aberto
      titulo={`Ligar 48 V no canal ${canalNaLista(c)}?`}
      aoFechar={aoFechar}
      fecharAoClicarFora={false}
      acoes={
        <>
          <Botao variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao variante="perigo" disabled={!ok} ocupado={ocupado} onClick={() => void ligar()}>
            Mutar canal {c} e ligar 48 V
          </Botao>
        </>
      }
    >
      <p>
        <strong>
          CANAL {c} · {nomeDoCanal(c).toUpperCase()}
        </strong>
      </p>
      <p>Só ligue se o microfone deste canal for condensador. Microfone dinâmico ou de fita pode ser danificado. O painel muta o canal, liga o 48 V e espera antes de abrir de novo.</p>
      <label class="capacidade">
        <input type="checkbox" checked={ok} onChange={(e) => setOk((e.target as HTMLInputElement).checked)} />
        <span>Confirmo que é microfone condensador</span>
      </label>
    </Modal>
  );
}

function Renomear({ c, aoFechar }: { c: number; aoFechar: () => void }) {
  const [nome, setNome] = useState(nomes.value[String(c)] ?? "");
  const atual = visualCanais.value[String(c)];
  const [icone, setIcone] = useState<IconeId | undefined>(atual?.icone);
  const [cor, setCor] = useState<string | undefined>(atual?.cor);
  const salvar = (e: Event) => {
    e.preventDefault();
    const limpo = nome.trim();
    const mudouVisual = icone !== atual?.icone || cor !== atual?.cor;
    // Sem nome digitado, ainda dá para salvar só o ícone e a cor.
    if (!limpo && !mudouVisual) return;
    if (limpo && !enviar({ tipo: "renomear_canal", canal: c, nome: limpo })) return;
    // Ícone e cor são só do painel e só o administrador muda (este modal só abre para ele).
    if (mudouVisual) {
      salvarVisualDoCanal(c, { icone, cor }).then(
        () => undefined,
        (err) => mostrarAviso(mensagemDe(err, "Não foi possível salvar o ícone e a cor."), "erro"),
      );
    }
    aoFechar();
  };
  return (
    <Modal
      aberto
      titulo={`Renomear canal ${c}`}
      aoFechar={aoFechar}
      acoes={
        <>
          <Botao variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao variante="primario" disabled={!nome.trim() && icone === atual?.icone && cor === atual?.cor} onClick={salvar}>
            {nome.trim() || (icone === atual?.icone && cor === atual?.cor) ? "Salvar nome" : "Salvar ícone e cor"}
          </Botao>
        </>
      }
    >
      <form onSubmit={salvar}>
        <CampoTexto rotulo="Nome do canal (até 30 letras)" value={nome} maxLength={30} placeholder="Ex.: Voz pastor" onInput={(e) => setNome((e.target as HTMLInputElement).value)} />
      </form>
      <fieldset class="copia-grupo">
        <legend>Ícone do instrumento</legend>
        <div class="icones-grade" role="group" aria-label="Ícone do instrumento">
          {ICONES.map((i) => (
            <button key={i.id} type="button" class="botao botao-alternar icone-opcao" aria-pressed={icone === i.id} aria-label={i.rotulo} title={i.rotulo} onClick={() => setIcone(icone === i.id ? undefined : i.id)}>
              <IconeInstrumento id={i.id} tamanho={22} />
            </button>
          ))}
        </div>
        <div class="cores-grade" role="group" aria-label="Cor do canal">
          <button type="button" class="botao botao-alternar cor-opcao" aria-pressed={cor === undefined} aria-label="Cor automática" title="Cor automática (pela família do instrumento)" onClick={() => setCor(undefined)}>
            Auto
          </button>
          {PALETA.map((x) => (
            <button key={x} type="button" class="botao botao-alternar cor-opcao" aria-pressed={cor === x} aria-label={`Cor ${x}`} style={{ "--amostra": x }} onClick={() => setCor(x)} />
          ))}
        </div>
        <p class="suave">Só do painel: a mesa não recebe o ícone nem a cor.</p>
      </fieldset>
    </Modal>
  );
}

/** Desliga o 48 V pela rota segura do servidor (o canal fica mutado por um instante para evitar estalo). */
export async function desligar48v(c: number): Promise<void> {
  try {
    mostrarAviso(`Desligando 48 V no ${rotuloDoCanal(c)}… o canal fica mutado por um instante para evitar estalo.`, "info", 4000);
    await canal48v(c, false, false);
    mostrarAviso(`48 V desligado no ${rotuloDoCanal(c)}.`, "sucesso");
  } catch (e) {
    mostrarAviso(mensagemDe(e, "Não foi possível desligar o 48 V."), "erro");
  }
}

function Entrada({ c, pode }: { c: number; pode: PodeNoCanal }) {
  const lido = estadoLido.value;
  const [modal48, setModal48] = useState(false);
  const v48 = valorDe(idCanal(c, "48v")).value;
  const fase = valorDe(idCanal(c, "fase")).value;
  const atraso = valorDe(idCanal(c, "atraso")).value;
  const hiz = idHiz(c);
  const origem = idOrigem(c);
  const vHiz = hiz === undefined ? undefined : valorDe(hiz).value;
  const vOrigem = origem === undefined ? undefined : valorDe(origem).value;

  const passoAtraso = (delta: number) => {
    if (atraso === undefined) return;
    definir(idCanal(c, "atraso"), Math.max(0, Math.min(ATRASO_CANAL_MAX, atraso + delta)));
  };

  if (!pode.preamp && !pode.ajustes) return null;
  return (
    <section class="cartao">
      <h2>Entrada</h2>
      {pode.preamp && <Ajuste id={idCanal(c, "ganho")} rotulo="Ganho de entrada" min={0} max={63} texto={(v) => ganhoEntradaTexto(v)} desabilitado={!lido} />}
      {pode.ajustes && <Ajuste id={idCanal(c, "pan")} rotulo="Panorâmico (pan)" min={0} max={200} texto={panTexto} desabilitado={!lido} />}
      {pode.ajustes && (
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
      )}
      {pode.preamp && (
        <div class="linha">
          <button type="button" class="botao botao-alternar" aria-pressed={fase === 0} disabled={!lido || fase === undefined} onClick={() => fase !== undefined && definir(idCanal(c, "fase"), fase === 1 ? 0 : 1)}>
            {faseTexto(fase)}
          </button>
          <button
            type="button"
            class="botao botao-alternar botao-alternar-perigo"
            aria-pressed={v48 === 1}
            disabled={!lido || v48 === undefined}
            onClick={() => (v48 === 1 ? void desligar48v(c) : setModal48(true))}
          >
            48 V: {v48 === undefined ? "—" : v48 === 1 ? "ligado" : "desligado"}
          </button>
          {hiz !== undefined && (
            <button type="button" class="botao botao-alternar" aria-pressed={vHiz === 1} disabled={!lido || vHiz === undefined} onClick={() => vHiz !== undefined && definir(hiz, vHiz === 1 ? 0 : 1)}>
              Hi-Z (violão/baixo): {vHiz === undefined ? "—" : vHiz === 1 ? "ligado" : "desligado"}
            </button>
          )}
        </div>
      )}
      {pode.preamp && origem !== undefined && (
        <div class="abas abas-segmento" role="group" aria-label="Origem do canal">
          <button type="button" class="aba" aria-pressed={vOrigem === 1} disabled={!lido || vOrigem === undefined} onClick={() => definir(origem, 1)}>
            Entrada analógica
          </button>
          <button type="button" class="aba" aria-pressed={vOrigem === 0} disabled={!lido || vOrigem === undefined} onClick={() => definir(origem, 0)}>
            Retorno USB (REC PLAY)
          </button>
        </div>
      )}
      {modal48 && <Confirma48v c={c} aoFechar={() => setModal48(false)} />}
    </section>
  );
}

/** Sidechain (firmware 1.0.3): de qual canal o gate ou o compressor "escuta" para agir. 0 = o próprio canal, 1..24 = CH, 25 = DIGI. */
function SeletorSidechain({ c, tipo, rotulo, travado }: { c: number; travado: boolean; tipo: "gate_sidechain" | "comp_sidechain"; rotulo: string }) {
  const id = idCanal(c, tipo);
  const v = valorDe(id).value;
  return (
    <label class="linha-campo">
      <span>{rotulo}</span>
      <select class="seletor" value={v === undefined ? "" : String(v)} disabled={travado || v === undefined} onChange={(e) => definir(id, Number((e.target as HTMLSelectElement).value))}>
        {v === undefined && <option value="">—</option>}
        <option value="0">Próprio canal</option>
        {Array.from({ length: 24 }, (_, i) => i + 1).map((n) => (
          <option key={n} value={String(n)} disabled={n === c}>
            {rotuloDoCanal(n)}
          </option>
        ))}
        <option value="25">DIGI</option>
      </select>
    </label>
  );
}

/** Detector do compressor (firmware 1.0.3): bit 6 da palavra, 0 = PEAK (rápido), 64 = RMS (suave). Os outros bits ficam como estão. */
function DetectorCompressor({ c, travado }: { c: number; travado: boolean }) {
  const id = idCanal(c, "comp_detector");
  const v = valorDe(id).value;
  const rms = v !== undefined && (v & BIT_RMS) !== 0;
  const escolher = (querRms: boolean) => v !== undefined && definir(id, (v & ~BIT_RMS) | (querRms ? BIT_RMS : 0));
  return (
    <div class="linha-campo">
      <span id={`detector-${c}`}>Detector</span>
      <div class="abas abas-segmento" role="group" aria-labelledby={`detector-${c}`}>
        <button type="button" class="aba" aria-pressed={v !== undefined && !rms} disabled={travado || v === undefined} onClick={() => escolher(false)}>
          PEAK · rápido
        </button>
        <button type="button" class="aba" aria-pressed={rms} disabled={travado || v === undefined} onClick={() => escolher(true)}>
          RMS · suave
        </button>
      </div>
    </div>
  );
}
const BIT_RMS = 0x40;

const TEXTO_NEUTRO: Record<ParteDinamica, { nome: string; oQueFaz: string }> = {
  gate: { nome: "gate", oQueFaz: "Desliga o gate e põe o limiar em −80 dB. Os tempos e o sidechain ficam como estão." },
  compressor: { nome: "compressor", oQueFaz: "Desliga o compressor e volta limiar, razão, tempos e ganho de saída ao padrão. O detector e o sidechain ficam como estão." },
};

/** "Voltar ao neutro" do gate ou do compressor, com um nível de desfazer. Não toca volume, ganho de entrada, 48 V nem sidechain. */
function VoltarAoNeutro({ c, parte }: { c: number; parte: ParteDinamica }) {
  const lido = estadoLido.value;
  const situacao = situacaoDoNeutro(c, parte);
  const { nome, oQueFaz } = TEXTO_NEUTRO[parte];
  const desfaz = podeDesfazerNeutro(c, parte);
  return (
    <div class="neutro">
      <div class="neutro-linha">
        <Botao aria-label={`Voltar o ${nome} ao neutro`} disabled={!lido || situacao !== "ajustado"} onClick={() => voltarAoNeutro(c, parte)}>
          Voltar ao neutro
        </Botao>
        {situacao !== "neutro" ? <p class="suave">{oQueFaz}</p> : !desfaz && <p class="suave">O {nome} já está no neutro.</p>}
      </div>
      {desfaz && (
        <div class="faixa-desfazer" role="status">
          <span>
            O {nome} do CH {c} voltou ao neutro.
          </span>
          <Botao aria-label={`Desfazer: repor o ${nome} do CH ${c}`} disabled={!lido} onClick={() => desfazerNeutro(c, parte)}>
            Desfazer
          </Botao>
        </div>
      )}
    </div>
  );
}

function Dinamica({ c, aberta, pode }: { c: number; aberta: boolean; pode: boolean }) {
  const travado = !pode || !estadoLido.value;
  // Medir grava na mesa o canal selecionado: quem só olha (seguindo outro aparelho, mesa em modo só leitura) não mede.
  const podeMedir = pode && !somenteLeitura.value;
  usePedirReducao(c, aberta && podeMedir);
  return (
    <>
      {!pode && <SoVer partes="o gate nem o compressor" />}
      <section class="cartao">
        <header class="cartao-cabecalho">
          <h2>Gate (porta de ruído)</h2>
          <Interruptor ids={[idCanal(c, "gate")]} rotulo="Ligar o gate" desabilitado={travado} />
        </header>
        <PainelGate
          entrada={c}
          travado={travado}
          ids={{
            liga: idCanal(c, "gate"),
            limiar: idCanal(c, "gate_threshold"),
            ataque: idCanal(c, "gate_attack"),
            espera: idCanal(c, "gate_hold"),
            decaimento: idCanal(c, "gate_decay"),
            sidechain: idCanal(c, "gate_sidechain"),
          }}
        />
        <div class="gate-caixas">
          <Ajuste
            id={idCanal(c, "gate_threshold")}
            rotulo="Limiar (threshold)"
            min={-80}
            max={0}
            daMesa={(v) => gateThresholdParaDb(v)}
            paraMesa={(db) => Math.round(-db)}
            texto={(v) => `${gateThresholdParaDb(v)} dB`.replace("-", "−")}
            desabilitado={travado}
          />
          <Ajuste id={idCanal(c, "gate_attack")} rotulo="Ataque (attack)" min={0} max={200} texto={(v) => `${v} ms`} desabilitado={travado} />
          <Ajuste id={idCanal(c, "gate_decay")} rotulo="Decaimento (decay)" {...DECAIMENTO} texto={(v) => `${v} ms`} desabilitado={travado} />
          <Ajuste id={idCanal(c, "gate_hold")} rotulo="Espera (hold)" {...ESPERA} texto={(v) => `${v} ms`} desabilitado={travado} />
        </div>
        {pode && <MedidorReducao canal={c} parte="gate" pode={podeMedir} />}
        <SeletorSidechain c={c} travado={travado} tipo="gate_sidechain" rotulo="Sidechain" />
        <p class="suave">Sidechain: o gate abre pelo som de outro canal (ex.: o gate da caixa abre com o bumbo).</p>
        {pode && <VoltarAoNeutro c={c} parte="gate" />}
      </section>
      <section class="cartao">
        <header class="cartao-cabecalho">
          <h2>Compressor</h2>
          <Interruptor ids={[idCanal(c, "compressor")]} rotulo="Ligar o compressor" desabilitado={travado} />
        </header>
        <CurvaCompressor
          limiarDb={compThresholdParaDb(valorDe(idCanal(c, "comp_threshold")).value ?? 0)}
          ratio={ratioDaMesa(valorDe(idCanal(c, "comp_ratio")).value ?? 100)}
          ganhoDb={compGanhoParaDb(valorDe(idCanal(c, "comp_ganho")).value)}
          ligado={Boolean(valorDe(idCanal(c, "compressor")).value)}
        />
        {pode && <MedidorReducao canal={c} parte="comp" pode={podeMedir} />}
        <Ajuste id={idCanal(c, "comp_threshold")} rotulo="Limiar" min={-80} max={0} step={0.5} daMesa={compThresholdParaDb} paraMesa={(db) => dbParaCompThreshold(db, 80)} texto={(v) => sinal(compThresholdParaDb(v))} desabilitado={travado} />
        <Ajuste
          id={idCanal(c, "comp_ratio")}
          rotulo="Razão (ratio)"
          min={100}
          max={4000}
          daMesa={(v) => Math.min(v, 4000)}
          paraMesa={(p) => Math.round(p)}
          texto={compRatioParaTexto}
          desabilitado={travado}
        />
        <Ajuste id={idCanal(c, "comp_attack")} rotulo="Ataque" min={1} max={10000} texto={(v) => atrasoParaMsTextoLivre(v)} desabilitado={travado} />
        <Ajuste id={idCanal(c, "comp_release")} rotulo="Liberação" min={50} max={50000} step={50} texto={(v) => atrasoParaMsTextoLivre(v)} desabilitado={travado} />
        <Ajuste id={idCanal(c, "comp_ganho")} rotulo="Ganho de saída" min={1200} max={1400} texto={(v) => sinal(compGanhoParaDb(v))} desabilitado={travado} />
        <DetectorCompressor c={c} travado={travado} />
        <SeletorSidechain c={c} travado={travado} tipo="comp_sidechain" rotulo="Sidechain" />
        {pode && <VoltarAoNeutro c={c} parte="compressor" />}
      </section>
    </>
  );
}

/** Tempo em décimos de ms (ataque e liberação do compressor, sem o limite do atraso do canal). */
function atrasoParaMsTextoLivre(v: number): string {
  return `${(v / 10).toFixed(1).replace(".", ",")} ms`;
}

function Envios({ c, pode }: { c: number; pode: PodeNoCanal }) {
  const lido = estadoLido.value;
  const linhas: Array<{ id: number; nome: string; dado: string; max: number }> = [];
  for (let k = 1; k <= 8; k++) if (pode.aux(k)) linhas.push({ id: idEnvioAux(c, k), nome: `AUX ${k}`, dado: nomeDado(`aux${k}`), max: 1200 });
  if (pode.ajustes) {
    linhas.push({ id: idCanal(c, "main_l"), nome: "MAIN L", dado: nomeDadoDoLado("l"), max: 1200 });
    linhas.push({ id: idCanal(c, "main_r"), nome: "MAIN R", dado: nomeDadoDoLado("r"), max: 1200 });
    linhas.push({ id: idCanal(c, "fx1"), nome: "FX 1", dado: "", max: 1200 });
    linhas.push({ id: idCanal(c, "fx2"), nome: "FX 2", dado: "", max: 1200 });
  }
  if (linhas.length === 0) return null;
  return (
    <section class={`cartao${linhas.some((l) => l.dado) ? " envios-com-nome" : ""}`}>
      <h2>Envios deste canal</h2>
      {linhas.map((l) => (
        <div key={l.nome} class="linha-fader">
          <RotuloComNome rotulo={l.nome} nome={l.dado} />
          <Fader id={l.id} rotulo={`Envio do CH ${c} para ${l.nome}${l.dado ? ` (${l.dado})` : ""}`} max={l.max} mascaraPre texto={envioParaDbTexto} desabilitado={!lido} />
          <BotaoPrePos id={l.id} desabilitado={!lido} />
        </div>
      ))}
    </section>
  );
}

function Grupos({ c, pode }: { c: number; pode: PodeNoCanal }) {
  const lido = estadoLido.value;
  if (!pode.master && !pode.muteGroups) return null;
  const chip = (tipo: "dca" | "mg", k: number) => {
    const idB = tipo === "dca" ? idDca(k, "mask_baixa") : idMuteGroup(k, "mask_baixa");
    const idA = tipo === "dca" ? idDca(k, "mask_alta") : idMuteGroup(k, "mask_alta");
    const baixa = valorDe(idB).value;
    const alta = valorDe(idA).value;
    const dentro = canaisDoGrupo(baixa, alta).includes(c);
    return (
      <button
        key={`${tipo}${k}`}
        type="button"
        class="aba"
        aria-pressed={dentro}
        disabled={!lido}
        onClick={() => {
          const foi = tipo === "dca" ? enviar({ tipo: "dca_alternar_canal", dca: k, canal: c }) : enviar({ tipo: "mute_group_alternar_canal", grupo: k, canal: c });
          if (!foi) return; // sem conexão: o aviso já apareceu e a tela não finge que mudou
          const nova = alternarNaMascara(c, baixa, alta);
          valorDe(idB).value = nova.baixa;
          valorDe(idA).value = nova.alta;
        }}
      >
        <RotuloComNome rotulo={tipo === "dca" ? `DCA ${k}` : `Mute ${k}`} nome={nomeDado(tipo === "dca" ? `dca${k}` : `mute${k}`)} />
      </button>
    );
  };
  return (
    <section class="cartao">
      <h2>Grupos</h2>
      {pode.master && (
        <div class="abas abas-quatro" role="group" aria-label="DCA deste canal">
          {[1, 2, 3, 4].map((k) => chip("dca", k))}
        </div>
      )}
      {pode.muteGroups && (
        <div class="abas abas-quatro" role="group" aria-label="Grupos de mute deste canal">
          {[1, 2, 3, 4].map((k) => chip("mg", k))}
        </div>
      )}
    </section>
  );
}

/** Copia só o que a mesa já informou; cola só o que o perfil pode mexer. O 48 V e o corta-graves nunca são colados. */
function copiar(c: number): void {
  const campos: Partial<Record<(typeof CAMPOS_COPIAR)[number], number>> = {};
  for (const campo of CAMPOS_COPIAR) {
    const v = lerValor(idCanal(c, campo));
    if (v !== undefined) campos[campo] = v;
  }
  const eq = [1, 2, 3, 4, 5].map((banda) => ({
    banda,
    freq: lerValor(idEqCanal(c, "freq", banda)),
    ganho: lerValor(idEqCanal(c, "ganho", banda)),
    q: lerValor(idEqCanal(c, "q", banda)),
  }));
  ajustesCopiados.value = { de: c, campos, eq };
  mostrarAviso(`Ajustes do ${rotuloDoCanal(c)} copiados.`, "sucesso", 2000);
}

function colar(c: number, pode: PodeNoCanal): void {
  const a = ajustesCopiados.value;
  if (!a) return;
  const permitido = { preamp: pode.preamp, ajustes: pode.ajustes, dinamica: pode.dinamica, eq: pode.eq };
  let n = 0;
  for (const campo of CAMPOS_COPIAR) {
    const v = a.campos[campo];
    if (v === undefined || !permitido[permissaoDoCampo(campo)]) continue;
    definir(idCanal(c, campo), v);
    n++;
  }
  if (permitido.eq) {
    for (const b of a.eq) {
      if (b.freq !== undefined) definir(idEqCanal(c, "freq", b.banda), b.freq);
      if (b.ganho !== undefined) definir(idEqCanal(c, "ganho", b.banda), b.ganho);
      if (b.q !== undefined) definir(idEqCanal(c, "q", b.banda), b.q);
      n++;
    }
  }
  mostrarAviso(n ? `Ajustes do ${rotuloDoCanal(a.de)} colados no ${rotuloDoCanal(c)}.` : "Seu perfil não pode colar estes ajustes.", n ? "sucesso" : "aviso", 2500);
}

type Secao = "resumo" | "entrada" | "eq" | "dinamica" | "presets" | "envios" | "grupos";
const ROTULO_SECAO: Record<Secao, string> = { resumo: "Resumo", entrada: "Entrada", eq: "EQ", dinamica: "Dinâmica", presets: "Presets", envios: "Envios", grupos: "Grupos e cópia" };

export function Canal() {
  const perms = permissoes.value;
  const eAdmin = admin.value;
  const visiveis = canaisVisiveis(perms, eAdmin);
  const c = visiveis.includes(canalSelecionado.value) ? canalSelecionado.value : (visiveis[0] ?? 1);
  const pode = podeNoCanalTela(perms, eAdmin, c);
  const lido = estadoLido.value;
  const [renomear, setRenomear] = useState(false);
  const [copiandoVarios, setCopiandoVarios] = useState(false);
  const mute = valorDe(idCanal(c, "mute")).value;
  const peloGrupo = mudoPeloGrupo(c);
  const solo = valorDe(idCanal(c, "solo")).value;

  // Seções em abas ao lado da faixa fixa do canal (padrão do AX Control): cada perfil só vê as que pode usar.
  const temEnvios = pode.ajustes || Array.from({ length: 8 }, (_, i) => i + 1).some((k) => pode.aux(k));
  const disponiveis: Secao[] = [];
  if (pode.verEq || pode.verDinamica || pode.ajustes) disponiveis.push("resumo");
  if (pode.preamp || pode.ajustes) disponiveis.push("entrada");
  if (pode.verEq) disponiveis.push("eq");
  if (pode.verDinamica) disponiveis.push("dinamica");
  // O preset troca EQ, gate e compressor juntos: só aparece para quem pode mexer nos três.
  const temPresets = pode.eq && pode.dinamica;
  if (temPresets) disponiveis.push("presets");
  if (temEnvios) disponiveis.push("envios");
  const podeCopiar = pode.preamp || pode.ajustes || pode.eq || pode.dinamica;
  // Aba vazia não aparece (o voluntário não tem grupos nem cópia).
  if (pode.master || pode.muteGroups || podeCopiar || disponiveis.length === 0) disponiveis.push("grupos");
  const ativa: Secao = disponiveis.includes(secaoCanal.value) ? secaoCanal.value : (disponiveis[0] as Secao);
  // Celular e tablet em pé: fader deitado, com a largura da tela de curso. Com a tela deitada o fader fica em pé, ao lado das seções.
  const largura = useLargura();
  // (Abaixo de 560 px é sempre celular em pé, mesmo quando o teclado do aparelho encurta a tela.)
  const deitado = largura < 560 || (largura < 900 && window.innerHeight > largura);
  const secao = (id: Secao) => `canal-secao secao-${id}${ativa === id ? " ativa" : ""}`;

  return (
    <section class="tela tela-fixa tela-canal" aria-labelledby="titulo-canal">
      <header class="barra-fixa barra-canal">
        <Botao variante="fantasma" onClick={() => irPara("mixer")}>
          ‹ Mixer
        </Botao>
        <h1 id="titulo-canal">
          <MarcaDoCanal c={c} tamanho={22} /> {nomeDado(String(c)) && <span class="suave">CH {c} · </span>}
          {nomeDoCanal(c)}
        </h1>
        {eAdmin && <Botao onClick={() => setRenomear(true)}>Renomear</Botao>}
        <div class="barra-canal-abas">
          <AbasCanais visiveis={visiveis} c={c} />
        </div>
      </header>

      <div class="canal-fixo">
        <section class={`cartao canal-volume${deitado ? " canal-volume-deitado" : ""}`} aria-label="Faixa do canal">
          <div class="faixa-fader">
            <Fader id={idCanal(c, "fader")} rotulo={`Volume do canal ${c}`} max={1300} texto={faderParaDbTexto} vertical={!deitado} desabilitado={!pode.volume || !lido} idMute={idCanal(c, "mute")} />
            <Medidor fonte={String(c)} deitado={deitado} comTexto rotulo={`Nível do canal ${c}`} />
          </div>
          <div class="linha">
            <button type="button" class={`botao botao-alternar botao-alternar-perigo${peloGrupo ? " mudo-pelo-grupo" : ""}`} title={peloGrupo ? `Canal ${c}${peloGrupo}` : undefined} aria-pressed={mute === 0} disabled={!pode.volume || !lido || mute === undefined} onClick={() => definir(idCanal(c, "mute"), valorDeMute(mute !== 0))}>
              {mute === 0 ? "Mutado" : peloGrupo ? "Mudo no grupo" : "Mutar"}
            </button>
            <button type="button" class="botao botao-alternar botao-alternar-solo" aria-pressed={soloLigado(solo)} disabled={!pode.volume || !lido || solo === undefined} onClick={() => definir(idCanal(c, "solo"), valorDoSolo(solo, !soloLigado(solo)))}>
              Solo
            </button>
          </div>
        </section>

        <div class="canal-secoes">
          {disponiveis.length > 1 && (
            <div class="abas" role="tablist" aria-label="Seções do canal">
              {disponiveis.map((id) => (
                <button key={id} type="button" role="tab" class="aba" aria-selected={ativa === id} onClick={() => (secaoCanal.value = id)}>
                  {ROTULO_SECAO[id]}
                </button>
              ))}
            </div>
          )}
          <div class="canal-secao-conteudo">
            <div class={secao("resumo")}>
              {!(pode.eq && pode.dinamica) && <SoVer partes={pode.eq ? "o gate nem o compressor" : pode.dinamica ? "o EQ" : "o EQ, o gate nem o compressor"} />}
              <ResumoCanal c={c} verEq={pode.verEq} verDinamica={pode.verDinamica} podeDinamica={pode.dinamica} podeAjustes={pode.ajustes} abrir={(d) => (secaoCanal.value = d)} />
            </div>

            <div class={secao("entrada")}>
              <Entrada c={c} pode={pode} />
            </div>

            <div class={secao("eq")}>
              {pode.verEq && (
                <section class="cartao">
                  <header class="cartao-cabecalho">
                    <h2>Equalizador do canal</h2>
                    {podeAbrir("eq_canal") && (
                      <Botao variante="primario" onClick={() => irPara("eq_canal")}>
                        Abrir EQ completo
                      </Botao>
                    )}
                  </header>
                  {!pode.eq && <SoVer partes="o EQ" />}
                  <CurvaEqDoCanal c={c} />
                  <p class="suave">{pode.eq ? "5 bandas, corta-graves (HP) e corta-agudos (LP). Arraste um ponto: para os lados muda a frequência, para cima e para baixo muda o ganho. HP e LP vão só para os lados; na ponta, desligam." : "5 bandas, corta-graves (HP) e corta-agudos (LP)."}</p>
                </section>
              )}
            </div>

            <div class={secao("dinamica")}>
              {pode.verDinamica && <Dinamica c={c} aberta={ativa === "dinamica"} pode={pode.dinamica} />}
            </div>

            <div class={secao("presets")}>{temPresets && <PresetsCanal key={c} c={c} />}</div>

            <div class={secao("envios")}>
              <Envios c={c} pode={pode} />
            </div>

            <div class={secao("grupos")}>
              <Grupos c={c} pode={pode} />
              {podeCopiar && (
                <section class="cartao">
                  <h2>Copiar ajustes</h2>
                  <p class="suave">Leva ganho, pan, fase, atraso, gate, compressor e EQ para outro canal. O 48 V não é copiado.</p>
                  <div class="linha">
                    <Botao onClick={() => copiar(c)}>Copiar do CH {c}</Botao>
                    <Botao disabled={!ajustesCopiados.value || ajustesCopiados.value.de === c || !lido} onClick={() => colar(c, pode)}>
                      {ajustesCopiados.value ? `Colar do ${rotuloDoCanal(ajustesCopiados.value.de)}` : "Colar"}
                    </Botao>
                    <Botao disabled={!lido || visiveis.length < 2} onClick={() => setCopiandoVarios(true)}>
                      Copiar para vários canais…
                    </Botao>
                    {ultimaCopia.value && <Botao onClick={desfazerUltimaCopia}>Desfazer a cópia do {rotuloDoCanal(ultimaCopia.value.de)}</Botao>}
                  </div>
                </section>
              )}
            </div>
          </div>
        </div>
      </div>
      {renomear && <Renomear c={c} aoFechar={() => setRenomear(false)} />}
      {copiandoVarios && <CopiarParaCanais origem={c} aoFechar={() => setCopiandoVarios(false)} />}
    </section>
  );
}
