import { useRolagemHorizontal } from "../componentes/useRolagemHorizontal";
import { signal } from "@preact/signals";
import { useEffect, useState } from "preact/hooks";
import { Botao } from "../componentes/Botao";
import { confirmar } from "../componentes/Confirmacao";
import { Fader } from "../componentes/Fader";
import { Medidor } from "../componentes/Medidor";
import { faderParaDbTexto } from "../dominio/db";
import { ID_MASTER, idCanal, idDca, idDigiFader, idDigiMute } from "../dominio/ids";
import { bancosDeCanais, canaisVisiveis, ganhoEntradaTexto, panTexto, podeAbrirCanal, rotuloBanco, soloLigado, SOLO_LIGADO, tamanhoBanco } from "../dominio/mixer";
import { podeNoCanal } from "../dominio/permissoes";
import { canalSelecionado, silenciouTudo } from "../estado/canal";
import { definir, definirVarios, valorDeMute } from "../estado/comandos";
import { enviar } from "../estado/controlador";
import { cenaAtiva, estadoLido, nomeDoCanal, valorDe } from "../estado/mesa";
import { irPara, podeAbrir } from "../estado/roteador";
import { admin, permissoes, somenteLeitura } from "../estado/sessao";

/** Banco escolhido: "b0", "b1"… ou "dca". Fica guardado ao trocar de tela. */
const banco = signal("b0");

function useLargura(): number {
  const [w, setW] = useState(typeof window === "undefined" ? 1280 : window.innerWidth);
  useEffect(() => {
    const ao = () => setW(window.innerWidth);
    window.addEventListener("resize", ao);
    return () => window.removeEventListener("resize", ao);
  }, []);
  return w;
}

/** Botão M (mute). A mesa usa 0 = mutado, 1 = aberto. */
function BotaoMute({ ids, rotulo, desabilitado }: { ids: number[]; rotulo: string; desabilitado: boolean }) {
  const v = valorDe(ids[0]!).value;
  const mutado = v === 0;
  return (
    <button
      type="button"
      class="botao-ms botao-mute"
      aria-pressed={mutado}
      aria-label={rotulo}
      title={rotulo}
      disabled={desabilitado || v === undefined}
      onClick={() => definirVarios(ids, valorDeMute(!mutado))}
    >
      M
    </button>
  );
}

function BotaoSolo({ id, rotulo, desabilitado }: { id: number; rotulo: string; desabilitado: boolean }) {
  const v = valorDe(id).value;
  const ligado = soloLigado(v);
  return (
    <button type="button" class="botao-ms botao-solo" aria-pressed={ligado} aria-label={rotulo} title={rotulo} disabled={desabilitado || v === undefined} onClick={() => definir(id, ligado ? 0 : SOLO_LIGADO)}>
      S
    </button>
  );
}

function FaixaCanal({ c }: { c: number }) {
  const pode = !somenteLeitura.value && (admin.value || podeNoCanal(permissoes.value, c));
  const travado = !pode || !estadoLido.value;
  const selecionado = canalSelecionado.value === c;
  const v48 = valorDe(idCanal(c, "48v")).value;
  const abrir = () => {
    canalSelecionado.value = c;
    if (podeAbrirCanal(permissoes.value, admin.value)) irPara("canal");
  };
  return (
    <div class={`faixa${selecionado ? " faixa-selecionada" : ""}`}>
      <button type="button" class="faixa-cabecalho" onClick={abrir} aria-label={`Canal ${c}: ${nomeDoCanal(c)}`}>
        <span class="faixa-num">CH {c}</span>
        <span class="faixa-nome">{nomeDoCanal(c)}</span>
        <span class="faixa-info">
          {v48 === 1 && <span class="selo-48v">48V</span>}
          <span>{panTexto(valorDe(idCanal(c, "pan")).value)}</span>
        </span>
      </button>
      <div class="faixa-fader">
        <Fader id={idCanal(c, "fader")} rotulo={`Volume do canal ${c}`} max={1300} texto={faderParaDbTexto} vertical desabilitado={travado} />
        <Medidor fonte={String(c)} rotulo={`Nível do canal ${c}`} />
      </div>
      <div class="faixa-botoes">
        <BotaoMute ids={[idCanal(c, "mute")]} rotulo={`Mutar canal ${c}`} desabilitado={travado} />
        <BotaoSolo id={idCanal(c, "solo")} rotulo={`Solo do canal ${c}`} desabilitado={travado} />
      </div>
    </div>
  );
}

function FaixaDigi() {
  const travado = !estadoLido.value;
  return (
    <div class="faixa faixa-digi">
      <button type="button" class="faixa-cabecalho" onClick={() => irPara("digifx")} aria-label="DIGI (mídia): abrir DIGI e FX">
        <span class="faixa-num">DIGI</span>
        <span class="faixa-nome">Mídia</span>
        <span class="faixa-info">L/R</span>
      </button>
      <div class="faixa-fader">
        <Fader id={idDigiFader(0)} tambem={[idDigiFader(1)]} rotulo="Volume do DIGI (mídia)" max={1300} texto={faderParaDbTexto} vertical desabilitado={travado} />
        <Medidor fonte="digi" rotulo="Nível do DIGI" />
      </div>
      <div class="faixa-botoes">
        <BotaoMute ids={[idDigiMute(0), idDigiMute(1)]} rotulo="Mutar DIGI (mídia)" desabilitado={travado} />
      </div>
    </div>
  );
}

function FaixaMaster() {
  const pode = admin.value || permissoes.value.master === true;
  const travado = !pode || !estadoLido.value;
  return (
    <aside class="faixa faixa-master" aria-label="Saída Master L/R">
      <div class="faixa-cabecalho faixa-cabecalho-fixo">
        <span class="faixa-num">SAÍDA</span>
        <span class="faixa-nome">Master</span>
      </div>
      <div class="faixa-fader">
        <Fader id={ID_MASTER.fader_l} tambem={[ID_MASTER.fader_r]} rotulo="Volume Master L/R" max={1300} texto={faderParaDbTexto} vertical desabilitado={travado} />
      </div>
      <div class="faixa-botoes">
        <BotaoMute ids={[ID_MASTER.mute_l, ID_MASTER.mute_r]} rotulo="Mutar Master" desabilitado={travado} />
        {podeAbrir("eq_saida") && (
          <button type="button" class="botao-ms" aria-label="Abrir o equalizador da saída" onClick={() => irPara("eq_saida")}>
            EQ
          </button>
        )}
      </div>
    </aside>
  );
}

function FaixaDca({ k }: { k: number }) {
  const liga = valorDe(idDca(k, "liga")).value;
  const travado = !estadoLido.value;
  return (
    <div class="faixa">
      <div class="faixa-cabecalho faixa-cabecalho-fixo">
        <span class="faixa-num">DCA {k}</span>
        <span class="faixa-nome">Grupo</span>
      </div>
      <div class="faixa-fader">
        <Fader id={idDca(k, "fader")} rotulo={`Volume do DCA ${k}`} max={1300} texto={faderParaDbTexto} vertical desabilitado={travado} />
      </div>
      <div class="faixa-botoes">
        <button type="button" class="botao-ms" aria-pressed={liga === 1} aria-label={`Ligar ou desligar o DCA ${k}`} disabled={travado || liga === undefined} onClick={() => definir(idDca(k, "liga"), liga === 1 ? 0 : 1)}>
          {liga === 1 ? "ON" : "OFF"}
        </button>
      </div>
    </div>
  );
}

function ResumoCanal() {
  const c = canalSelecionado.value;
  const v48 = valorDe(idCanal(c, "48v")).value;
  return (
    <div class="resumo-canal cartao">
      <strong>
        CH {c} · {nomeDoCanal(c)}
      </strong>
      <span class="suave">Ganho: {ganhoEntradaTexto(valorDe(idCanal(c, "ganho")).value)}</span>
      <span class="suave">Pan: {panTexto(valorDe(idCanal(c, "pan")).value)}</span>
      <span class="suave">48 V: {v48 === undefined ? "—" : v48 === 1 ? "ligado" : "desligado"}</span>
      {podeAbrirCanal(permissoes.value, admin.value) && (
        <Botao variante="primario" onClick={() => irPara("canal")}>
          Abrir canal completo
        </Botao>
      )}
    </div>
  );
}

export function Mixer() {
  const refFaixas = useRolagemHorizontal<HTMLDivElement>();
  const largura = useLargura();
  const perms = permissoes.value;
  const eAdmin = admin.value;
  const podeMaster = eAdmin || perms.master === true;
  const podeSilenciar = eAdmin || perms.mute_groups === true;
  const tam = tamanhoBanco(largura);
  const visiveis = canaisVisiveis(perms, eAdmin);
  const bancos = bancosDeCanais(visiveis, tam);
  const todos = tam >= 24;
  let atual = banco.value;
  if (atual === "dca" && !podeMaster) atual = "b0";
  const indice = /^b(\d+)$/.exec(atual) ? Number(atual.slice(1)) : -1;
  if (atual !== "dca" && (indice < 0 || indice >= bancos.length)) atual = "b0";
  const mostrados = todos ? visiveis : atual === "dca" ? [] : (bancos[Number(atual.slice(1))] ?? []);
  const ultimoBanco = atual === `b${bancos.length - 1}`;

  const silenciar = async () => {
    const ok = await confirmar({
      titulo: "Silenciar tudo?",
      texto: "Muta os 24 canais e o Master agora. Use em emergência (microfonia, barulho). Para voltar, toque em Desmutar tudo.",
      confirmar: "Silenciar tudo",
      perigo: true,
    });
    if (!ok) return;
    if (enviar({ tipo: "silenciar_tudo" })) silenciouTudo.value = true;
  };

  return (
    <section class="tela tela-larga" aria-labelledby="titulo-mixer">
      <header class="mixer-topo">
        <h1 id="titulo-mixer" class="so-leitor">
          Mixer
        </h1>
        <span class="etiqueta">Cena: {cenaAtiva.value || "nenhuma"}</span>
        {somenteLeitura.value && <span class="etiqueta">Só leitura: seu perfil não mexe na mesa</span>}
        <span class="mixer-topo-acoes">
          {podeSilenciar && silenciouTudo.value && (
            <Botao
              onClick={() => {
                if (enviar({ tipo: "desmutar_tudo" })) silenciouTudo.value = false;
              }}
            >
              Desmutar tudo
            </Botao>
          )}
          {podeSilenciar && (
            <Botao variante="perigo" disabled={!estadoLido.value} onClick={() => void silenciar()}>
              Silenciar tudo
            </Botao>
          )}
        </span>
      </header>

      {!todos && (
        <div class="abas" role="tablist" aria-label="Grupo de canais">
          {bancos.map((lista, i) => (
            <button key={i} type="button" role="tab" class="aba" aria-selected={atual === `b${i}`} onClick={() => (banco.value = `b${i}`)}>
              {i === 0 && lista.length > 1 ? `Canais ${rotuloBanco(lista)}` : rotuloBanco(lista)}
            </button>
          ))}
          {podeMaster && (
            <button type="button" role="tab" class="aba" aria-selected={atual === "dca"} onClick={() => (banco.value = "dca")}>
              DCA
            </button>
          )}
        </div>
      )}

      <div class="mixer-area">
        <div class={`faixas${todos ? " faixas-todas" : ""}`} ref={refFaixas}>
          {mostrados.map((c) => (
            <FaixaCanal key={c} c={c} />
          ))}
          {podeMaster && (todos || (atual !== "dca" && ultimoBanco)) && <FaixaDigi />}
          {atual === "dca" && !todos && [1, 2, 3, 4].map((k) => <FaixaDca key={k} k={k} />)}
          {visiveis.length === 0 && <p class="vazio">Seu perfil não tem canais liberados.</p>}
        </div>
        {(podeMaster || somenteLeitura.value) && <FaixaMaster />}
      </div>
      {todos && podeMaster && (
        <div class="faixas faixas-dca" aria-label="Grupos DCA">
          {[1, 2, 3, 4].map((k) => (
            <FaixaDca key={k} k={k} />
          ))}
        </div>
      )}
      {visiveis.length > 0 && <ResumoCanal />}
    </section>
  );
}
