import { AbasCanais } from "../componentes/AbasCanais";
import { signal } from "@preact/signals";
import { useCallback, useEffect, useState } from "preact/hooks";
import { Ajuste } from "../componentes/Ajuste";
import { Botao } from "../componentes/Botao";
import { confirmar } from "../componentes/Confirmacao";
import { CurvaEq } from "../componentes/CurvaEq";
import { Modal } from "../componentes/Modal";
import { SoVer } from "../componentes/SoVer";
import { useRtaMesa } from "../componentes/useRtaMesa";
import { eqGanhoParaDbTexto, eqQParaTexto } from "../dominio/db";
import { TIPO_BANDA_SINO, TIPO_PRATELEIRA, bandaTemPrateleira } from "../dominio/eq";
import {
  EQ_GANHO_ZERO,
  dbParaGanho,
  hzDoX,
  hzDaMesa,
  hzTexto,
  valorDeHz,
  xDaFreq,
} from "../dominio/eq";
import { idCanal, idEqCanal } from "../dominio/ids";
import { canaisVisiveis, podeNoCanalTela } from "../dominio/mixer";
import { mostrarAviso } from "../estado/avisos";
import { canalSelecionado } from "../estado/canal";
import { definir } from "../estado/comandos";
import { enviar } from "../estado/controlador";
import { HP_DESLIGADO, HP_MAX, HP_MIN, bandasDoCanal, hpDoCanal, lpDoCanal, hpLigadoDoCanal, hpParaLigar, hpParaMesa, hpSemLeitura, lembrarHp } from "../estado/eqCanal";
import { LP_DESLIGADO, hpHz, lpParaMesa } from "../dominio/filtros";
import { FiltroPassa, ModoFiltro } from "./FiltroPassa";
import { GeqInsertCanal } from "./GeqInsertCanal";
import { PresetsCanal } from "./PresetsCanal";
import { canalNaLista, estadoLido, nomeDado, nomeDoCanal, rotuloDoCanal, valorDe } from "../estado/mesa";
import { irPara } from "../estado/roteador";
import { admin, permissoes, somenteLeitura } from "../estado/sessao";

const BANDAS = [1, 2, 3, 4, 5];
const bandaAtiva = signal("3");
/** RTA da própria mesa ao fundo da curva (firmware 1.0.3). Fica ligado só nesta tela e é desligado ao sair. */
const rtaMesaLigado = signal(false);

/** HP e LP arrastados na curva; `null` = levado até a ponta, desliga. */
const arrastarFiltro = (c: number) => (filtro: "H" | "L", hz: number | null) => {
  if (filtro === "H") definir(idCanal(c, "hp_freq"), hz === null ? HP_DESLIGADO : hpParaMesa(hz));
  else definir(idCanal(c, "lp_freq"), hz === null ? LP_DESLIGADO : lpParaMesa(hz));
};

/** Curva do EQ do canal com pontos arrastáveis, para usar dentro de outras telas (visão Strip do canal). */
export function CurvaEqDoCanal({ c }: { c: number }) {
  const pode = podeNoCanalTela(permissoes.value, admin.value, c).eq;
  const travado = !pode || !estadoLido.value;
  const hp = hpDoCanal(c);
  const arrastar = (banda: number, hz: number, db: number) => {
    if (travado) return;
    definir(idEqCanal(c, "freq", banda), valorDeHz(hz));
    definir(idEqCanal(c, "ganho", banda), dbParaGanho(db));
  };
  return (
    <CurvaEq
      bandas={bandasDoCanal(c)}
      hp={hp}
      lp={lpDoCanal(c)}
      ativa={bandaAtiva.value}
      aoEscolher={(x) => (bandaAtiva.value = x)}
      aoArrastar={travado ? undefined : arrastar}
      aoArrastarFiltro={travado ? undefined : arrastarFiltro(c)}
      rotulo={`Curva do EQ do canal ${c}`}
    />
  );
}

/** Formato das bandas 1 e 5 (firmware 1.0.3): sino ou prateleira (shelf). A prateleira sobe ou desce tudo abaixo (graves) ou acima (agudos) da frequência. */
function FormatoDaBanda({ c, b, travado }: { c: number; b: number; travado: boolean }) {
  const id = idEqCanal(c, "tipo", b);
  const v = valorDe(id).value;
  const prateleira = v !== undefined && v === TIPO_PRATELEIRA[b];
  const escolher = (valor: number) => definir(id, valor);
  const nome = b === 1 ? "graves" : "agudos";
  return (
    <div class="abas abas-segmento" role="group" aria-label={`Formato da banda ${b}`}>
      <button type="button" class="aba" aria-pressed={v !== undefined && !prateleira} disabled={travado || v === undefined} onClick={() => escolher(TIPO_BANDA_SINO)}>
        Sino
      </button>
      <button type="button" class="aba" aria-pressed={prateleira} disabled={travado || v === undefined} title={`Prateleira de ${nome}: sobe ou desce tudo ${b === 1 ? "abaixo" : "acima"} da frequência`} onClick={() => escolher(TIPO_PRATELEIRA[b]!)}>
        Prateleira
      </button>
    </div>
  );
}

export function EqCanal() {
  const perms = permissoes.value;
  const eAdmin = admin.value;
  const visiveis = canaisVisiveis(perms, eAdmin);
  const c = visiveis.includes(canalSelecionado.value)
    ? canalSelecionado.value
    : (visiveis[0] ?? 1);
  const podeNoCanal = podeNoCanalTela(perms, eAdmin, c);
  const pode = podeNoCanal.eq;
  // Preset troca EQ, gate e compressor juntos: a mesma regra da aba Presets do canal.
  const temPresets = podeNoCanal.eq && podeNoCanal.dinamica;
  const [presetsAbertos, setPresetsAbertos] = useState(false);
  // Função estável: o Modal refaz o foco quando `aoFechar` muda, e a tela redesenha a cada leitura da mesa.
  const fecharPresets = useCallback(() => setPresetsAbertos(false), []);
  const lido = estadoLido.value;
  const travado = !pode || !lido;
  const bandas = bandasDoCanal(c);
  const hp = hpDoCanal(c);
  const lp = lpDoCanal(c);
  const hpSem = hpSemLeitura(c);
  const hpLigado = hpLigadoDoCanal(c);
  // Perto da ponta é o caminho de desligar arrastando: não vira a "última frequência usada".
  if (hpLigado && hp > 25) lembrarHp(c, hp);
  const idEqBypass = idCanal(c, "eq_bypass");
  const bypassV = valorDe(idEqBypass).value;
  const eqAtivo = bypassV === undefined ? true : bypassV === 1; // 1 = EQ ativo, 0 = bypass (confirmado na mesa em 2026-12-15)
  const ativa = bandaAtiva.value;
  const b = Number(ativa);
  // O RTA grava na mesa o canal selecionado: quem só vê não pode pedir.
  const podeRta = pode && !somenteLeitura.value;
  const rta = useRtaMesa(c, rtaMesaLigado.value && podeRta);
  // Ao sair da tela o RTA da mesa volta a ficar desligado (voltar depois não religa sozinho).
  useEffect(() => () => void (rtaMesaLigado.value = false), []);

  const arrastar = (banda: number, hz: number, db: number) => {
    if (travado) return;
    definir(idEqCanal(c, "freq", banda), valorDeHz(hz));
    definir(idEqCanal(c, "ganho", banda), dbParaGanho(db));
  };

  const zerar = async () => {
    const ok = await confirmar({
      titulo: `Zerar os ganhos do EQ do canal ${canalNaLista(c)}?`,
      texto:
        "As 5 bandas voltam para 0,0 dB. Frequências e larguras continuam iguais.",
      confirmar: "Zerar ganhos",
    });
    if (!ok) return;
    if (!enviar({ tipo: "eq_canal_zerar_ganhos", canal: c })) return;
    BANDAS.forEach(
      (n) => (valorDe(idEqCanal(c, "ganho", n)).value = EQ_GANHO_ZERO),
    );
    mostrarAviso(`Ganhos do EQ do canal ${canalNaLista(c)} zerados.`, "sucesso", 2000);
  };

  return (
    <section class="tela tela-larga" aria-labelledby="titulo-eq-canal">
      <header class="eq-topo">
        <Botao variante="fantasma" onClick={() => irPara("canal")}>
          ‹ Canal
        </Botao>
        <h1 id="titulo-eq-canal">
          <span class="suave">EQ · {nomeDado(String(c)) && `CH ${c} · `}</span>
          {nomeDoCanal(c)}
        </h1>
        <div class="eq-topo-acoes">
          <button
            type="button"
            class="botao botao-alternar"
            aria-pressed={eqAtivo}
            disabled={travado || bypassV === undefined}
            onClick={() => definir(idEqBypass, eqAtivo ? 0 : 1)}
          >
            {eqAtivo ? "EQ ativo" : "EQ desligado (bypass)"}
          </button>
          {temPresets && <Botao onClick={() => setPresetsAbertos(true)}>Presets</Botao>}
          <button
            type="button"
            class="botao botao-alternar"
            aria-pressed={rtaMesaLigado.value}
            disabled={!podeRta || !lido}
            title="Mostra o som que passa por este canal, medido pela própria mesa"
            onClick={() => (rtaMesaLigado.value = !rtaMesaLigado.value)}
          >
            {rtaMesaLigado.value ? "RTA da mesa: ligado" : "RTA da mesa"}
          </button>
          <Botao disabled={travado} onClick={() => void zerar()}>
            Zerar ganhos
          </Botao>
        </div>
      </header>

      <AbasCanais visiveis={visiveis} c={c} />

      {!pode && <SoVer partes="o EQ" />}

      <div class="eq-tela">
        <section class="cartao eq-curva-cartao">
          {rta.aviso && (
            <p class="suave" role="status">
              {rta.aviso}
            </p>
          )}
          <CurvaEq
            rta={rta.leitura}
            bandas={bandas}
            hp={hp}
            lp={lp}
            ativa={ativa}
            aoEscolher={(x) => (bandaAtiva.value = x)}
            aoArrastar={travado ? undefined : arrastar}
            aoArrastarFiltro={travado ? undefined : arrastarFiltro(c)}
            rotulo={`Curva do EQ do canal ${c}`}
          />
          {pode && (
            <p class="suave">
              Arraste um ponto: para os lados muda a frequência, para cima e para
              baixo muda o ganho. HP e LP vão para os lados; na ponta, desligam.
            </p>
          )}
        </section>

        <div class="abas eq-bandas" role="tablist" aria-label="Banda do EQ">
          <button
            type="button"
            role="tab"
            class="aba"
            style={{ "--cor-banda": "var(--texto-secundario)" }}
            aria-selected={ativa === "H"}
            onClick={() => (bandaAtiva.value = "H")}
          >
            HP
          </button>
          <button
            type="button"
            role="tab"
            class="aba"
            style={{ "--cor-banda": "var(--texto-secundario)" }}
            aria-selected={ativa === "L"}
            onClick={() => (bandaAtiva.value = "L")}
          >
            LP
          </button>
          {BANDAS.map((n) => (
            <button
              key={n}
              type="button"
              role="tab"
              class="aba"
              style={{ "--cor-banda": `var(--eq-banda-${n})` }}
              aria-selected={ativa === String(n)}
              onClick={() => (bandaAtiva.value = String(n))}
            >
              <span class="so-leitor">Banda </span>{n}
            </button>
          ))}
        </div>

        <section class="cartao">
          {ativa === "H" ? (
            <>
              <header class="cartao-cabecalho">
                <h2>Corta-graves (HP)</h2>
                <button
                  type="button"
                  class="botao botao-alternar"
                  aria-pressed={hpLigado}
                  disabled={travado || hpSem}
                  onClick={() => !hpSem && definir(idCanal(c, "hp_freq"), hpLigado ? HP_DESLIGADO : hpParaMesa(hpParaLigar(c)))}
                >
                  {hpSem ? "Corta-graves: —" : hpLigado ? "Corta-graves: ligado" : "Corta-graves: desligado"}
                </button>
              </header>
              <Ajuste
                id={idCanal(c, "hp_freq")}
                rotulo="Frequência do corta-graves"
                min={HP_MIN}
                max={HP_MAX}
                daMesa={(v) => (hpLigado ? hpHz(v) : HP_MIN)}
                paraMesa={(hz) => hpParaMesa(hz)}
                texto={(v) => (hpLigado ? hzTexto(hpHz(v)) : "desligado")}
                desabilitado={travado || !hpLigado}
              />
              <ModoFiltro idModo={idCanal(c, "hp_modo")} hp travado={travado} />
              <p class="suave">
                Tira o grave abaixo da frequência escolhida (ronco de palco, pancada no microfone). Para voz, algo entre 80 e 120 Hz costuma servir. Ao ligar de novo, o painel volta à última frequência usada (a mesa não guarda a frequência de um filtro desligado).
              </p>
            </>
          ) : ativa === "L" ? (
            <>
              <FiltroPassa id={idCanal(c, "lp_freq")} hp={false} travado={travado} idModo={idCanal(c, "lp_modo")} />
              <p class="suave">Tira o agudo acima da frequência escolhida (chiado, microfone com muito brilho). Desligado, a mesa não guarda a frequência: ao ligar de novo o painel volta à última usada.</p>
            </>
          ) : (
            <>
              <header class="cartao-cabecalho">
                <h2>Banda {b}</h2>
                <span class="etiqueta">
                  {bandas[b - 1]?.desligada
                    ? "Banda desligada na mesa"
                    : bandas[b - 1]?.forma === "prateleira-graves"
                      ? "Prateleira de graves"
                      : bandas[b - 1]?.forma === "prateleira-agudos"
                        ? "Prateleira de agudos"
                        : "Paramétrica"}
                </span>
              </header>
              {bandaTemPrateleira(b) && <FormatoDaBanda c={c} b={b} travado={travado} />}
              <Ajuste
                id={idEqCanal(c, "freq", b)}
                rotulo="Frequência"
                min={0}
                max={1000}
                daMesa={(v) => xDaFreq(hzDaMesa(v), 1000)}
                paraMesa={(p) => valorDeHz(hzDoX(p, 1000))}
                texto={(v) => hzTexto(hzDaMesa(v))}
                desabilitado={travado}
              />
              <Ajuste
                id={idEqCanal(c, "ganho", b)}
                rotulo="Ganho da banda"
                min={380}
                max={620}
                texto={(v) => eqGanhoParaDbTexto(v)}
                desabilitado={travado}
              />
              <Ajuste
                id={idEqCanal(c, "q", b)}
                rotulo="Largura (Q)"
                min={10}
                max={1000}
                step={5}
                texto={eqQParaTexto}
                desabilitado={travado}
              />
            </>
          )}
        </section>
      </div>
      <GeqInsertCanal c={c} travado={travado || !podeNoCanalTela(permissoes.value, admin.value, c).master} />

      {temPresets && presetsAbertos && (
        <Modal aberto larga titulo={`Presets do ${rotuloDoCanal(c)}`} aoFechar={fecharPresets}>
          <PresetsCanal key={c} c={c} />
        </Modal>
      )}
    </section>
  );
}
