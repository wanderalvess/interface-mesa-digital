import { useEffect } from "preact/hooks";
import { Avisos } from "./componentes/Avisos";
import { Botao } from "./componentes/Botao";
import { ConfirmacaoRaiz } from "./componentes/Confirmacao";
import { BotaoTelaCheia } from "./componentes/BotaoTelaCheia";
import { FaixaAtualizacao } from "./componentes/FaixaAtualizacao";
import { FaixaConexao } from "./componentes/FaixaConexao";
import { FaixaLendoMesa } from "./componentes/FaixaLendoMesa";
import { MenuTelasCompacto } from "./componentes/MenuTelasCompacto";
import { FaixaPedidosMonitor } from "./componentes/FaixaPedidosMonitor";
import { SeletorTema } from "./componentes/SeletorTema";
import { useLargura } from "./componentes/useLargura";
import { useRolagemHorizontal } from "./componentes/useRolagemHorizontal";
import { SeloStatus } from "./componentes/SeloStatus";
import { conexao, iniciarSessao, sair } from "./estado/controlador";
import { cenaAtiva } from "./estado/mesa";
import {
  irPara,
  ligarHash,
  podeAbrir,
  telaAtual,
  telaInicial,
  telasVisiveis,
  TELAS_MENU,
} from "./estado/roteador";
import { ligarTelaCheia, telaCheia } from "./estado/telaCheia";
import {
  nomeDaPrevia,
  restaurarSessao,
  sairDaPrevia,
  sessaoVerificada,
  usuario,
} from "./estado/sessao";
import { Login } from "./telas/Login";
import { TelaAtual } from "./telas/registro";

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
    restaurarSessao().then((u) => {
      if (u) iniciarSessao(false);
    });
    const desligarHash = ligarHash();
    const desligarCheia = ligarTelaCheia();
    return () => {
      desligarHash();
      desligarCheia();
    };
  }, []);

  const logado = usuario.value !== null;
  const cheia = telaCheia.value;
  const rotuloTela =
    TELAS_MENU.find((t) => t.id === telaAtual.value)?.rotulo ?? telaAtual.value;

  if (!logado) {
    return (
      <>
        {sessaoVerificada.value ? (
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
      class={`app${TELAS_FIXAS.has(telaAtual.value) ? " app-fixo" : ""}${cheia ? " app-cheia" : ""}`}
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
          <SeloStatus estado={conexao.value} />
          <button
            type="button"
            class="botao botao-fantasma topo-cena"
            title="Ver ou trocar a cena"
            disabled={!podeAbrir("cenas")}
            onClick={() => irPara("cenas")}
          >
            Cena: {cenaAtiva.value || "nenhuma"}
          </button>
          <SeletorTema />
          <BotaoTelaCheia />
          <Botao variante="fantasma" onClick={() => sair()}>
            Sair
          </Botao>
        </header>
      )}

      {cheia ? (
        <div class="barra-cheia">
          {largura < 1280 ? <MenuTelasCompacto /> : <MenuTelas />}
          <span class="barra-cheia-acoes">
            <SeloStatus estado={conexao.value} />
            <span class="etiqueta">Cena: {cenaAtiva.value || "nenhuma"}</span>
            <BotaoTelaCheia comTexto={false} />
          </span>
        </div>
      ) : (
        <MenuTelas />
      )}
      {!cheia && <FaixaAtualizacao />}
      <FaixaConexao />
      <FaixaLendoMesa />
      <FaixaPedidosMonitor />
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

      <Avisos />
      <ConfirmacaoRaiz />
    </div>
  );
}
