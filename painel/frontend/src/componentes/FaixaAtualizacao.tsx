import { useEffect } from "preact/hooks";
import { atualizacao, conferirAtualizacao, deveAvisar, dispensarAtualizacao, faseAtualizacao, instalarAtualizacao, versaoDispensada } from "../estado/atualizacao";
import { admin } from "../estado/sessao";
import { Botao } from "./Botao";
import { confirmar } from "./Confirmacao";

const UMA_HORA = 60 * 60 * 1000;

/**
 * Aviso de versão nova, só para o administrador. "Atualizar agora" baixa e troca o programa (o painel fecha por
 * alguns segundos e abre sozinho). Rodando pelo Python (sem o .exe) só mostra o aviso e o link das novidades.
 */
export function FaixaAtualizacao() {
  const eAdmin = admin.value;
  useEffect(() => {
    if (!eAdmin) return;
    void conferirAtualizacao();
    const t = setInterval(() => void conferirAtualizacao(), UMA_HORA);
    return () => clearInterval(t);
  }, [eAdmin]);

  const info = atualizacao.value;
  if (!eAdmin) return null;

  if (faseAtualizacao.value === "instalando") {
    return (
      <div class="faixa-conexao faixa-conexao-aviso" role="status">
        <span>
          <strong>Atualizando para a versão {info?.ultima}…</strong> Baixando e instalando. O painel fecha por alguns segundos e abre sozinho; esta página recarrega quando terminar. Não feche o programa.
        </span>
      </div>
    );
  }

  if (!info || !deveAvisar(info, versaoDispensada())) return null;

  const atualizar = async () => {
    const ok = await confirmar({
      titulo: `Atualizar para a versão ${info.ultima}?`,
      texto:
        "O painel baixa a versão nova, fecha por alguns segundos e abre sozinho de novo. Seus usuários, cenas e nomes não mudam, e fica uma cópia deles na pasta backup-dados. A mesa continua como está, mas o painel fica fora do ar durante a troca: faça isso fora do culto.",
      confirmar: "Atualizar agora",
    });
    if (ok) void instalarAtualizacao();
  };

  return (
    <div class="faixa-conexao faixa-atualizacao" role="status">
      <span>
        <strong>Versão {info.ultima} disponível.</strong> Você está na {info.atual}.
        {!info.pode_instalar && " Baixe o instalador novo no site e execute-o: ele atualiza sem apagar seus dados."}
      </span>
      <span class="linha">
        {info.url && (
          <a class="botao botao-link" href={info.url} target="_blank" rel="noopener noreferrer">
            Ver novidades
          </a>
        )}
        {info.pode_instalar && (
          <Botao variante="primario" onClick={() => void atualizar()}>
            Atualizar agora
          </Botao>
        )}
        <Botao variante="fantasma" onClick={() => dispensarAtualizacao(info.ultima)}>
          Depois
        </Botao>
      </span>
    </div>
  );
}
