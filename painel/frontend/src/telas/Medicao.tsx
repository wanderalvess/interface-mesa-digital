import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { api } from "../api/rest";
import type { DispositivosMedicao, LeituraRta, ResultadoAlinhamento, ResultadoSweep } from "../api/tipos";
import { Botao } from "../componentes/Botao";
import { mensagemDe } from "../componentes/useCarga";
import { useLargura } from "../componentes/useLargura";
import { mostrarAviso } from "../estado/avisos";
import { modoDireto } from "../estado/modoDireto";
import { CapturaMicrofone } from "../estado/microfone";
import { modoDemo } from "../estado/mesa";
import { efeitoDaBandaDoAux, nomeDoDestino } from "../estado/cortesMicrofonia";
import { DesfazerCorte, JanelaCortes, tomTexto } from "./CortesMicrofonia";
import { GeradorSinal } from "./GeradorSinal";
import type { TomDetectado } from "../dominio/cortesMicrofonia";
import { DEMO_AUX, DEMO_BANDA, MicrofoniaSimulada } from "../dominio/microfoniaDemo";
import { DetectorMicrofonia, espectroTercoOitava, FS_PADRAO } from "../dominio/rta";

// Medição da sala (só administrador): espectro ao vivo (RTA) e teste com sweep (resposta, RT60).
// Os gráficos são canvas desenhados à mão, com as cores do tema.

const cor = (nome: string, padrao: string): string => {
  const v = getComputedStyle(document.documentElement).getPropertyValue(nome).trim();
  return v || padrao;
};

interface Margem {
  l: number;
  r: number;
  t: number;
  b: number;
}
const M: Margem = { l: 36, r: 8, t: 8, b: 20 };

function preparar(canvas: HTMLCanvasElement | null) {
  const ctx = canvas?.getContext?.("2d");
  if (!canvas || !ctx) return null;
  // Desenha no tamanho em que o gráfico aparece (e na densidade da tela): esticar um desenho de 800×220 deixava tudo borrado.
  const w = canvas.clientWidth || canvas.width;
  const h = canvas.clientHeight || canvas.height;
  const escala = Math.min(3, window.devicePixelRatio || 1);
  const pw = Math.round(w * escala);
  const ph = Math.round(h * escala);
  if (canvas.width !== pw) canvas.width = pw;
  if (canvas.height !== ph) canvas.height = ph;
  ctx.setTransform?.(pw / w, 0, 0, ph / h, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = cor("--bg-card", "#15181E");
  ctx.fillRect(0, 0, w, h);
  return { ctx, w, h };
}

export const xLog = (f: number, w: number, m: Margem = M): number => m.l + (Math.log(f / 20) / Math.log(20000 / 20)) * (w - m.l - m.r);

function eixoY(ctx: CanvasRenderingContext2D, w: number, h: number, yMin: number, yMax: number, passo: number) {
  ctx.font = '12px "Inter", system-ui, sans-serif';
  ctx.lineWidth = 1;
  ctx.strokeStyle = cor("--borda-suave", "#252A33");
  ctx.fillStyle = cor("--texto-secundario", "#858D98");
  ctx.textAlign = "right";
  for (let v = yMin; v <= yMax; v += passo) {
    const y = M.t + ((yMax - v) / (yMax - yMin)) * (h - M.t - M.b);
    ctx.beginPath();
    ctx.moveTo(M.l, y);
    ctx.lineTo(w - M.r, y);
    ctx.stroke();
    ctx.fillText(String(v).replace("-", "−"), M.l - 6, y + 4);
  }
}

function eixoFreq(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.textAlign = "center";
  [31.5, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000].forEach((f, i) => {
    const x = xLog(f, w);
    ctx.beginPath();
    ctx.moveTo(x, M.t);
    ctx.lineTo(x, h - M.b);
    ctx.stroke();
    // gráfico estreito (celular): um rótulo sim, um não, para não encostarem
    if (w >= 420 || i % 2 === 1) ctx.fillText(f >= 1000 ? `${f / 1000}k` : String(f).replace(".", ","), x, h - M.b + 14);
  });
}

function desenharRta(canvas: HTMLCanvasElement | null, d: LeituraRta) {
  const p = preparar(canvas);
  if (!p) return;
  const { ctx, w, h } = p;
  const yMin = -100;
  const yMax = 0;
  eixoY(ctx, w, h, yMin, yMax, 20);
  eixoFreq(ctx, w, h);
  const larg = (w - M.l - M.r) / Math.max(1, d.centros.length);
  ctx.fillStyle = cor("--cor-nivel", "#3CB371");
  d.centros.forEach((fc, i) => {
    const v = d.db[i];
    if (v === null || v === undefined) return;
    const alt = Math.max(0, Math.min(1, (v - yMin) / (yMax - yMin))) * (h - M.t - M.b);
    ctx.fillRect(xLog(fc, w) - larg * 0.4, h - M.b - alt, larg * 0.8, alt);
  });
}

/** Eixos do RTA sem dados: a área fica pronta, com as faixas de frequência, antes de ligar o microfone. */
function desenharEixosRta(canvas: HTMLCanvasElement | null) {
  const p = preparar(canvas);
  if (!p) return;
  const { ctx, w, h } = p;
  eixoY(ctx, w, h, -100, 0, 20);
  eixoFreq(ctx, w, h);
}

function desenharLinha(canvas: HTMLCanvasElement | null, xs: number[], ys: number[], yMin: number, yMax: number, passo: number, eixoX: "freq" | "tempo", passoMs = 0) {
  const p = preparar(canvas);
  if (!p) return;
  const { ctx, w, h } = p;
  eixoY(ctx, w, h, yMin, yMax, passo);
  const total = ys.length * passoMs;
  const xDe = (i: number) => (eixoX === "freq" ? xLog(xs[i]!, w) : M.l + ((i * passoMs) / Math.max(1, total)) * (w - M.l - M.r));
  if (eixoX === "freq") eixoFreq(ctx, w, h);
  else {
    ctx.textAlign = "center";
    for (let ms = 0; ms <= total; ms += 200) ctx.fillText(`${(ms / 1000).toFixed(1).replace(".", ",")} s`, M.l + (ms / total) * (w - M.l - M.r), h - M.b + 14);
  }
  ctx.strokeStyle = cor("--cor-destaque", "#E09E3A");
  ctx.lineWidth = 2;
  ctx.beginPath();
  ys.forEach((v, i) => {
    const vv = Math.max(yMin, Math.min(yMax, v));
    const y = M.t + ((yMax - vv) / (yMax - yMin)) * (h - M.t - M.b);
    if (i === 0) ctx.moveTo(xDe(i), y);
    else ctx.lineTo(xDe(i), y);
  });
  ctx.stroke();
}

/** Depois de aplicar um corte, espera este tempo antes de sugerir outro: o apito leva um instante para morrer. */
const PAUSA_APOS_CORTE_MS = 4000;

export function Medicao() {
  const [disp, setDisp] = useState<DispositivosMedicao | null>(null);
  const [erroDisp, setErroDisp] = useState("");
  const [entrada, setEntrada] = useState("");
  const [saida, setSaida] = useState("");
  const [simulado, setSimulado] = useState(false);
  const [rtaLigado, setRtaLigado] = useState(false);
  const [rtaInfo, setRtaInfo] = useState("");
  const [microfonia, setMicrofonia] = useState<NonNullable<LeituraRta["microfonia"]>>([]);
  // O aviso ao vivo pisca (o tom some e volta): a sugestão usa a última microfonia vista até a pessoa cortar ou desligar o RTA.
  const [ultimaMicrofonia, setUltimaMicrofonia] = useState<TomDetectado[]>([]);
  const [cortando, setCortando] = useState<TomDetectado[] | null>(null);
  const naoSugerirAte = useRef(0);
  const fecharCorte = useCallback(() => setCortando(null), []);
  // Demonstração: um apito de mentira, calculado aqui (sem microfone e sem som).
  const demo = useRef<MicrofoniaSimulada | null>(null);
  const [simulandoApito, setSimulandoApito] = useState(false);
  const [nivel, setNivel] = useState(-30);
  const [confirmaVolume, setConfirmaVolume] = useState(false);
  const [medindo, setMedindo] = useState(false);
  const [status, setStatus] = useState("");
  const [resultado, setResultado] = useState<ResultadoSweep | null>(null);
  const [nomeCaixa, setNomeCaixa] = useState("");
  const [caixas, setCaixas] = useState<Array<{ nome: string; chegada_ms: number }>>([]);
  const [alinhamento, setAlinhamento] = useState<ResultadoAlinhamento | null>(null);
  const canvasRta = useRef<HTMLCanvasElement>(null);
  const canvasResp = useRef<HTMLCanvasElement>(null);
  const canvasIr = useRef<HTMLCanvasElement>(null);
  const rtaVivo = useRef(false);
  const secaoResultado = useRef<HTMLElement>(null);
  // No modo direto o RTA usa o microfone do próprio aparelho (sem o computador).
  const capturaLocal = useRef<CapturaMicrofone | null>(null);
  const detectorLocal = useRef<DetectorMicrofonia | null>(null);

  useEffect(() => {
    if (!modoDireto.peek()) {
      api.medicaoDispositivos().then(
        (d) => {
          setDisp(d);
          if (!d.disponivel) setSimulado(true);
        },
        (e) => setErroDisp(mensagemDe(e, "Não foi possível listar os dispositivos de áudio.")),
      );
    }
    // Ao sair da tela, o RTA para (a entrada de áudio fica livre).
    return () => {
      if (capturaLocal.current) {
        void capturaLocal.current.parar();
        capturaLocal.current = null;
      }
      if (rtaVivo.current) {
        rtaVivo.current = false;
        void api.rtaParar().catch(() => undefined);
      }
    };
  }, []);

  const largura = useLargura();
  useEffect(() => {
    if (!rtaLigado) desenharEixosRta(canvasRta.current);
  }, [rtaLigado, largura]);

  useEffect(() => {
    if (!rtaLigado) return;
    let parado = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const local = demo.current !== null || (modoDireto.peek() && capturaLocal.current !== null);
    const mostrarMicrofonia = (avisos: NonNullable<LeituraRta["microfonia"]>, valeParaCortar: boolean) => {
      setMicrofonia(avisos);
      if (valeParaCortar && avisos.length > 0 && Date.now() >= naoSugerirAte.current) setUltimaMicrofonia(avisos.map(({ freq, db }) => ({ freq, db })));
    };
    const ler = async () => {
      try {
        if (local) {
          const fonte = demo.current ?? capturaLocal.current;
          if (!fonte || !detectorLocal.current) throw new Error("O microfone não está ligado.");
          const bloco = fonte instanceof MicrofoniaSimulada ? fonte.bloco(efeitoDaBandaDoAux(DEMO_AUX, DEMO_BANDA)) : fonte.ler();
          const e = espectroTercoOitava(bloco, FS_PADRAO);
          const avisos = detectorLocal.current.atualizar(bloco, FS_PADRAO);
          if (parado) return;
          const d = { centros: e.centros, db: e.db, pico_dbfs: e.pico_dbfs, microfonia: avisos };
          desenharRta(canvasRta.current, d);
          setRtaInfo(`${demo.current ? "Simulado. " : ""}Pico: ${d.pico_dbfs} dBFS`);
          mostrarMicrofonia(avisos, true);
        } else {
          const d = await api.rtaLer();
          if (parado) return;
          desenharRta(canvasRta.current, d);
          setRtaInfo(`${d.simulado ? "Simulado. " : ""}Pico: ${d.pico_dbfs} dBFS`);
          // A sala de mentira do servidor nunca sugere corte em uma mesa de verdade.
          mostrarMicrofonia(d.microfonia ?? [], !d.simulado || modoDemo.peek());
        }
      } catch (e) {
        setRtaInfo(mensagemDe(e, "Falha ao ler o RTA."));
      }
      if (!parado) timer = setTimeout(() => void ler(), 250);
    };
    void ler();
    return () => {
      parado = true;
      if (timer) clearTimeout(timer);
    };
  }, [rtaLigado]);

  useEffect(() => {
    if (!resultado) return;
    // O resultado fica abaixo da dobra: leva o olho até ele quando a medição termina.
    secaoResultado.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }, [resultado]);

  // Redesenha também quando a janela muda de tamanho.
  useEffect(() => {
    if (!resultado) return;
    desenharLinha(canvasResp.current, resultado.resposta.freq, resultado.resposta.db, -30, 30, 10, "freq");
    desenharLinha(canvasIr.current, [], resultado.envelope_db, -80, 0, 20, "tempo", resultado.envelope_ms);
  }, [resultado, largura]);

  const dispositivo = (v: string): number | null => (v === "" ? null : Number(v));

  const pararRta = async () => {
    rtaVivo.current = false;
    setRtaLigado(false);
    setMicrofonia([]);
    setUltimaMicrofonia([]);
    if (demo.current) {
      demo.current = null;
      setSimulandoApito(false);
      return;
    }
    if (capturaLocal.current) {
      const cap = capturaLocal.current;
      capturaLocal.current = null;
      await cap.parar();
      return;
    }
    try {
      await api.rtaParar();
    } catch {
      /* já parado */
    }
  };

  const alternarRta = async () => {
    if (rtaLigado) return pararRta();
    if (modoDireto.peek()) {
      try {
        const cap = new CapturaMicrofone();
        await cap.iniciar();
        capturaLocal.current = cap;
        detectorLocal.current = new DetectorMicrofonia();
        setRtaLigado(true);
      } catch (e) {
        mostrarAviso(mensagemDe(e, "Não foi possível ligar o microfone do aparelho."), "erro", 8000);
      }
      return;
    }
    try {
      await api.rtaIniciar(dispositivo(entrada), simulado);
      rtaVivo.current = true;
      setRtaLigado(true);
    } catch (e) {
      mostrarAviso(mensagemDe(e, "Não foi possível ligar o RTA."), "erro");
    }
  };

  const simularMicrofonia = async () => {
    if (rtaLigado) await pararRta();
    if (!modoDemo.peek()) return; // só na demonstração: um apito de mentira não pode virar corte na mesa de verdade
    demo.current = new MicrofoniaSimulada(efeitoDaBandaDoAux(DEMO_AUX, DEMO_BANDA));
    detectorLocal.current = new DetectorMicrofonia();
    naoSugerirAte.current = 0;
    setSimulandoApito(true);
    setRtaLigado(true);
  };

  // Saiu da demonstração com o apito de mentira ligado: ele para e a sugestão some.
  const emDemo = modoDemo.value;
  useEffect(() => {
    if (emDemo || !demo.current) return;
    setCortando(null);
    void pararRta();
  }, [emDemo]);

  const aoAplicarCorte = () => {
    naoSugerirAte.current = Date.now() + PAUSA_APOS_CORTE_MS;
    setUltimaMicrofonia([]);
    setCortando(null);
  };

  const medir = async () => {
    if (medindo) return;
    if (!simulado && !confirmaVolume) {
      mostrarAviso("Marque a confirmação de volume antes de tocar o teste.", "erro");
      return;
    }
    if (rtaLigado) await pararRta();
    setMedindo(true);
    setStatus(simulado ? "Simulando… (alguns segundos)" : "Tocando o teste… fique em silêncio (cerca de 10 s)");
    try {
      const r = await api.sweep({ entrada: dispositivo(entrada), saida: dispositivo(saida), nivel_db: nivel, simulado, confirmar_volume: confirmaVolume });
      setResultado(r);
      setStatus("Pronto.");
    } catch (e) {
      setStatus("");
      mostrarAviso(mensagemDe(e, "A medição falhou."), "erro", 8000);
    } finally {
      setMedindo(false);
    }
  };

  // Guarda a medição atual como uma caixa; com duas guardadas, o servidor compara e sugere o atraso.
  const guardarCaixa = async () => {
    if (!resultado) return;
    const nome = nomeCaixa.trim() || `Caixa ${caixas.length + 1}`;
    const nova = [...caixas.filter((c) => c.nome !== nome), { nome, chegada_ms: resultado.chegada_ms }].slice(-2);
    setCaixas(nova);
    setNomeCaixa("");
    setAlinhamento(null);
    if (nova.length < 2) return;
    try {
      setAlinhamento(await api.alinhamento({ chegada_a_ms: nova[0]!.chegada_ms, chegada_b_ms: nova[1]!.chegada_ms, nome_a: nova[0]!.nome, nome_b: nova[1]!.nome }));
    } catch (e) {
      mostrarAviso(mensagemDe(e, "Não foi possível comparar as caixas."), "erro", 8000);
    }
  };

  const opcoes = (lista: DispositivosMedicao["entradas"] | undefined) =>
    (lista ?? []).map((d) => (
      <option key={d.id} value={d.id}>
        {d.nome} ({d.api})
      </option>
    ));

  const medio = resultado?.rt60.rt60_medio;

  return (
    <section class="tela tela-fixa tela-medicao" aria-labelledby="titulo-medicao">
      <header class="tela-cabecalho">
        <h1 id="titulo-medicao">Medição da sala</h1>
        <p class="suave">
          {modoDireto.value
            ? "Espectro ao vivo (RTA) pelo microfone deste aparelho. O teste com sweep precisa do computador do painel."
            : "Mede o som da igreja com um microfone ligado ao computador do painel. Só o administrador vê esta tela."}
        </p>
      </header>

      {!modoDireto.value && (
      <section class="cartao">
        <h2>1. Entrada e saída de áudio</h2>
        <div class="medicao-audio">
        <label class="campo-rotulo">
          Entrada (microfone){" "}
          <select class="seletor" value={entrada} onChange={(e) => setEntrada((e.target as HTMLSelectElement).value)}>
            <option value="">Entrada padrão do computador</option>
            {opcoes(disp?.entradas)}
          </select>
        </label>
        <label class="campo-rotulo">
          Saída (caixas){" "}
          <select class="seletor" value={saida} onChange={(e) => setSaida((e.target as HTMLSelectElement).value)}>
            <option value="">Saída padrão do computador</option>
            {opcoes(disp?.saidas)}
          </select>
        </label>
        </div>
        <label class="capacidade">
          <input
            type="checkbox"
            checked={simulado}
            onChange={(e) => {
              setSimulado((e.target as HTMLInputElement).checked);
              if (rtaLigado) void pararRta();
            }}
          />
          <span>Modo simulado (sala de mentira, para treinar)</span>
        </label>
        <p class="suave">
          {erroDisp ||
            (disp && !disp.disponivel
              ? `${disp.motivo ?? "Áudio indisponível."} Use o modo simulado para testar.`
              : "Dica: para medir pela mesa, escolha a saída USB da mesa e o microfone de medição na entrada.")}
        </p>
      </section>
      )}

      <section class="cartao">
        <header class="cartao-cabecalho">
          <h2>{modoDireto.value ? "" : "2. "}Espectro ao vivo (RTA)</h2>
          <div class="linha">
            {emDemo && !rtaLigado && <Botao onClick={() => void simularMicrofonia()}>Simular microfonia</Botao>}
            <Botao variante={rtaLigado ? "secundario" : "primario"} onClick={() => void alternarRta()}>
              {simulandoApito ? "Parar simulação" : rtaLigado ? "Desligar RTA" : "Ligar RTA"}
            </Botao>
          </div>
        </header>
        {/* Acima do gráfico: no tablet e no celular, embaixo dele o botão ficava fora da tela */}
        {ultimaMicrofonia.length > 0 && (
          <div class="corte-chamada">
            <span>Última microfonia: {ultimaMicrofonia.map((t) => tomTexto(t.freq)).join(" e ")}.</span>
            <Botao variante="primario" onClick={() => setCortando(ultimaMicrofonia)}>
              Ver corte sugerido
            </Botao>
          </div>
        )}
        <DesfazerCorte />
        <canvas ref={canvasRta} class="grafico" width={800} height={220} aria-label="Espectro ao vivo" />
        <span class="suave" role="status">
          {rtaLigado ? rtaInfo : "Desligado. Toque em Ligar RTA: o espectro aparece aqui, ao vivo, pelo microfone deste aparelho."}
        </span>
        {simulandoApito && (
          <p class="medicao-aviso medicao-info">
            Apito de mentira no {nomeDoDestino(DEMO_AUX)}, sem som e sem microfone. Espere o aviso, veja o corte sugerido e escolha {nomeDoDestino(DEMO_AUX)}.
          </p>
        )}
        {microfonia.map((m) => (
          <p key={m.banda_eq} class="medicao-aviso medicao-alerta" role="alert">
            Possível microfonia perto de {tomTexto(m.freq)}
            {m.subindo ? ", e o som está subindo" : ""}. Abaixe o ganho do microfone ou corte a faixa de {m.banda_eq >= 1000 ? `${String(m.banda_eq / 1000).replace(".", ",")} kHz` : `${m.banda_eq} Hz`} no EQ.
          </p>
        ))}
      </section>
      {cortando && <JanelaCortes tons={cortando} aoFechar={fecharCorte} aoAplicar={aoAplicarCorte} />}

      {!modoDireto.value && (
      <section class="cartao">
        <h2>3. Teste da sala (sweep)</h2>
        <p class="suave">O teste toca um chiado que sobe de grave a agudo por cerca de 6 segundos, pelas caixas. Fique em silêncio durante o teste.</p>
        <label class="ajuste">
          <span class="ajuste-topo">
            <span>Volume do teste</span>
            <output class="ajuste-valor">{nivel} dBFS</output>
          </span>
          <input type="range" class="fader" min={-60} max={-6} step={1} value={nivel} onInput={(e) => setNivel(Number((e.target as HTMLInputElement).value))} />
        </label>
        {!simulado && (
          <label class="capacidade">
            <input type="checkbox" checked={confirmaVolume} onChange={(e) => setConfirmaVolume((e.target as HTMLInputElement).checked)} />
            <span>Abaixei o volume geral e avisei quem está na igreja: o teste vai sair pelas caixas</span>
          </label>
        )}
        <div class="linha">
          <Botao variante="primario" ocupado={medindo} disabled={!simulado && !confirmaVolume} onClick={() => void medir()}>
            Medir a sala
          </Botao>
          <span role="status">{status}</span>
        </div>
      </section>
      )}

      {resultado && (
        <section class="cartao" aria-label="Resultado" ref={secaoResultado}>
          <h2>Resultado</h2>
          {resultado.diagnostico.map((d, i) => (
            <p key={i} class={`medicao-aviso medicao-${d.nivel}`}>
              {d.texto}
            </p>
          ))}
          <h3>Resposta de frequência</h3>
          <canvas ref={canvasResp} class="grafico" width={800} height={220} aria-label="Resposta de frequência" />
          <h3>Reverberação (RT60) por faixa</h3>
          <div class="tabela-rt60">
            {resultado.rt60.bandas.map((b) => (
              <div key={b.freq} class="leitura">
                <span>{b.freq >= 1000 ? `${b.freq / 1000} kHz` : `${b.freq} Hz`}</span>
                <b>{b.rt60 === null ? "—" : `${b.rt60.toFixed(2).replace(".", ",")} s`}</b>
              </div>
            ))}
          </div>
          <h3>Decaimento do som</h3>
          <canvas ref={canvasIr} class="grafico" width={800} height={200} aria-label="Decaimento do som" />
          <p class="suave">
            {resultado.simulado ? "RESULTADO SIMULADO (sala de mentira). " : ""}RT60 médio (500 Hz–1 kHz): {medio === null || medio === undefined ? "—" : `${medio.toFixed(2).replace(".", ",")} s`}. Clareza C50: {resultado.rt60.c50_db} dB,
            C80: {resultado.rt60.c80_db} dB. Sinal/ruído: {resultado.snr_db} dB.
          </p>
        </section>
      )}

      {resultado && (
        <section class="cartao" aria-label="Alinhamento das caixas">
          <h2>Alinhar duas caixas</h2>
          <p class="suave">
            Meça uma caixa por vez (só ela ligada), com o microfone no mesmo lugar, e guarde cada medição com o nome da caixa. Com duas guardadas, o painel diz quanto atrasar a que está mais perto.
          </p>
          <div class="linha">
            <input class="entrada-texto" type="text" aria-label="Nome da caixa" placeholder={`Caixa ${caixas.length + 1}`} maxLength={40} value={nomeCaixa} onInput={(e) => setNomeCaixa((e.target as HTMLInputElement).value)} />
            <Botao variante="secundario" onClick={() => void guardarCaixa()}>
              Guardar esta medição
            </Botao>
          </div>
          {caixas.length > 0 && (
            <ul class="suave">
              {caixas.map((c) => (
                <li key={c.nome}>
                  {c.nome}: chegada em {c.chegada_ms.toFixed(1).replace(".", ",")} ms
                </li>
              ))}
            </ul>
          )}
          {alinhamento && (
            <p class="medicao-aviso medicao-info" role="status">
              {alinhamento.texto}
            </p>
          )}
        </section>
      )}
      <GeradorSinal />
    </section>
  );
}
