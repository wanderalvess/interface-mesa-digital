import { Botao } from "../componentes/Botao";
import { SeloConexao } from "../componentes/SeloConexao";
import { ATALHOS_DE_AJUDA, avisosDoInicio, cartoesDoInicio, saudacao, situacaoDoMaster } from "../dominio/inicio";
import { ID_MASTER } from "../dominio/ids";
import { definirVarios, valorDeMute } from "../estado/comandos";
import { conexao } from "../estado/controlador";
import { cenaAtiva, estadoLido, ipMesa, valorDe } from "../estado/mesa";
import { modoDireto } from "../estado/modoDireto";
import { pedidosPendentes } from "../estado/monitor";
import { irPara, telasVisiveis } from "../estado/roteador";
import { admin, permissoes, somenteLeitura, usuario } from "../estado/sessao";

/** Tela de boas-vindas: como está a mesa agora, o que merece atenção e atalhos para o que a pessoa pode fazer. */
export function Inicio() {
  const nome = usuario.value?.nome ?? "";
  const estado = conexao.value;
  const podeAprovar = admin.value || permissoes.value.master === true;
  const avisos = avisosDoInicio({ conexao: estado, pendentes: pedidosPendentes.value, podeAprovar, mesaLida: estadoLido.value });
  const cartoes = cartoesDoInicio(telasVisiveis.value);
  const cena = cenaAtiva.value;
  const master = situacaoDoMaster(valorDe(ID_MASTER.mute_l).value, valorDe(ID_MASTER.mute_r).value);
  const podeMutarMaster = (admin.value || permissoes.value.master === true) && !somenteLeitura.value && estadoLido.value && master !== "desconhecido";
  const textoMaster = { aberto: "Som aberto", mutado: "Mutado", parcial: "Um lado mutado", desconhecido: "Lendo…" }[master];

  return (
    <section class="tela" aria-labelledby="titulo-inicio">
      <header class="tela-cabecalho">
        <h1 id="titulo-inicio">
          {saudacao(new Date().getHours())}
          {nome ? `, ${nome}` : ""}!
        </h1>
        <p class="suave">Aqui você vê como está a mesa e vai direto para o que precisa.</p>
      </header>

      <section class="cartao inicio-estado" aria-label="Como está a mesa">
        <SeloConexao detalhe={estado === "conectado" || estado === "mesa_fora" ? ipMesa.value : undefined} />
        {!modoDireto.value && <span class="etiqueta">Cena: {cena || "nenhuma"}</span>}
      </section>

      <section class="inicio-agora" aria-label="Agora na mesa">
        <div class={`inicio-bloco inicio-master inicio-master-${master}`}>
          <span class="suave">Saída principal (Master)</span>
          <strong>{textoMaster}</strong>
          {podeMutarMaster && (
            <Botao onClick={() => definirVarios([ID_MASTER.mute_l, ID_MASTER.mute_r], valorDeMute(master !== "mutado"))}>
              {master === "mutado" ? "Desmutar saída" : "Mutar saída"}
            </Botao>
          )}
        </div>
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

      <section aria-labelledby="titulo-inicio-telas">
        <h2 id="titulo-inicio-telas">O que você pode fazer</h2>
        <ul class="inicio-cartoes">
          {cartoes.map((c) => (
            <li key={c.id}>
              <button type="button" class="inicio-cartao" onClick={() => irPara(c.id)}>
                <strong>{c.rotulo}</strong>
                <small class="suave">{c.descricao}</small>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <details class="inicio-ajuda">
        <summary>Precisa de ajuda?</summary>
        <ul class="inicio-cartoes">
          {ATALHOS_DE_AJUDA.map((a) => (
            <li key={a.href}>
              <a class="inicio-cartao" href={a.href} target="_blank" rel="noopener">
                <strong>{a.rotulo}</strong>
                <small class="suave">{a.descricao}</small>
              </a>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
