import { useEffect, useRef } from "preact/hooks";
import { Avisos } from "./componentes/Avisos";
import { Botao } from "./componentes/Botao";
import { ConfirmacaoRaiz } from "./componentes/Confirmacao";
import { BarraInferior } from "./componentes/BarraInferior";
import { BotaoTelaCheia } from "./componentes/BotaoTelaCheia";
import { ChipPad } from "./componentes/ChipPad";
import { ChipPedidos } from "./componentes/ChipPedidos";
import { ChipSeguindo } from "./componentes/ChipSeguindo";
import { FaixaModoSeguro } from "./componentes/FaixaModoSeguro";
import { SeloConexao } from "./componentes/SeloConexao";
import { SomDemo } from "./componentes/SomDemo";
import { FaixaAtualizacao } from "./componentes/FaixaAtualizacao";
import { FaixaAtualizacaoApp } from "./componentes/FaixaAtualizacaoApp";
import { MenuTelasCompacto } from "./componentes/MenuTelasCompacto";
import { SeletorTema } from "./componentes/SeletorTema";
import { useLargura } from "./componentes/useLargura";
import { useRolagemHorizontal } from "./componentes/useRolagemHorizontal";
import { mostrarAviso } from "./estado/avisos";
import { ligarAtalhos } from "./estado/atalhos";
import { iniciarProcuraAutomatica } from "./estado/conexaoMesa";
import { conexao, iniciarSessao, sair } from "./estado/controlador";
import { entrarSemPin } from "./estado/login";
import { cenaAtiva } from "./estado/mesa";
import { modoDireto } from "./estado/modoDireto";
import { consultarSetup, onboardingPendente, setup } from "./estado/onboarding";
import {
  irPara,
  ligarHash,
  podeAbrir,
  telaAtual,
  telaInicial,
  telasVisiveis,
  TELAS_MENU,
} from "./estado/roteador";
import { ligarRetomada } from "./estado/retomada";
import { ligarVoltar } from "./estado/voltar";
import { ligarTelaBaixa, ligarTelaCheia, telaBaixa, telaCheia } from "./estado/telaCheia";
import {
  nomeDaPrevia,
  admin,
  restaurarSessao,
  sairDaPrevia,
  sessaoVerificada,
  usuario,
} from "./estado/sessao";
import { ConectarDireto } from "./telas/ConectarDireto";
import { Login } from "./telas/Login";
import { cenasLocal } from "./estado/cenasLocal";
import { Onboarding } from "./telas/Onboarding";
import { PrimeiroAcesso } from "./telas/PrimeiroAcesso";
import { TelaAtual } from "./telas/registro";

/** Telas que não aparecem no menu mas têm título próprio no topo. */
const ROTULO_DE_TELA_FORA_DO_MENU: Record<string, string> = {
  canal: "Canal",
  eq_canal: "EQ do canal",
  simples: "Mixer simples",
  config: "Configurações",
};

/** Telas que ocupam a janela inteira, sem rolagem da página (como a mesa e o AX Control). */
const TELAS_FIXAS = new Set<string>([
  "mixer",
  "retornos",
  "grupos",
  "digifx",
  "canal",
  "eq_saida",
  "sistema",
  "meu_retorno",
  "medicao",
]);

function MenuTelas() {
  const ref = useRolagemHorizontal<HTMLElement>();
  return (
    <nav class="menu" aria-label="Telas" ref={ref}>
      {telasVisiveis.value.map((t) => (
        <button
          key={t.id}
          type="button"
          class="menu-item"
          aria-current={telaAtual.value === t.id ? "page" : undefined}
          onClick={() => irPara(t.id)}
        >
          {t.rotulo}
        </button>
      ))}
    </nav>
  );
}

export function App() {
  const largura = useLargura();
  useEffect(() => {
    if (modoDireto.peek()) {
      sessaoVerificada.value = true; // sem servidor: não há sessão para restaurar; a pessoa toca em "Conectar"
      void cenasLocal.cenas(); // lista e cena em uso guardadas neste aparelho
    } else {
      // Primeiro vê se o painel está sem PIN; depois restaura a sessão e, se não houver e estiver sem PIN, entra sozinho.
      void consultarSetup()
        .then(() => restaurarSessao())
        .then((u) => {
          if (u) iniciarSessao(false);
          else if (setup.peek().semPin && setup.peek().estado === "ok") void entrarSemPin();
        });
    }
    const desligarHash = ligarHash();
    const desligarVoltar = ligarVoltar();
    const desligarCheia = ligarTelaCheia();
    const desligarBaixa = ligarTelaBaixa();
    const desligarAtalhos = ligarAtalhos();
    const desligarRetomada = ligarRetomada();
    return () => {
      desligarHash();
      desligarVoltar();
      desligarCheia();
      desligarBaixa();
      desligarAtalhos();
      desligarRetomada();
    };
  }, []);

  const logado = usuario.value !== null;
  const estadoConexao = conexao.value;
  const avisouQueda = useRef(false);
  // avisa em um balão passageiro (não numa faixa) quando a conexão cai de verdade ou volta. A queda só conta se durar alguns
  // segundos: ao abrir a página o estado passa por "mesa fora" por um instante, e isso não pode virar aviso.
  useEffect(() => {
    if (!logado) {
      avisouQueda.current = false;
      return;
    }
    let t: ReturnType<typeof setTimeout> | undefined;
    if (estadoConexao === "mesa_fora") {
      t = setTimeout(() => {
        avisouQueda.current = true;
        mostrarAviso(
          "Mesa desconectada. Toque no indicador no topo para ver como reconectar.",
          "aviso",
          7000,
        );
      }, 4000);
    } else if (estadoConexao === "painel_fora") {
      t = setTimeout(() => {
        avisouQueda.current = true;
        mostrarAviso(
          "Sem conexão com o painel. Toque no indicador no topo.",
          "erro",
          7000,
        );
      }, 3000);
    } else if (estadoConexao === "conectado" && avisouQueda.current) {
      avisouQueda.current = false;
      mostrarAviso("Conectado de novo.", "sucesso", 3000);
    }
    return () => {
      if (t) clearTimeout(t);
    };
  }, [logado, estadoConexao]);
  // quando a mesa some, o administrador recebe a procura automática (sugestão de um toque)
  useEffect(() => {
    if (!logado || modoDireto.value) return;
    return iniciarProcuraAutomatica();
  }, [logado]);

  const cheia = telaCheia.value || telaBaixa.value;
  // celular: telas na base da tela (em pé) ou numa trilha à esquerda (deitado), em vez da lista suspensa
  const barraInferior = telaBaixa.value;
  const rotuloTela =
    TELAS_MENU.find((t) => t.id === telaAtual.value)?.rotulo ?? ROTULO_DE_TELA_FORA_DO_MENU[telaAtual.value] ?? telaAtual.value;

  if (!logado) {
    return (
      <>
        {modoDireto.value ? (
          <ConectarDireto />
        ) : sessaoVerificada.value && setup.value.estado === "pendente" ? (
          <PrimeiroAcesso />
        ) : sessaoVerificada.value && setup.value.estado !== "carregando" ? (
          <Login />
        ) : (
          <main class="conteudo">
            <p class="suave">Verificando sessão…</p>
          </main>
        )}
        <Avisos />
        <ConfirmacaoRaiz />
      </>
    );
  }

  return (
    <div
      class={`app${TELAS_FIXAS.has(telaAtual.value) ? " app-fixo" : ""}${cheia ? " app-cheia" : ""}${barraInferior ? " app-barra" : ""}`}
    >
      {!cheia && (
        <header class="topo">
          <button
            type="button"
            class="topo-marca"
            aria-label="Painel Mesa AXIOS 24S: ir para o Início"
            onClick={() => irPara("inicio")}
          >
            Painel Mesa AXIOS 24S
          </button>
          <SeloConexao />
          <SomDemo />
          <ChipSeguindo />
          <ChipPad />
          <ChipPedidos />
          {!modoDireto.value && (
            <button
              type="button"
              class="botao botao-fantasma topo-cena"
              title="Ver ou trocar a cena"
              disabled={!podeAbrir("cenas")}
              onClick={() => irPara("cenas")}
            >
              Cena: {cenaAtiva.value || "nenhuma"}
            </button>
          )}
          <SeletorTema />
          <BotaoTelaCheia />
          <Botao variante="fantasma" onClick={() => sair()}>
            Sair
          </Botao>
        </header>
      )}

      {cheia ? (
        <div class="barra-cheia">
          {barraInferior ? (
            <span class="barra-titulo">{rotuloTela}</span>
          ) : largura < 1280 ? (
            <MenuTelasCompacto
              extras={
                telaBaixa.value && !telaCheia.value ? (
                  <>
                    <SeloConexao />
                    <SomDemo />
                    <SeletorTema />
                    <Botao variante="fantasma" onClick={() => sair()}>
                      Sair
                    </Botao>
                  </>
                ) : undefined
              }
            />
          ) : (
            <MenuTelas />
          )}
          <span class="barra-cheia-acoes">
            <SeloConexao />
            <SomDemo />
            <ChipSeguindo />
          <ChipPad />
          <ChipPedidos />
            <span class="etiqueta">Cena: {cenaAtiva.value || "nenhuma"}</span>
            {!telaBaixa.value && <BotaoTelaCheia comTexto={false} />}
            {telaBaixa.value && !telaCheia.value && (
              <>
                <SeletorTema />
                <Botao variante="fantasma" onClick={() => sair()}>
                  Sair
                </Botao>
              </>
            )}
          </span>
        </div>
      ) : (
        <MenuTelas />
      )}
      {!cheia && !modoDireto.value && <FaixaAtualizacao />}
      {!cheia && <FaixaAtualizacaoApp />}
      {logado && <FaixaModoSeguro />}
      {nomeDaPrevia.value && (
        <div class="faixa-previa" role="status">
          <span>
            Você está vendo a tela como: {nomeDaPrevia.value}. Só a tela muda;
            seus comandos continuam como administrador.
          </span>
          <Botao
            onClick={() => {
              sairDaPrevia();
              irPara(telaInicial());
            }}
          >
            Voltar ao meu perfil
          </Botao>
        </div>
      )}
      <main class="conteudo">
        <TelaAtual tela={telaAtual.value} rotulo={rotuloTela} />
      </main>
      {barraInferior && (
        <BarraInferior
          extras={
            <>
              <SeloConexao />
              <SomDemo />
              <SeletorTema />
              <Botao variante="fantasma" onClick={() => sair()}>
                Sair
              </Botao>
            </>
          }
        />
      )}

      {onboardingPendente.value && admin.value && <Onboarding />}
      <Avisos />
      <ConfirmacaoRaiz />
    </div>
  );
}
