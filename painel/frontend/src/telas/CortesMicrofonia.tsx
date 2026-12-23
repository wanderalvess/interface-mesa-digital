import { useEffect, useRef, useState } from "preact/hooks";
import { Botao } from "../componentes/Botao";
import { Modal } from "../componentes/Modal";
import { useTamanho } from "../componentes/useTamanho";
import { bandasReforcadas, ganhoDoGeqEm, ganhosComCortes, GEQ_HZ, type SemCorte, type TomDetectado } from "../dominio/cortesMicrofonia";
import { geqTextoDb, hzDoX, hzTexto, xDaFreq, yDoDb } from "../dominio/eq";
import { idEqMaster } from "../dominio/ids";
import { mostrarAviso } from "../estado/avisos";
import {
  aplicarCorte,
  desfazerCorte,
  esquecerCorte,
  montarPlano,
  mudadosDepois,
  nomeDoDestino,
  ultimoCorte,
  type DestinoCorte,
  type ItemCorte,
  type PlanoLado,
} from "../estado/cortesMicrofonia";
import { estadoLido, valorDe } from "../estado/mesa";
import { somenteLeitura } from "../estado/sessao";

// Medição > microfonia: a pessoa diz onde apita, vê o que mudaria no equalizador gráfico e só então aplica.

const DESTINOS: DestinoCorte[] = ["principal", 1, 2, 3, 4, 5, 6, 7, 8];
const SEM_CONEXAO = "A mesa não está conectada: nada foi mudado.";
const nomeBanda = (b: number): string => hzTexto(GEQ_HZ[b - 1]!);
const dB = (v: number): string => `${geqTextoDb(v)} dB`;

/** Frequência do tom como a Medição mostra: "2,48 kHz" ou "640 Hz". */
export const tomTexto = (hz: number): string => (hz >= 1000 ? `${(hz / 1000).toFixed(2).replace(".", ",")} kHz` : `${Math.round(hz)} Hz`);

function textoSemCorte(s: SemCorte): string {
  const banda = s.banda === null ? "" : nomeBanda(s.banda);
  switch (s.motivo) {
    case "fora_da_faixa":
      return `${tomTexto(s.freq)} fica fora do alcance deste equalizador.`;
    case "sem_leitura":
      return `A banda de ${banda} ainda não foi lida da mesa.`;
    case "valor_estranho":
      return `A mesa informou um valor fora do normal na banda de ${banda}. Confira na própria mesa.`;
    case "banda_no_limite":
      return `A banda de ${banda} já está bem cortada. Cortar mais estraga o som: baixe o volume ou mude o microfone de lugar.`;
    case "total_no_limite":
      return "Este equalizador já tem cortes demais. Baixe o volume ou mude o microfone de lugar.";
    case "muitas_bandas":
      return `${tomTexto(s.freq)} ficou de fora: é melhor cortar poucas bandas por vez.`;
  }
}

const MARGEM = { esq: 30, dir: 6, topo: 8, base: 18 };
const PASSOS = 90;

/** Curva aproximada do equalizador antes (tracejada) e depois (cheia), com um ponto em cada banda cortada. */
function CurvaAntesDepois({ antes, depois, bandas, rotulo }: { antes: Array<number | undefined>; depois: Array<number | undefined>; bandas: number[]; rotulo: string }) {
  const [ref, { w, h }] = useTamanho<SVGSVGElement>({ w: 520, h: 150 });
  const larg = Math.max(1, w - MARGEM.esq - MARGEM.dir);
  const base = h - MARGEM.base;
  const x = (f: number) => MARGEM.esq + xDaFreq(f, larg);
  const y = (db: number) => yDoDb(Math.max(-15, Math.min(15, db)), MARGEM.topo, base);
  const linha = (g: Array<number | undefined>) =>
    Array.from({ length: PASSOS + 1 }, (_, i) => hzDoX((i / PASSOS) * larg, larg))
      .map((f, i) => `${i ? "L" : "M"}${x(f).toFixed(1)} ${y(ganhoDoGeqEm(f, g)).toFixed(1)}`)
      .join(" ");
  return (
    <svg ref={ref} class="corte-curva" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={rotulo}>
      {[12, 0, -12].map((db) => (
        <g key={db}>
          <line x1={MARGEM.esq} x2={w - MARGEM.dir} y1={y(db)} y2={y(db)} class={db === 0 ? "corte-zero" : "corte-grade"} />
          <text x={MARGEM.esq - 5} y={y(db) + 4} text-anchor="end">
            {db > 0 ? `+${db}` : db < 0 ? `−${-db}` : "0"}
          </text>
        </g>
      ))}
      {[100, 1000, 10000].map((f) => (
        <text key={f} x={x(f)} y={h - 4} text-anchor="middle">
          {hzTexto(f)}
        </text>
      ))}
      <path d={linha(antes)} class="corte-antes" />
      <path d={linha(depois)} class="corte-depois" />
      {bandas.map((b) => (
        <circle key={b} cx={x(GEQ_HZ[b - 1]!)} cy={y(ganhoDoGeqEm(GEQ_HZ[b - 1]!, depois))} r={4.5} class="corte-ponto" />
      ))}
    </svg>
  );
}

function PreviaLado({ l, rotulo }: { l: PlanoLado; rotulo: string }) {
  const { cortes, semCorte } = l.sugestao;
  const planas = l.ganhos.map(() => undefined);
  return (
    <section class="corte-lado" aria-label={rotulo}>
      <h3>{rotulo}</h3>
      {cortes.length > 0 && (
        <>
          <ul class="corte-lista">
            {cortes.map((c) => (
              <li key={c.banda}>
                <b>{nomeBanda(c.banda)}</b>
                <span>
                  de {dB(c.de)} para <b>{dB(c.para)}</b>
                </span>
              </li>
            ))}
          </ul>
          {/* GEQ desligado não muda o som: o "antes" que se ouve é uma linha reta */}
          <CurvaAntesDepois antes={l.ligado ? l.ganhos : planas} depois={ganhosComCortes(l.ganhos, cortes)} bandas={cortes.map((c) => c.banda)} rotulo={`Curva antes e depois: ${rotulo}`} />
        </>
      )}
      {semCorte.map((s) => (
        <p key={s.freq} class="medicao-aviso medicao-atencao">
          {textoSemCorte(s)}
        </p>
      ))}
    </section>
  );
}

/** Janela com a escolha do lugar e a prévia. `tons` fica parado enquanto ela está aberta (o aviso ao vivo pisca). */
export function JanelaCortes({ tons, aoFechar, aoAplicar }: { tons: TomDetectado[]; aoFechar: () => void; aoAplicar: () => void }) {
  const [destino, setDestino] = useState<DestinoCorte | null>(null);
  const [ligar, setLigar] = useState(false);
  const previa = useRef<HTMLDivElement>(null);
  // No celular a prévia fica abaixo da dobra: escolheu o lugar, ela vem para a vista (ninguém aplica sem ver).
  useEffect(() => {
    if (destino !== null) previa.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }, [destino]);
  const plano = destino === null ? null : montarPlano(destino, tons);
  const comCorte = plano?.lados.filter((l) => l.sugestao.cortes.length > 0) ?? [];
  const semLeitura = !estadoLido.value || comCorte.some((l) => l.ligado === undefined);
  const desligados = comCorte.filter((l) => l.ligado === false);
  const reforcos = [...new Set(desligados.flatMap((l) => bandasReforcadas(ganhosComCortes(l.ganhos, l.sugestao.cortes))))];
  // Bypass do EQ da saída: 0 = fora do caminho (PROTOCOLO.md). Nos AUX o sentido não foi conferido, então não se afirma nada.
  const bypass = destino === "principal" && (["l", "r"] as const).some((l) => valorDe(idEqMaster(l, "bypass")).value === 0);
  const l0 = plano?.lados[0];
  const iguais = plano !== null && plano.lados.every((l) => l.ligado === l0!.ligado && l.ganhos.every((v, i) => v === l0!.ganhos[i]));
  const podeAplicar = comCorte.length > 0 && !semLeitura && !somenteLeitura.value && (desligados.length === 0 || ligar);

  const aplicar = () => {
    if (!plano) return;
    const r = aplicarCorte(plano, ligar);
    if (r === "ok") {
      mostrarAviso(`Corte aplicado: ${nomeDoDestino(plano.destino)}. Dá para desfazer.`, "sucesso", 4000);
      aoAplicar();
    } else if (r === "mudou") mostrarAviso("Alguém mexeu neste equalizador agora. Nada foi mudado: confira a prévia de novo.", "aviso", 6000);
    else if (r === "geq_desligado") mostrarAviso("O equalizador gráfico está desligado: nada foi mudado.", "aviso", 6000);
    else mostrarAviso(SEM_CONEXAO, "erro", 5000);
  };

  return (
    <Modal
      aberto
      larga
      titulo="Corte contra microfonia"
      aoFechar={aoFechar}
      acoes={
        <>
          <Botao variante="fantasma" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao variante="primario" disabled={!podeAplicar} onClick={aplicar}>
            {desligados.length > 0 && ligar ? "Ligar e aplicar corte" : "Aplicar corte"}
          </Botao>
        </>
      }
    >
      <div class="corte-janela">
        <p class="suave">
          Apito em {tons.map((t) => tomTexto(t.freq)).join(" e ")}. O corte ajuda, mas baixar o volume ou mudar o microfone de lugar costuma resolver melhor.
        </p>
        <h3 id="corte-onde">Onde está apitando?</h3>
        <div class="corte-destinos" role="group" aria-labelledby="corte-onde">
          {DESTINOS.map((d) => (
            <button
              key={d}
              type="button"
              class="aba"
              aria-pressed={destino === d}
              onClick={() => {
                setDestino(d);
                setLigar(false); // a confirmação de ligar vale só para o lugar em que foi marcada
              }}
            >
              {nomeDoDestino(d)}
            </button>
          ))}
        </div>

        {plano === null ? (
          <p class="suave">Escolha o lugar para ver o que mudaria. Nada muda até você tocar em Aplicar corte.</p>
        ) : (
          <div class="corte-previa" ref={previa}>
            {somenteLeitura.value && <p class="medicao-aviso medicao-atencao">Este aparelho está só olhando: não dá para aplicar daqui.</p>}
            {semLeitura && <p class="medicao-aviso medicao-atencao">O painel ainda não leu este equalizador da mesa. Espere a conexão.</p>}
            {desligados.length > 0 && (
              <div class="medicao-aviso medicao-atencao corte-desligado">
                <p>
                  O equalizador gráfico deste lugar está <b>desligado</b>
                  {plano.lados.length > 1 && desligados.length < plano.lados.length ? ` no lado ${desligados[0]!.lado}` : ""}: só o corte não mudaria o som.
                </p>
                <label class="capacidade">
                  <input type="checkbox" checked={ligar} onChange={(e) => setLigar((e.target as HTMLInputElement).checked)} />
                  <span>Ligar junto com o corte. As 15 bandas passam a valer, não só a do corte.</span>
                </label>
                {reforcos.length > 0 && (
                  <p>
                    <b>Cuidado:</b> há bandas aumentadas ({reforcos.map(nomeBanda).join(", ")}). Ligar aumenta o volume delas e pode piorar o apito.
                  </p>
                )}
              </div>
            )}
            {bypass && <p class="medicao-aviso medicao-atencao">O EQ da saída está desligado (bypass). Pode ser que o corte não faça efeito: confira no EQ Saída.</p>}
            {(iguais ? [l0!] : plano.lados).map((l) => (
              <PreviaLado key={l.lado} l={l} rotulo={`${nomeDoDestino(plano.destino)}${l.lado === "" ? "" : iguais ? " (L e R)" : ` (${l.lado})`}`} />
            ))}
            {comCorte.length > 0 && <p class="suave">Tracejada: como está. Cheia: como fica. O desenho é aproximado.</p>}
          </div>
        )}
      </div>
    </Modal>
  );
}

const textoItem = (i: ItemCorte): string => {
  const lado = i.lado ? ` (${i.lado})` : "";
  if (i.banda === null) return `liga/desliga${lado}`;
  const agora = valorDe(i.id).value;
  return `${nomeBanda(i.banda)}${lado}${agora === undefined ? "" : `, agora em ${dB(agora)}`}`;
};

/** Faixa com o último corte e o Desfazer. Se alguém mexeu depois, pergunta antes de passar por cima. */
export function DesfazerCorte() {
  const [perguntando, setPerguntando] = useState(false);
  const c = ultimoCorte.value;
  if (!c) return null;
  const nome = nomeDoDestino(c.destino);
  const mudados = mudadosDepois(c);
  const nossos = c.itens.filter((i) => i.antes !== i.depois);
  const sobraAlgo = nossos.some((i) => i.banda !== null && !mudados.includes(i));
  const travado = !estadoLido.value || somenteLeitura.value;

  const voltar = (modo: "seguro" | "resto" | "tudo") => {
    const r = desfazerCorte(modo);
    if (r === "mudou") setPerguntando(true);
    else {
      if (r === "ok") mostrarAviso(modo === "resto" ? `${nome}: voltou o que ninguém tinha mexido.` : `${nome}: voltou ao que era antes do corte.`, "sucesso", 4000);
      else if (r === "sem_conexao") mostrarAviso(SEM_CONEXAO, "erro", 5000);
      setPerguntando(false);
    }
  };

  if (perguntando && mudados.length > 0)
    return (
      <div class="medicao-aviso medicao-atencao corte-conflito" role="alert">
        <p>
          {nome}: alguém mexeu depois do corte ({mudados.map(textoItem).join("; ")}). O que fazer?
        </p>
        <div class="linha">
          {sobraAlgo && <Botao disabled={travado} onClick={() => voltar("resto")}>Voltar só o resto</Botao>}
          <Botao disabled={travado} onClick={() => voltar("tudo")}>Desfazer tudo</Botao>
          <Botao
            variante="fantasma"
            onClick={() => {
              esquecerCorte();
              setPerguntando(false);
            }}
          >
            Deixar como está
          </Botao>
        </div>
      </div>
    );

  // L e R com o mesmo corte aparecem uma vez só.
  const resumo = [...new Set(nossos.map((i) => (i.banda === null ? "gráfico ligado" : `${nomeBanda(i.banda)} em ${dB(i.depois)}`)))].join(", ");
  return (
    <div class="faixa-desfazer" role="status">
      <span>
        Último corte: {nome}, {resumo}. Ouça: se ainda apitar, o aviso volta.
      </span>
      <Botao disabled={travado} onClick={() => voltar("seguro")}>
        Desfazer
      </Botao>
    </div>
  );
}
