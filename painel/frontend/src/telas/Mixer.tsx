import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { canaisDaVisao } from "../dominio/visoes";
import { podeCriarVisao, visoes } from "../estado/visoes";
import { EditorDeVisao } from "./EditorDeVisao";
import { carregarVisualCanais } from "../estado/visualCanais";
import { useLargura } from "../componentes/useLargura";
import { telaBaixa } from "../estado/telaCheia";
import { useRolagemHorizontal } from "../componentes/useRolagemHorizontal";
import { signal } from "@preact/signals";
import { Botao } from "../componentes/Botao";
import { MarcaDoCanal, estiloDaCor } from "../componentes/MarcaDoCanal";
import { BotaoSoloDca } from "../componentes/BotaoSoloDca";
import { BotaoLimparSolo, BotaoMute, BotaoSolo } from "../componentes/BotoesMS";
import { confirmar } from "../componentes/Confirmacao";
import { Fader } from "../componentes/Fader";
import { Medidor } from "../componentes/Medidor";
import { MutesDoMixer } from "../componentes/MutesDoMixer";
import { LedsDinamica, MiniEq } from "../componentes/MiniEq";
import { LedCompAux, MiniGeq } from "../componentes/MiniGeq";
import { auxPermitidos } from "../dominio/retornos";
import { faderParaDbTexto } from "../dominio/db";
import { ID_MASTER, idAux, idCanal, idDca, idDigiFader, idDigiMute } from "../dominio/ids";
import { bancosDeCanais, canaisVisiveis, ganhoEntradaTexto, opcoesPorTela, panTexto, podeAbrirCanal, podeNoCanalTela, quantosPorTela, rotuloBanco, tamanhoBanco, type LugarDasFaixas } from "../dominio/mixer";
import { podeNoCanal } from "../dominio/permissoes";
import { registrarMixer } from "../estado/atalhos";
import { auxSelecionado, canaisPorTela, canalSelecionado, escolherCanaisPorTela, escolherVisaoMixer, silenciouTudo, visaoMixer } from "../estado/canal";
import { definir } from "../estado/comandos";
import { enviar } from "../estado/controlador";
import { masterLigado } from "../estado/linkMaster";
import { cenaAtiva, estadoLido, nomeDoAux, nomeDoCanal, nomeDoGrupo, valorDe } from "../estado/mesa";
import { irPara, podeAbrir } from "../estado/roteador";
import { seguindo } from "../estado/espelho";
import { admin, permissoes, somenteLeitura } from "../estado/sessao";
import { FaixaDetalhada, FaixaMedidores } from "./MixerDetalhado";

/** Banco escolhido: "b0", "b1"… ou "dca". Fica guardado ao trocar de tela. */
/** A visão detalhada (4 canais por linha, 2 linhas) só cabe de verdade em tela larga; no tablet ela se sobrepõe. */
const LARGURA_DETALHADA = 1000;
/** A partir daqui o Master fica ao lado; abaixo (tablet deitado) ele é a aba MASTER para não apertar os canais. */
const LARGURA_MASTER_AO_LADO = 1280;

const banco = signal("b0");

/** Só para os testes: volta ao primeiro grupo de canais e à quantidade de fábrica. */
export function reiniciarMixer(): void {
  banco.value = "b0";
  canaisPorTela.value = {};
}

function FaixaCanal({ c }: { c: number }) {
  const podeCanal = podeNoCanalTela(permissoes.value, admin.value, c);
  const mostraDinamica = podeCanal.eq || podeCanal.dinamica;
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
      <button type="button" class="faixa-cabecalho" style={estiloDaCor(c)} onClick={abrir} aria-label={`Canal ${c}: ${nomeDoCanal(c)}`}>
        <span class="faixa-num">
          <MarcaDoCanal c={c} /> <span class="faixa-prefixo">CH </span>
          {c}
        </span>
        <span class="faixa-nome">{nomeDoCanal(c)}</span>
        <span class="faixa-ajustes" title="Ganho de entrada e pan do canal">
          {ganhoEntradaTexto(valorDe(idCanal(c, "ganho")).value)} · {panTexto(valorDe(idCanal(c, "pan")).value)}
        </span>
        <span class="faixa-info">
          {v48 === 1 && <span class="selo-48v">48V</span>}
          <span class="pan-texto">{panTexto(valorDe(idCanal(c, "pan")).value)}</span>
        </span>
        {mostraDinamica && (
          <span class="faixa-dinamica">
            <MiniEq c={c} />
            <LedsDinamica c={c} />
          </span>
        )}
      </button>
      <div class="faixa-fader">
        <Fader id={idCanal(c, "fader")} rotulo={`Volume do canal ${c}`} max={1300} texto={faderParaDbTexto} vertical desabilitado={travado} idMute={idCanal(c, "mute")} />
        <Medidor fonte={String(c)} rotulo={`Nível do canal ${c}`} />
      </div>
      <div class="faixa-botoes">
        <BotaoMute ids={[idCanal(c, "mute")]} alvo={c} rotulo={`Mutar canal ${c}`} desabilitado={travado} />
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
        <BotaoMute ids={[idDigiMute(0), idDigiMute(1)]} alvo="digi" rotulo="Mutar DIGI (mídia)" desabilitado={travado} />
      </div>
    </div>
  );
}

function FaixaMaster({ grande = false }: { grande?: boolean }) {
  const pode = admin.value || permissoes.value.master === true;
  const travado = !pode || !estadoLido.value;
  const junto = masterLigado();
  return (
    <aside class={`faixa faixa-master faixa-master-lr${grande ? " faixa-master-grande" : ""}`} aria-label="Saída Master L/R">
      {podeAbrir("eq_saida") ? (
        <button type="button" class="faixa-cabecalho" aria-label="Abrir o equalizador da saída (EQ Master)" onClick={() => irPara("eq_saida")}>
          <span class="faixa-num">SAÍDA · EQ ›</span>
          <span class="faixa-nome">Master</span>
          <span class="faixa-info" title="LINK L&R da mesa: com ele ligado, L e R andam juntos">{junto ? "L&R ligados" : "L e R soltos"}</span>
        </button>
      ) : (
        <div class="faixa-cabecalho faixa-cabecalho-fixo">
          <span class="faixa-num">SAÍDA</span>
          <span class="faixa-nome">Master</span>
          <span class="faixa-info" title="LINK L&R da mesa: com ele ligado, L e R andam juntos">{junto ? "L&R ligados" : "L e R soltos"}</span>
        </div>
      )}
      <div class="master-par">
        {(["l", "r"] as const).map((lado) => {
          const outro = lado === "l" ? "r" : "l";
          const maiusc = lado.toUpperCase();
          return (
            <div class="master-lado" key={lado}>
              <span class="master-letra">{maiusc}</span>
              <div class="faixa-fader">
                <Fader
                  id={ID_MASTER[`fader_${lado}`]}
                  tambem={junto ? [ID_MASTER[`fader_${outro}`]] : undefined}
                  rotulo={`Volume Master ${maiusc}`}
                  max={1300}
                  texto={faderParaDbTexto}
                  vertical
                  desabilitado={travado}
                />
              </div>
              <BotaoMute ids={junto ? [ID_MASTER.mute_l, ID_MASTER.mute_r] : [ID_MASTER[`mute_${lado}`]]} rotulo={`Mutar Master ${maiusc}`} desabilitado={travado} />
            </div>
          );
        })}
      </div>
    </aside>
  );
}

function FaixaAux({ k }: { k: number }) {
  const travado = somenteLeitura.value || !estadoLido.value;
  return (
    <div class="faixa faixa-aux-mixer">
      <button
        type="button"
        class="faixa-cabecalho"
        aria-label={`AUX ${k}: ${nomeDoAux(k)}`}
        onClick={() => {
          auxSelecionado.value = k;
          if (podeAbrir("retornos")) irPara("retornos");
        }}
      >
        <span class="faixa-num">AUX {k}</span>
        <span class="faixa-nome">{nomeDoAux(k) === `AUX ${k}` ? "Retorno" : nomeDoAux(k)}</span>
        <span class="faixa-dinamica">
          <MiniGeq k={k} />
          <LedCompAux k={k} />
        </span>
      </button>
      <div class="faixa-fader">
        <Fader id={idAux(k, "master_fader")} rotulo={`Volume do AUX ${k}`} max={1300} texto={faderParaDbTexto} vertical desabilitado={travado} />
        <Medidor fonte={`aux${k}`} rotulo={`Nível do AUX ${k}`} />
      </div>
      <div class="faixa-botoes">
        <BotaoMute ids={[idAux(k, "mute")]} alvo={`aux${k}`} rotulo={`Mutar AUX ${k}`} desabilitado={travado} />
      </div>
    </div>
  );
}

function FaixaDca({ k, noGrid = false }: { k: number; noGrid?: boolean }) {
  const liga = valorDe(idDca(k, "liga")).value;
  const travado = !estadoLido.value;
  return (
    <div class={`faixa${noGrid ? ` faixa-dca faixa-dca-${k}` : ""}`}>
      <div class="faixa-cabecalho faixa-cabecalho-fixo">
        <span class="faixa-num"><span class="faixa-prefixo">DCA </span>{k}</span>
        <span class="faixa-nome">{nomeDoGrupo("dca", k) === `DCA ${k}` ? "Grupo" : nomeDoGrupo("dca", k)}</span>
      </div>
      <div class="faixa-fader">
        <Fader id={idDca(k, "fader")} rotulo={`Volume do DCA ${k}`} max={1300} texto={faderParaDbTexto} vertical desabilitado={travado} />
      </div>
      <div class="faixa-botoes">
        <button type="button" class="botao-ms botao-dca" aria-pressed={liga === 1} aria-label={`Ligar ou desligar o DCA ${k}`} disabled={travado || liga === undefined} onClick={() => definir(idDca(k, "liga"), liga === 1 ? 0 : 1)}>
          {liga === 1 ? "ON" : "OFF"}
        </button>
        <BotaoSoloDca k={k} pequeno />
      </div>
    </div>
  );
}

/** Resumo do canal escolhido, numa linha só na barra do topo (o mixer não rola, então não cabe um cartão à parte). */
function ResumoCanal() {
  const c = canalSelecionado.value;
  const v48 = valorDe(idCanal(c, "48v")).value;
  return (
    <div class="resumo-canal">
      <strong>
        CH {c} · {nomeDoCanal(c)}
      </strong>
      <span class="suave resumo-detalhe">Ganho: {ganhoEntradaTexto(valorDe(idCanal(c, "ganho")).value)}</span>
      <span class="suave resumo-detalhe">Pan: {panTexto(valorDe(idCanal(c, "pan")).value)}</span>
      <span class="suave resumo-detalhe">48 V: {v48 === undefined ? "—" : v48 === 1 ? "ligado" : "desligado"}</span>
      {podeAbrirCanal(permissoes.value, admin.value) && (
        <Botao variante="primario" onClick={() => irPara("canal")}>
          Abrir canal
        </Botao>
      )}
    </div>
  );
}

export function Mixer() {
  const [editorVisao, setEditorVisao] = useState<"nova" | "editar" | null>(null);
  useEffect(() => void carregarVisualCanais(), []);
  const refFaixas = useRolagemHorizontal<HTMLDivElement>();
  const largura = useLargura();
  const perms = permissoes.value;
  const eAdmin = admin.value;
  const podeMaster = eAdmin || perms.master === true;
  const podeVerMaster = podeMaster || somenteLeitura.value;
  // visão detalhada (como a mesa): 8 canais por tela, cada um com ganho, 48 V, pan e envios; só em tela larga
  const baixa = telaBaixa.value; // celular deitado: só a visão geral cabe
  const detalhada = visaoMixer.value === "detalhada" && largura >= LARGURA_DETALHADA && !baixa;
  // tela larga ou visão Detalhada (como a mesa original): o Master fica sempre à direita; nas demais estreitas vira a aba MASTER
  const masterAoLado = !baixa && (largura >= LARGURA_MASTER_AO_LADO || detalhada);
  const verMaster = podeVerMaster && !masterAoLado;
  const podeSilenciar = eAdmin || perms.mute_groups === true;
  // celular deitado: os 24 canais de uma vez (2 fileiras de 12), pequenos mas tudo à vista, como o app original da mesa
  const deFabrica = detalhada ? 8 : baixa && largura >= 700 && visaoMixer.value === "geral" ? 24 : tamanhoBanco(largura);
  const visiveis = canaisVisiveis(perms, eAdmin);
  // quantos canais por vez: a pessoa escolhe (4, 8, 12 ou 24, conforme o que cabe) e a escolha vale para esta visão neste aparelho
  const lugar: LugarDasFaixas = detalhada ? "detalhada" : baixa && largura >= 700 ? "deitado" : "geral";
  const opcoes = opcoesPorTela(lugar, largura, visiveis.length);
  const tam = quantosPorTela(canaisPorTela.value[lugar], deFabrica, opcoes);
  const bancos = bancosDeCanais(visiveis, tam);
  const todosLargos = !detalhada && tam >= 24;
  let atual = banco.value;
  if ((atual === "dca" || atual === "digi") && !podeMaster) atual = "b0";
  if (atual === "dca" && todosLargos) atual = "b0"; // os 4 DCA já estão na grade dos 24 canais
  if (atual === "master" && !verMaster) atual = "b0";
  if (atual === "aux" && auxPermitidos(perms, eAdmin).length === 0) atual = "b0";
  const indice = /^b(\d+)$/.exec(atual) ? Number(atual.slice(1)) : -1;
  const visaoSel = atual.startsWith("v:") ? visoes.value.find((v) => v.id === atual.slice(2)) : undefined;
  if (atual.startsWith("v:") && !visaoSel) atual = "b0";
  if (atual !== "dca" && atual !== "aux" && atual !== "digi" && atual !== "master" && !visaoSel && (indice < 0 || indice >= bancos.length)) atual = "b0";
  const auxs = auxPermitidos(perms, eAdmin);
  const emAux = atual === "aux" && auxs.length > 0;
  const emDigi = atual === "digi" && podeMaster;
  const emMaster = atual === "master" && verMaster;
  const todos = todosLargos && !emAux && !emDigi && !emMaster && !visaoSel;
  const mostrados = visaoSel ? canaisDaVisao(visaoSel, visiveis) : todos ? visiveis : atual === "dca" || atual === "aux" || atual === "digi" || atual === "master" ? [] : (bancos[Number(atual.slice(1))] ?? []);

  /** Troca a quantidade sem perder o lugar: continua à vista o canal escolhido ou, se ele não estava na tela, o primeiro dela. */
  const escolherQuantos = (n: number) => {
    const guia = mostrados.includes(canalSelecionado.value) || mostrados.length === 0 ? canalSelecionado.value : (mostrados[0] as number);
    banco.value = `b${n >= 24 ? 0 : Math.max(0, Math.floor(visiveis.indexOf(guia) / n))}`;
    escolherCanaisPorTela(lugar, n);
  };
  const seletorDeQuantos = opcoes.length > 1 && (
    <span class="abas-segmento mixer-quantos" role="group" aria-label="Canais por tela" title="Quantos canais ver de cada vez">
      <span class="mixer-quantos-rotulo" aria-hidden="true">
        Canais
      </span>
      {opcoes.map((n) => (
        <button key={n} type="button" class="aba" aria-pressed={n === tam && !visaoSel} aria-label={`${n} canais por tela`} onClick={() => escolherQuantos(n)}>
          {n}
        </button>
      ))}
    </span>
  );

  // celular em pé: ao lado do "Silenciar tudo"; deitado (ou sem esse botão), na linha das abas, para não gastar outra linha
  const quantosNoTopo = !baixa || (largura < 700 && podeSilenciar);

  // A fileira de abas rola no celular: a aba aberta (trocada pela quantidade ou pelo teclado) vem para a parte visível.
  const refAbas = useRef<HTMLDivElement>(null);
  useEffect(() => {
    refAbas.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [atual, tam]);

  // Atalhos de teclado: diz o que está à vista e como trocar de banco, na ordem das abas. (Na grade de 24 os DCA já estão na tela.)
  useLayoutEffect(() => {
    const bancoDe = (c: number) => (todosLargos ? 0 : bancos.findIndex((l) => l.includes(c)));
    const abas = [
      ...(todosLargos ? ["b0"] : bancos.map((_, i) => `b${i}`)),
      ...visoes.value.map((v) => `v:${v.id}`),
      ...(auxs.length > 0 ? ["aux"] : []),
      ...(verMaster ? ["master"] : []),
      ...(podeMaster ? ["digi"] : []),
      ...(podeMaster && !todosLargos ? ["dca"] : []),
    ];
    return registrarMixer({
      lista: visaoSel ? mostrados : visiveis,
      naTela: mostrados,
      mostrar: (c) => {
        if (!mostrados.includes(c) && bancoDe(c) >= 0) banco.value = `b${bancoDe(c)}`;
      },
      trocarBanco: (passo) => {
        const nova = abas[Math.max(0, abas.indexOf(atual)) + passo];
        if (nova) banco.value = nova;
      },
    });
  });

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
    <section class="tela tela-larga tela-mixer" aria-labelledby="titulo-mixer">
      <header class="mixer-topo">
        <h1 id="titulo-mixer" class="so-leitor">
          Mixer
        </h1>
        <span class="etiqueta etiqueta-cena">Cena: {cenaAtiva.value || "nenhuma"}</span>
        {somenteLeitura.value && <span class="etiqueta">{seguindo.value ? "Só olhando: você está seguindo outro aparelho" : "Só leitura: seu perfil não mexe na mesa"}</span>}
        {visiveis.length > 0 && <ResumoCanal />}
        <span class="mixer-topo-acoes">
          {largura >= LARGURA_DETALHADA && !baixa && (
            <span class="abas abas-segmento" role="group" aria-label="Visão do mixer">
              <button type="button" class="aba" aria-pressed={detalhada} onClick={() => escolherVisaoMixer("detalhada")}>
                Detalhada
              </button>
              <button type="button" class="aba" aria-pressed={!detalhada} onClick={() => escolherVisaoMixer("geral")}>
                Geral
              </button>
            </span>
          )}
          {quantosNoTopo && seletorDeQuantos}
          {visaoSel && <Botao onClick={() => setEditorVisao("editar")}>Editar visão</Botao>}
          {visiveis.length > 0 && podeCriarVisao() && !baixa && <Botao onClick={() => setEditorVisao("nova")}>+ Visão</Botao>}
          {!somenteLeitura.value && <BotaoLimparSolo canais={visiveis.filter((c) => eAdmin || podeNoCanal(perms, c))} desabilitado={!estadoLido.value} />}
          {podeSilenciar && (
            <Botao
              variante={silenciouTudo.value ? "primario" : "perigo"}
              disabled={!estadoLido.value}
              onClick={() => {
                if (!silenciouTudo.value) void silenciar();
                else if (enviar({ tipo: "desmutar_tudo" })) silenciouTudo.value = false;
              }}
            >
              {silenciouTudo.value ? "Desmutar tudo" : "Silenciar tudo"}
            </Botao>
          )}
        </span>
      </header>

      <div class="mixer-linha-abas">
      {(!todos || auxs.length > 0 || verMaster || visoes.value.length > 0) && (
        <div class="abas" role="tablist" aria-label="Grupo de canais" ref={refAbas}>
          {todosLargos && (
            <button type="button" role="tab" class="aba" aria-selected={todos} onClick={() => (banco.value = "b0")}>
              Canais 1–24
            </button>
          )}
          {!todosLargos && bancos.map((lista, i) => (
            <button key={i} type="button" role="tab" class="aba" aria-selected={atual === `b${i}`} onClick={() => (banco.value = `b${i}`)}>
              {i === 0 && lista.length > 1 ? `Canais ${rotuloBanco(lista)}` : rotuloBanco(lista)}
            </button>
          ))}
          {visoes.value.map((v) => (
            <button key={v.id} type="button" role="tab" class="aba" aria-selected={atual === `v:${v.id}`} onClick={() => (banco.value = `v:${v.id}`)}>
              {v.nome}
            </button>
          ))}
          {auxs.length > 0 && (
            <button type="button" role="tab" class="aba" aria-selected={atual === "aux"} onClick={() => (banco.value = "aux")}>
              AUX 1–8
            </button>
          )}
          {verMaster && (
            <button type="button" role="tab" class="aba" aria-selected={atual === "master"} onClick={() => (banco.value = "master")}>
              MASTER
            </button>
          )}
          {podeMaster && (
            <button type="button" role="tab" class="aba" aria-selected={atual === "digi"} onClick={() => (banco.value = "digi")}>
              DIGI
            </button>
          )}
          {podeMaster && !todosLargos && (
            <button type="button" role="tab" class="aba" aria-selected={atual === "dca"} onClick={() => (banco.value = "dca")}>
              DCA
            </button>
          )}
        </div>
      )}
      {podeSilenciar && !somenteLeitura.value && <MutesDoMixer />}
      {!quantosNoTopo && seletorDeQuantos}
      </div>

      <div class="mixer-area">
        <div data-quantos={tam} class={`faixas${detalhada && largura < LARGURA_MASTER_AO_LADO ? " faixas-det-compacta" : ""}${todos ? " faixas-todas" : ""}${emAux ? " faixas-aux" : ""}${!emAux && mostrados.length > 0 && mostrados.length <= 4 ? " faixas-poucas" : ""}${detalhada && atual !== "dca" && !emAux && !emDigi && !emMaster ? " faixas-det" : ""}`} ref={refFaixas}>
          {mostrados.map((c) => (detalhada ? <FaixaDetalhada key={c} c={c} /> : <FaixaCanal key={c} c={c} />))}
          {emMaster && <FaixaMaster grande />}
          {emDigi && <FaixaDigi />}
          {todos && podeMaster && [1, 2, 3, 4].map((k) => <FaixaDca key={k} k={k} noGrid />)}
          {emAux && auxs.map((k) => <FaixaAux key={k} k={k} />)}
          {atual === "dca" && !todos && [1, 2, 3, 4].map((k) => <FaixaDca key={k} k={k} />)}
          {visiveis.length === 0 && <p class="vazio">Seu perfil não tem canais liberados.</p>}
        </div>
        {masterAoLado && podeVerMaster && <FaixaMaster />}
      </div>
      {editorVisao && (
        <EditorDeVisao
          visao={editorVisao === "editar" ? visaoSel : undefined}
          canaisLiberados={visiveis}
          aoFechar={() => setEditorVisao(null)}
          aoSalvar={(id) => {
            banco.value = `v:${id}`;
            setEditorVisao(null);
          }}
        />
      )}
      {detalhada && visiveis.length > 0 && <FaixaMedidores comDigi={podeMaster} />}
    </section>
  );
}
