import { useEffect } from "preact/hooks";
import {
  atualizacaoApp,
  conferirAtualizacaoApp,
  deveAvisarApp,
  dentroDoApp,
  dispensarAtualizacaoApp,
  erroAtualizacaoApp,
  faseAtualizacaoApp,
  instalarAtualizacaoApp,
  progressoAtualizacaoApp,
  versaoDispensadaApp,
} from "../estado/atualizacaoApp";
import { Botao } from "./Botao";

const SEIS_HORAS = 6 * 60 * 60 * 1000;

/**
 * Aviso de versão nova do app Android. Confere a última release do GitHub ao abrir e a cada 6 horas. "Atualizar" baixa o
 * .apk e abre o instalador do Android; a pessoa só confirma. Fora do app não aparece.
 */
export function FaixaAtualizacaoApp() {
  useEffect(() => {
    if (!dentroDoApp()) return;
    void conferirAtualizacaoApp();
    const t = setInterval(() => void conferirAtualizacaoApp(), SEIS_HORAS);
    return () => clearInterval(t);
  }, []);

  const info = atualizacaoApp.value;
  const fase = faseAtualizacaoApp.value;
  if (!dentroDoApp() || !info) return null;
  if (fase === "ocioso" && !deveAvisarApp(info, versaoDispensadaApp())) return null;

  if (fase === "baixando") {
    return (
      <div class="faixa-conexao faixa-atualizacao" role="status">
        <span>
          <strong>Baixando a versão {info.ultima}…</strong> {progressoAtualizacaoApp.value}%
        </span>
      </div>
    );
  }
  if (fase === "instalando") {
    return (
      <div class="faixa-conexao faixa-atualizacao" role="status">
        <span>
          <strong>Versão {info.ultima} baixada.</strong> Toque em Instalar na tela do Android. Seus dados e ajustes ficam como estão.
        </span>
        <Botao variante="fantasma" onClick={() => (faseAtualizacaoApp.value = "ocioso")}>
          Fechar
        </Botao>
      </div>
    );
  }

  return (
    <div class="faixa-conexao faixa-atualizacao" role="status">
      <span>
        <strong>Versão {info.ultima} disponível.</strong> Você está na {info.atual}.
        {fase === "permissao" && " Permita que o app instale atualizações na tela que abriu e toque em Atualizar de novo."}
        {fase === "erro" && ` ${erroAtualizacaoApp.value}`}
      </span>
      <span class="linha">
        {info.pagina && (
          <a class="botao botao-link" href={info.pagina} target="_blank" rel="noopener noreferrer">
            Novidades
          </a>
        )}
        <Botao variante="primario" onClick={() => instalarAtualizacaoApp()}>
          Atualizar
        </Botao>
        <Botao variante="fantasma" onClick={() => dispensarAtualizacaoApp(info.ultima)}>
          Depois
        </Botao>
      </span>
    </div>
  );
}
