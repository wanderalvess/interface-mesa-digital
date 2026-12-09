import type { JSX } from "preact";
import { Botao } from "../componentes/Botao";
import { SeloConexao } from "../componentes/SeloConexao";
import { IconeFone, IconeMixer, IconeRetornos, IconeVolume } from "../componentes/Icones";
import { ATALHOS_DE_AJUDA, avisosDoInicio, cartoesDoInicio, saudacao, separarCartoes, situacaoDoMaster } from "../dominio/inicio";
import { ID_MASTER } from "../dominio/ids";
import { definirVarios, valorDeMute } from "../estado/comandos";
import { conexao } from "../estado/controlador";
import { cenaAtiva, estadoLido, ipMesa, valorDe } from "../estado/mesa";
import { modoDireto } from "../estado/modoDireto";
import { pedidosPendentes } from "../estado/monitor";
import { irPara, telasVisiveis } from "../estado/roteador";
import { admin, permissoes, somenteLeitura, usuario } from "../estado/sessao";

const ICONES: Record<string, () => JSX.Element> = {
  simples: () => <IconeVolume tamanho={32} />,
  mixer: () => <IconeMixer tamanho={32} />,
  retornos: () => <IconeRetornos tamanho={32} />,
  meu_retorno: () => <IconeFone tamanho={32} />,
};

/** Tela de boas-vindas: como está a mesa agora, o que merece atenção e atalhos para o que a pessoa pode fazer. */
export function Inicio() {
  const nome = usuario.value?.nome ?? "";
  const estado = conexao.value;
  const podeAprovar = admin.value || permissoes.value.master === true;
  const avisos = avisosDoInicio({ conexao: estado, pendentes: pedidosPendentes.value, podeAprovar, mesaLida: estadoLido.value });
  const { principais, outros } = separarCartoes(cartoesDoInicio(telasVisiveis.value));
  const podeTrocarCena = telasVisiveis.value.some((t) => t.id === "cenas");
  const cena = cenaAtiva.value;
  const master = situacaoDoMaster(valorDe(ID_MASTER.mute_l).value, valorDe(ID_MASTER.mute_r).value);
  const podeMutarMaster = (admin.value || permissoes.value.master === true) && !somenteLeitura.value && estadoLido.value && master !== "desconhecido";
  const textoMaster = { aberto: "Som aberto", mutado: "Mutado", parcial: "Um lado mutado", desconhecido: "Lendo…" }[master];

  return (
    <section class="tela inicio" aria-labelledby="titulo-inicio">
      <header class="inicio-topo">
        <h1 id="titulo-inicio">
          {saudacao(new Date().getHours())}
          {nome ? `, ${nome}` : ""}!
        </h1>
        <SeloConexao detalhe={estado === "conectado" || estado === "mesa_fora" ? ipMesa.value : undefined} />
      </header>

      <section class="inicio-agora" aria-label="Agora na mesa">
        <div class={`inicio-bloco inicio-master inicio-master-${master}`}>
          <span class="inicio-rotulo">Saída principal (Master)</span>
          <strong class="inicio-valor">{textoMaster}</strong>
          {podeMutarMaster && (
            <Botao class="inicio-botao-grande" variante={master === "mutado" ? "primario" : undefined} onClick={() => definirVarios([ID_MASTER.mute_l, ID_MASTER.mute_r], valorDeMute(master !== "mutado"))}>
              {master === "mutado" ? "Desmutar saída" : "Mutar saída"}
            </Botao>
          )}
        </div>
        {!modoDireto.value && (
          <div class="inicio-bloco">
            <span class="inicio-rotulo">Cena atual</span>
            <strong class="inicio-valor">{cena || "Nenhuma"}</strong>
            {podeTrocarCena && (
              <Botao class="inicio-botao-grande" onClick={() => irPara("cenas")}>
                Trocar cena
              </Botao>
            )}
          </div>
        )}
      </section>

      {avisos.length > 0 && (
        <ul class="inicio-avisos" aria-label="Avisos">
          {avisos.map((a) => (
            <li key={a.texto} class={`inicio-aviso inicio-aviso-${a.tipo}`} role={a.tipo === "erro" ? "alert" : "status"}>
              <span>{a.texto}</span>
              {a.acao && <Botao onClick={() => irPara(a.acao!.tela)}>{a.acao.rotulo}</Botao>}
            </li>
          ))}
        </ul>
      )}

      {principais.length > 0 && (
        <ul class="inicio-principais" aria-label="Atalhos principais">
          {principais.map((c) => (
            <li key={c.id}>
              <button type="button" class="inicio-grande" onClick={() => irPara(c.id)}>
                <span class="inicio-icone">{ICONES[c.id]?.()}</span>
                <strong>{c.rotulo}</strong>
                <small class="suave">{c.descricao}</small>
              </button>
            </li>
          ))}
        </ul>
      )}

      {outros.length > 0 && (
        <section aria-labelledby="titulo-inicio-mais">
          <h2 id="titulo-inicio-mais" class="inicio-subtitulo">
            Mais ferramentas
          </h2>
          <ul class="inicio-outros">
            {outros.map((c) => (
              <li key={c.id}>
                <button type="button" class="inicio-pequeno" title={c.descricao} onClick={() => irPara(c.id)}>
                  <strong>{c.rotulo}</strong>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <nav class="inicio-ajuda" aria-label="Ajuda">
        <span class="suave">Precisa de ajuda?</span>
        {ATALHOS_DE_AJUDA.map((a) => (
          <a key={a.href} class="inicio-link-ajuda" href={a.href} target="_blank" rel="noopener" title={a.descricao}>
            {a.rotulo}
          </a>
        ))}
      </nav>
    </section>
  );
}
