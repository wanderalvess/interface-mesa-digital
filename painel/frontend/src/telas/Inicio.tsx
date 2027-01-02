import type { JSX } from "preact";
import { Botao } from "../componentes/Botao";
import { BotaoLimparSolo } from "../componentes/BotoesMS";
import { Medidor } from "../componentes/Medidor";
import { SeloConexao } from "../componentes/SeloConexao";
import { IconeFone, IconeMixer, IconeRetornos, IconeVolume } from "../componentes/Icones";
import { ATALHOS_DE_AJUDA, avisosDoInicio, cartoesDoInicio, saudacao, separarCartoes, situacaoDoMaster } from "../dominio/inicio";
import { ID_MASTER, idCanal } from "../dominio/ids";
import { canaisVisiveis, podeAbrirCanal, soloLigado } from "../dominio/mixer";
import { definirVarios, valorDeMute } from "../estado/comandos";
import { canalSelecionado } from "../estado/canal";
import { abrirAjuda } from "../estado/ajuda";
import { conexao } from "../estado/controlador";
import { gruposQueMutam } from "../estado/gruposMute";
import { cenaAtiva, estadoLido, ipMesa, nomeDoCanal, nomeDoMaster, valorDe } from "../estado/mesa";
import { pedidosPendentes } from "../estado/monitor";
import { irPara, telasVisiveis } from "../estado/roteador";
import { admin, permissoes, somenteLeitura, usuario } from "../estado/sessao";
import { podeNoCanal } from "../dominio/permissoes";

const ICONES: Record<string, () => JSX.Element> = {
  simples: () => <IconeVolume tamanho={32} />,
  mixer: () => <IconeMixer tamanho={32} />,
  retornos: () => <IconeRetornos tamanho={32} />,
  meu_retorno: () => <IconeFone tamanho={32} />,
};

/** Um canal no mapa do Início: número, nome, se está aberto ou mutado e o nível ao vivo. Tocar abre o canal. */
function CanalMini({ c, abre }: { c: number; abre: boolean }) {
  const mute = valorDe(idCanal(c, "mute")).value;
  const calado = mute === 0 || gruposQueMutam(c).length > 0;
  const estado = mute === undefined ? "sem leitura" : calado ? "mutado" : "aberto";
  const nome = nomeDoCanal(c);
  const dentro = (
    <>
      <span class="canal-mini-topo">
        <span>CH {c}</span>
        <i class="canal-mini-ponto" aria-hidden="true" />
      </span>
      <span class="canal-mini-nome">{nome}</span>
      <Medidor fonte={String(c)} deitado rotulo={`Nível do canal ${c}`} />
    </>
  );
  const classe = `canal-mini canal-mini-${mute === undefined ? "vazio" : calado ? "mutado" : "aberto"}`;
  if (!abre) return <div class={classe}>{dentro}</div>;
  return (
    <button
      type="button"
      class={classe}
      aria-label={`Canal ${c}, ${nome}: ${estado}. Abrir`}
      onClick={() => {
        canalSelecionado.value = c;
        irPara("canal");
      }}
    >
      {dentro}
    </button>
  );
}

/** O que merece um olhar antes e durante o culto: quantos canais estão abertos, solo esquecido e 48 V ligado. */
function ResumoDaMesa({ canais, podeLimparSolo }: { canais: number[]; podeLimparSolo: number[] }) {
  const lidos = canais.filter((c) => valorDe(idCanal(c, "mute")).value !== undefined);
  const abertos = lidos.filter((c) => valorDe(idCanal(c, "mute")).value !== 0 && gruposQueMutam(c).length === 0);
  const emSolo = canais.filter((c) => soloLigado(valorDe(idCanal(c, "solo")).value));
  const com48v = canais.filter((c) => valorDe(idCanal(c, "48v")).value === 1);
  const nomes = (lista: number[]) => lista.map((c) => nomeDoCanal(c)).join(", ");
  return (
    <div class="inicio-bloco inicio-resumo">
      <span class="inicio-rotulo">Agora na mesa</span>
      <ul class="inicio-checagem">
        <li class={abertos.length > 0 ? "ok" : "neutro"}>
          <i aria-hidden="true" />
          <span>{lidos.length === 0 ? "Lendo os canais…" : `${abertos.length} de ${lidos.length} canais abertos`}</span>
        </li>
        <li class={emSolo.length > 0 ? "atencao" : "ok"}>
          <i aria-hidden="true" />
          <span>
            {emSolo.length > 0 ? `Solo ligado: ${nomes(emSolo)}` : "Nenhum solo ligado"}
            {emSolo.length > 0 && <BotaoLimparSolo class="inicio-limpar-solo" canais={podeLimparSolo} desabilitado={!estadoLido.value} />}
          </span>
        </li>
        <li class={com48v.length > 0 ? "info" : "neutro"}>
          <i aria-hidden="true" />
          <span>{com48v.length > 0 ? `48 V ligado: ${nomes(com48v)}` : "48 V desligado em todos"}</span>
        </li>
      </ul>
    </div>
  );
}

/** Início: como está a mesa agora (saída, cena, alertas e os canais ao vivo) e atalhos para o que a pessoa pode fazer. */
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
  const canais = canaisVisiveis(permissoes.value, admin.value);
  const abreCanal = podeAbrirCanal(permissoes.value, admin.value);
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
          <span class="inicio-rotulo">Saída principal ({nomeDoMaster()})</span>
          <strong class="inicio-valor">{textoMaster}</strong>
          {podeMutarMaster && (
            <Botao class="inicio-botao-grande" variante={master === "mutado" ? "primario" : undefined} onClick={() => definirVarios([ID_MASTER.mute_l, ID_MASTER.mute_r], valorDeMute(master !== "mutado"))}>
              {master === "mutado" ? "Desmutar saída" : "Mutar saída"}
            </Botao>
          )}
        </div>
        {(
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
        {canais.length > 0 && <ResumoDaMesa canais={canais} podeLimparSolo={somenteLeitura.value ? [] : canais.filter((c) => admin.value || podeNoCanal(permissoes.value, c))} />}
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

      {canais.length > 0 && (
        <section aria-labelledby="titulo-inicio-canais">
          <h2 id="titulo-inicio-canais" class="inicio-subtitulo">
            Canais {abreCanal && <small class="suave">toque para abrir</small>}
          </h2>
          <ul class="inicio-canais">
            {canais.map((c) => (
              <li key={c}>
                <CanalMini c={c} abre={abreCanal} />
              </li>
            ))}
          </ul>
        </section>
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
          <button key={a.secao} type="button" class="inicio-link-ajuda" onClick={() => abrirAjuda(a.secao)} title={a.descricao}>
            {a.rotulo}
          </button>
        ))}
      </nav>
    </section>
  );
}
