import type { ComponentChildren } from "preact";
import { useEffect, useState } from "preact/hooks";
import { api } from "../api/rest";
import type { RespostaAutostart } from "../api/tipos";
import { Botao } from "../componentes/Botao";
import { confirmar } from "../componentes/Confirmacao";
import { BotaoTelaCheia } from "../componentes/BotaoTelaCheia";
import { ModalReconectar } from "../componentes/ModalReconectar";
import { SeletorTema } from "../componentes/SeletorTema";
import { SeloStatus } from "../componentes/SeloStatus";
import { mensagemDe } from "../componentes/useCarga";
import { atualizacao, conferirAtualizacao } from "../estado/atualizacao";
import { mostrarAviso } from "../estado/avisos";
import { conexao, iniciarTempoReal, sair } from "../estado/controlador";
import { ipMesa, modoDemo } from "../estado/mesa";
import { LinhaFirmware } from "../componentes/LinhaFirmware";
import { instalado, instalar, origemSegura, podeInstalar } from "../estado/pwa";
import { admin, usuario } from "../estado/sessao";
import { rotuloPapel } from "../dominio/perfis";
import { ModalRegistro } from "./sistema/Registro";
import { ModalBackup } from "./sistema/Backup";
import { ModalInterface } from "./sistema/Interface";
import { ModalSeguir } from "./sistema/Seguir";
import { ModalRoteamento } from "./sistema/Roteamento";
import { ModalUsbRec } from "./sistema/UsbRec";
import { ModalFone } from "./sistema/Fone";
import { ModalCatalogo } from "./sistema/Catalogo";
import { ModalPerfis } from "./sistema/Perfis";
import {
  ModalConectados,
  ModalConectarMesa,
  ModalNovidades,
} from "./sistema/Pequenos";
import { ModalUsuarios } from "./sistema/Usuarios";
import { ComoConectar } from "../componentes/ComoConectar";
import { Modal } from "../componentes/Modal";
import { abrirOnboarding } from "../estado/onboarding";
import { abrirAjuda } from "../estado/ajuda";

type Aberto =
  | "mesa"
  | "conectados"
  | "perfis"
  | "usuarios"
  | "backup"
  | "registro"
  | "interface"
  | "seguir"
  | "catalogo"
  | "roteamento"
  | "usb"
  | "fone"
  | "novidades"
  | "reconectar"
  | "como_conectar"
  | null;
type SecaoId = "mesa" | "acesso" | "aparelho" | "painel" | "ajuda";

function Item({
  titulo,
  sub,
  aoClicar,
  href,
  direita,
}: {
  titulo: string;
  sub?: string;
  aoClicar?: () => void;
  href?: string;
  direita?: ComponentChildren;
}) {
  const corpo = (
    <>
      <span class="item-texto">
        <span class="item-titulo">{titulo}</span>
        {sub && <span class="item-sub">{sub}</span>}
      </span>
      {direita ?? (aoClicar || href ? <span aria-hidden="true">›</span> : null)}
    </>
  );
  if (href)
    return (
      <a class="item-menu" href={href}>
        {corpo}
      </a>
    );
  if (aoClicar)
    return (
      <button type="button" class="item-menu" onClick={aoClicar}>
        {corpo}
      </button>
    );
  return <div class="item-menu item-menu-estatico">{corpo}</div>;
}

/** Inicialização com o Windows e endereço para os celulares (só o administrador muda). */
function Autostart({ parte }: { parte: "enderecos" | "inicio" }) {
  const [d, setD] = useState<RespostaAutostart | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    api.autostart().then(setD, () => setD(null));
  }, []);
  if (!d) return null;
  const alternar = async () => {
    setOcupado(true);
    try {
      const r = await api.definirAutostart(!d.iniciar_com_windows);
      setD(r);
      mostrarAviso(
        r.iniciar_com_windows
          ? "O painel vai abrir junto com o Windows."
          : "O painel não abre mais junto com o Windows.",
        "sucesso",
      );
    } catch (e) {
      mostrarAviso(
        mensagemDe(e, "Não foi possível mudar a inicialização."),
        "erro",
      );
    } finally {
      setOcupado(false);
    }
  };
  const enderecos = d.ips_locais.map((ip) => `http://${ip}:${d.porta}`);
  return (
    <>
      {parte === "enderecos" && (
        <Item
          titulo="Endereço para celulares e tablets"
          sub={
            enderecos.length
              ? enderecos.join("  ·  ")
              : "Nenhuma rede encontrada neste computador"
          }
        />
      )}
      {parte === "inicio" && (
        <Item
          titulo="Abrir o painel junto com o Windows"
          sub={
            admin.value
              ? "Liga sozinho quando o computador da igreja é ligado"
              : "Só o administrador pode mudar"
          }
          direita={
            <button
              type="button"
              role="switch"
              class="interruptor"
              aria-checked={d.iniciar_com_windows}
              aria-label="Abrir o painel junto com o Windows"
              disabled={!admin.value || ocupado}
              onClick={() => void alternar()}
            >
              <span />
            </button>
          }
        />
      )}
    </>
  );
}

/** Painel sem PIN: só o administrador liga; ligado, qualquer aparelho da rede entra como administrador. */
function SemPin() {
  const [ativo, setAtivo] = useState<boolean | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    api.verSemPin().then((r) => setAtivo(r.ativo), () => setAtivo(null));
  }, []);
  if (ativo === null) return null;
  const alternar = async () => {
    if (
      !ativo &&
      !(await confirmar({
        titulo: "Entrar no painel sem PIN?",
        texto: "Qualquer aparelho conectado à rede da igreja vai entrar como administrador, com acesso a tudo (usuários, atualizações e a mesa). Você pode desligar quando quiser.",
        confirmar: "Tirar o PIN",
        perigo: true,
      }))
    )
      return;
    setOcupado(true);
    try {
      const r = await api.mudarSemPin(!ativo);
      setAtivo(r.ativo);
      mostrarAviso(r.ativo ? "O painel agora abre sem PIN." : "O painel voltou a pedir PIN.", "sucesso");
    } catch (e) {
      mostrarAviso(mensagemDe(e, "Não foi possível mudar."), "erro");
    } finally {
      setOcupado(false);
    }
  };
  return (
    <Item
      titulo="Entrar sem PIN"
      sub="Desligado: cada aparelho digita o PIN ou a senha. Ligado: qualquer aparelho da rede entra como administrador"
      direita={
        <button type="button" role="switch" class="interruptor" aria-checked={ativo} aria-label="Entrar no painel sem PIN" disabled={ocupado} onClick={() => void alternar()}>
          <span />
        </button>
      }
    />
  );
}

/** "Instalar como aplicativo": só aparece quando dá para instalar, ou para explicar por que não dá. */
function InstalarApp() {
  if (instalado.value) return null;
  if (podeInstalar.value)
    return (
      <Item
        titulo="Instalar aplicativo no aparelho"
        sub="Adiciona à tela inicial para abrir em tela cheia, sem a barra do navegador"
        aoClicar={() =>
          void instalar().then((ok) => {
            if (ok) mostrarAviso("Aplicativo instalado.", "sucesso");
          })
        }
      />
    );
  if (!origemSegura())
    return (
      <Item
        titulo="Instalar aplicativo no aparelho"
        sub="Pelo endereço da rede (http://…) o celular não instala como aplicativo. Use “Adicionar à tela inicial” no menu do navegador, que funciona como atalho."
      />
    );
  return null;
}

export function Sistema() {
  const [aberto, setAberto] = useState<Aberto>(null);
  const fechar = () => setAberto(null);
  const eAdmin = admin.value;

  const alternarDemo = async () => {
    try {
      const r = await api.definirModoDemo(!modoDemo.value);
      modoDemo.value = r.modo_demo;
      mostrarAviso(
        r.modo_demo
          ? "Modo Demonstração ativado."
          : "Modo Demonstração desativado. Procurando a mesa física…",
        r.modo_demo ? "sucesso" : "info",
        3500,
      );
      iniciarTempoReal();
    } catch (e) {
      mostrarAviso(
        mensagemDe(e, "Não foi possível alterar o Modo Demonstração."),
        "erro",
      );
    }
  };

  const procurarAtualizacao = async () => {
    const info = await conferirAtualizacao(true);
    if (!info || info.erro)
      mostrarAviso(
        info?.erro ?? "Não foi possível consultar as atualizações agora.",
        "erro",
      );
    else if (!info.nova)
      mostrarAviso(
        `Você já está na versão mais recente (${info.atual}).`,
        "sucesso",
      );
  };

  const [secao, setSecao] = useState<SecaoId>("mesa");
  const secoes: Array<{
    id: SecaoId;
    titulo: string;
    sub: string;
    visivel: boolean;
  }> = [
    {
      id: "mesa",
      titulo: "Mesa e conexão",
      sub: "Estado, endereço e demonstração",
      visivel: true,
    },
    {
      id: "acesso",
      titulo: "Quem usa o painel",
      sub: "Usuários, perfis e aparelhos",
      visivel: eAdmin,
    },
    {
      id: "aparelho",
      titulo: "Este aparelho",
      sub: "Tema, tela cheia e sair",
      visivel: true,
    },
    {
      id: "painel",
      titulo: "O painel no computador",
      sub: "Versão, celulares e emergência",
      visivel: true,
    },
    {
      id: "ajuda",
      titulo: "Guias e novidades",
      sub: "Manuais, rede e o que mudou",
      visivel: true,
    },
  ];
  const lista = secoes.filter((s) => s.visivel);
  const ativa: SecaoId = lista.some((s) => s.id === secao)
    ? secao
    : (lista[0] as { id: SecaoId }).id;
  const classe = (id: SecaoId) =>
    `sistema-secao${ativa === id ? " ativa" : ""}`;

  return (
    <section
      class="tela tela-fixa tela-sistema"
      aria-labelledby="titulo-sistema"
    >
      <header class="tela-cabecalho">
        <h1 id="titulo-sistema">Sistema</h1>
      </header>

      <div class="sistema-layout">
        <nav
          class="sistema-nav"
          role="tablist"
          aria-label="Seções do sistema"
          aria-orientation="vertical"
        >
          {lista.map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              class="sistema-nav-item"
              aria-selected={ativa === s.id}
              onClick={() => setSecao(s.id)}
            >
              <span class="item-titulo">{s.titulo}</span>
              <span class="item-sub">{s.sub}</span>
            </button>
          ))}
        </nav>

        <div class="sistema-painel">
          <div
            class={classe("mesa")}
            role="tabpanel"
            aria-label="Mesa e conexão"
          >
            <div class="cartao cartao-status">
              <SeloStatus estado={conexao.value} />
              <span class="suave">
                {modoDemo.value
                  ? "Simulação local ativa · Todos os controles liberados para teste"
                  : `Duonn AXIOS 24S · endereço ${ipMesa.value}:8088`}
              </span>
              <LinhaFirmware />
              {conexao.value === "mesa_fora" && (
                <Botao
                  variante="primario"
                  onClick={() => setAberto("reconectar")}
                >
                  Como reconectar
                </Botao>
              )}
            </div>
            <div class="cartao menu-lista">
              {eAdmin && (
                <Item
                  titulo="Conectar à mesa"
                  sub="Procurar a mesa na rede, endereço IP e teste de conexão"
                  aoClicar={() => setAberto("mesa")}
                />
              )}
              {eAdmin && (
                <Item
                  titulo="Fone e solo"
                  sub="Modo de solo, limpar todos os solos e o que o fone escuta (antes ou depois do volume) em cada fonte"
                  aoClicar={() => setAberto("fone")}
                />
              )}
              {eAdmin && (
                <Item
                  titulo="Roteamento de entradas e saídas"
                  sub="De qual conector vem cada canal e qual retorno sai por cada saída. Abre só para olhar"
                  aoClicar={() => setAberto("roteamento")}
                />
              )}
              {eAdmin && (
                <Item
                  titulo="USB de gravação (REC)"
                  sub="O que a USB grava para o computador (REC1–16) e onde entra o que ele toca. Abre só para olhar"
                  aoClicar={() => setAberto("usb")}
                />
              )}
              {eAdmin && (
                <Item
                  titulo="Modo Demonstração (mesa virtual)"
                  sub="Ativar simulação para treinar ou demonstrar sem a mesa"
                  aoClicar={() => void alternarDemo()}
                  direita={
                    <span
                      class={`etiqueta${modoDemo.value ? " etiqueta-ativa" : ""}`}
                    >
                      {modoDemo.value ? "Ativo" : "Desativado"}
                    </span>
                  }
                />
              )}
              {!eAdmin && (
                <Item
                  titulo="Conectar à mesa"
                  sub="Só o administrador procura a mesa e muda o endereço"
                />
              )}
            </div>
          </div>

          {eAdmin && (
            <div
              class={classe("acesso")}
              role="tabpanel"
              aria-label="Quem usa o painel"
            >
              <div class="cartao menu-lista">
                <Item
                  titulo="Usuários e permissões"
                  sub="Quem pode mexer nos canais, retornos e Master; senha e PIN"
                  aoClicar={() => setAberto("usuarios")}
                />
                <Item
                  titulo="Perfis de acesso"
                  sub="O que cada perfil pode fazer; veja a tela como ele vê"
                  aoClicar={() => setAberto("perfis")}
                />
                <Item
                  titulo="Aparelhos conectados"
                  sub="Veja quem está usando o painel agora"
                  aoClicar={() => setAberto("conectados")}
                />
                <Item
                  titulo="Registro de alterações"
                  sub="Quem mexeu em quê e quando, com filtro por pessoa e por dia"
                  aoClicar={() => setAberto("registro")}
                />
              </div>
            </div>
          )}

          <div
            class={classe("aparelho")}
            role="tabpanel"
            aria-label="Este aparelho"
          >
            <div class="cartao cartao-status">
              <span>
                Conectado como: <strong>{usuario.value?.nome}</strong> (
                {rotuloPapel(usuario.value?.papel)})
              </span>
            </div>
            <div class="cartao menu-lista">
              <div class="item-menu item-menu-estatico">
                <span class="item-texto">
                  <span class="item-titulo">Tema visual</span>
                  <span class="item-sub">
                    O tema muda só as cores; os controles ficam no mesmo lugar
                  </span>
                </span>
                <SeletorTema />
              </div>
              <div class="item-menu item-menu-estatico">
                <span class="item-texto">
                  <span class="item-titulo">Tela cheia</span>
                  <span class="item-sub">
                    Esconde o cabeçalho para ver só o que interessa no culto ou
                    no show
                  </span>
                </span>
                <BotaoTelaCheia />
              </div>
              <InstalarApp />
              <Item titulo="Seguir outro aparelho" sub="Acompanhar a tela de outro operador, só olhando" aoClicar={() => setAberto("seguir")} />
              <Item titulo="Aparência do mixer" sub="Modo Normal, Analógico ou Palco, tamanho dos botões e trava do canal mutado" aoClicar={() => setAberto("interface")} />
              <Item
                titulo="Encerrar sessão (sair)"
                sub="Bloqueia o painel e volta para a tela de entrada"
                aoClicar={() => void sair()}
              />
            </div>
          </div>

          <div
            class={classe("painel")}
            role="tabpanel"
            aria-label="O painel no computador"
          >
            <div class="cartao menu-lista">
              <div class="item-menu item-menu-estatico">
                <span class="item-texto">
                  <span class="item-titulo">
                    Versão do painel: {atualizacao.value?.atual ?? "…"}
                  </span>
                  <span class="item-sub">
                    Quando sai uma versão nova, o administrador recebe um aviso
                    no topo
                  </span>
                </span>
                {eAdmin && (
                  <button
                    type="button"
                    class="botao"
                    onClick={() => void procurarAtualizacao()}
                  >
                    Procurar atualização
                  </button>
                )}
              </div>
              <Autostart parte="inicio" />
              {eAdmin && <SemPin />}
              <Autostart parte="enderecos" />
              <Item
                titulo="Como conectar celular, tablet e outros computadores"
                sub="Endereços e passo a passo para cada tipo de aparelho"
                aoClicar={() => setAberto("como_conectar")}
              />
              {eAdmin && (
                <Item
                  titulo="Backup e restauração"
                  sub="Guardar cenas, presets, nomes e perfis em um arquivo, ou restaurar de um"
                  aoClicar={() => setAberto("backup")}
                />
              )}
              {eAdmin && (
                <Item
                  titulo="Refazer a configuração inicial"
                  sub="Abre de novo o passo a passo: achar a mesa e conectar aparelhos"
                  aoClicar={() => abrirOnboarding()}
                />
              )}
              <div class="item-menu item-menu-estatico">
                <span class="item-texto">
                  <span class="item-titulo">Modo emergência no celular</span>
                  <span class="item-sub">
                    Para quando o PC estiver desligado: só volume, mute,
                    retornos e Master, direto na mesa. Só um aparelho por vez.
                    Baixe a página com o PC ligado e guarde o arquivo no
                    celular.
                  </span>
                  <span class="linha">
                    <a
                      class="botao botao-primario botao-link"
                      href="/emergencia.html"
                      download="modo-emergencia-mesa.html"
                    >
                      Baixar página
                    </a>
                    <a
                      class="botao botao-link"
                      href="/emergencia.html"
                      target="_blank"
                      rel="noopener"
                    >
                      Abrir para ver
                    </a>
                    <button
                      type="button"
                      class="botao"
                      onClick={() => abrirAjuda("guia", "modo-emergencia")}
                    >
                      Como usar
                    </button>
                  </span>
                </span>
              </div>
            </div>
          </div>

          <div class={classe("ajuda")} role="tabpanel" aria-label="Guias e novidades">
            <div class="cartao menu-lista">
              <Item
                titulo="Central de ajuda"
                sub="Passo a passo do culto, problemas comuns, guias e glossário"
                aoClicar={() => abrirAjuda("culto")}
              />
              <Item
                titulo="Guia de referência"
                sub="O que cada botão e campo faz, com exemplos"
                aoClicar={() => abrirAjuda("guia")}
              />
              <Item
                titulo="Rede e Wi-Fi"
                sub="Configuração dos roteadores A e B e fiação"
                aoClicar={() => abrirAjuda("rede")}
              />
              <Item
                titulo="Catálogo visual"
                sub="Cores, botões e medidor de cada tema"
                aoClicar={() => setAberto("catalogo")}
              />
              <Item
                titulo="Novidades"
                sub="O que mudou em cada versão e onde funciona (app ou PC)"
                aoClicar={() => setAberto("novidades")}
              />
              <Item
                titulo="Mesa desconectada?"
                sub="Passo a passo para reconectar"
                aoClicar={() => setAberto("reconectar")}
              />
            </div>
          </div>
        </div>
      </div>

      {aberto === "mesa" && <ModalConectarMesa aoFechar={fechar} />}
      {aberto === "reconectar" && <ModalReconectar aoFechar={fechar} />}
      {aberto === "conectados" && <ModalConectados aoFechar={fechar} />}
      {aberto === "perfis" && <ModalPerfis aoFechar={fechar} />}
      {aberto === "usuarios" && <ModalUsuarios aoFechar={fechar} />}
      {aberto === "backup" && <ModalBackup aoFechar={fechar} />}
      {aberto === "registro" && <ModalRegistro aoFechar={fechar} />}
      {aberto === "interface" && <ModalInterface aoFechar={fechar} />}
      {aberto === "seguir" && <ModalSeguir aoFechar={fechar} />}
      {aberto === "catalogo" && <ModalCatalogo aoFechar={fechar} />}
      {aberto === "roteamento" && <ModalRoteamento aoFechar={fechar} />}
      {aberto === "usb" && <ModalUsbRec aoFechar={fechar} />}
      {aberto === "fone" && <ModalFone aoFechar={fechar} />}
      {aberto === "novidades" && <ModalNovidades aoFechar={fechar} />}
      {aberto === "como_conectar" && (
        <Modal aberto titulo="Como conectar outros aparelhos" aoFechar={fechar} acoes={<Botao onClick={fechar}>Fechar</Botao>}>
          <ComoConectar />
        </Modal>
      )}
    </section>
  );
}
