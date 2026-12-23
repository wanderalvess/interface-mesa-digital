import { useState } from "preact/hooks";
import { Botao } from "../componentes/Botao";
import { BotaoSoloDca } from "../componentes/BotaoSoloDca";
import { confirmar } from "../componentes/Confirmacao";
import { Fader } from "../componentes/Fader";
import { faderParaDbTexto } from "../dominio/db";
import { CANAIS, ITENS_MUTE_EXTRA, TOTAL_GRUPOS, alternarItemNaMascara, alternarNaMascara, canaisDoGrupo, itemNoGrupo, itensDoGrupo, podeUsarDca, podeUsarMuteGroups, textoAtivarMuteGroup, textoSelecionados } from "../dominio/grupos";
import { idDca, idMuteGroup } from "../dominio/ids";
import { mostrarAviso } from "../estado/avisos";
import { definir } from "../estado/comandos";
import { enviar } from "../estado/controlador";
import { estadoLido, nomeDoCanal, valorDe } from "../estado/mesa";
import { admin, permissoes } from "../estado/sessao";

type Tipo = "dca" | "mg";

function GradeCanais({ tipo, k }: { tipo: Tipo; k: number }) {
  const idBaixa = tipo === "dca" ? idDca(k, "mask_baixa") : idMuteGroup(k, "mask_baixa");
  const idAlta = tipo === "dca" ? idDca(k, "mask_alta") : idMuteGroup(k, "mask_alta");
  const baixa = valorDe(idBaixa).value;
  const alta = valorDe(idAlta).value;
  const marcados = canaisDoGrupo(baixa, alta);
  const nome = tipo === "dca" ? `DCA ${k}` : `Grupo de mute ${k}`;
  const lido = estadoLido.value;

  const alternar = (canal: number) => {
    // A mesa faz a leitura-e-escrita da máscara; aqui a tela já mostra o resultado.
    const foi = tipo === "dca" ? enviar({ tipo: "dca_alternar_canal", dca: k, canal }) : enviar({ tipo: "mute_group_alternar_canal", grupo: k, canal });
    if (!foi) return; // sem conexão: não finge que mudou (o aviso já apareceu)
    const nova = alternarNaMascara(canal, baixa, alta);
    valorDe(idBaixa).value = nova.baixa;
    valorDe(idAlta).value = nova.alta;
  };

  const limpar = async () => {
    const ok = await confirmar({
      titulo: `Limpar ${nome}?`,
      texto: "Todos os canais saem deste grupo. Os canais em si não mudam.",
      confirmar: "Limpar grupo",
      perigo: true,
    });
    if (!ok) return;
    const foi = tipo === "dca" ? enviar({ tipo: "dca_limpar", dca: k }) : enviar({ tipo: "mute_group_limpar", grupo: k });
    if (!foi) return;
    valorDe(idBaixa).value = 0;
    valorDe(idAlta).value = 0;
    if (tipo === "mg") definir(idMuteGroup(k, "mask_aux"), valorDe(idMuteGroup(k, "mask_aux")).value === undefined ? 0 : (valorDe(idMuteGroup(k, "mask_aux")).value! & ~0x0f));
    mostrarAviso(`${nome} limpo: nenhum canal associado.`, "sucesso", 2000);
  };

  return (
    <section class="cartao">
      <header class="cartao-cabecalho">
        <h2>Canais neste grupo</h2>
        <span class="suave">{textoSelecionados(marcados.length)}</span>
      </header>
      <div class="grade-canais" role="group" aria-label={`Canais do ${nome}`}>
        {Array.from({ length: CANAIS }, (_, i) => i + 1).map((c) => (
          <button key={c} type="button" class="canal-grupo" aria-pressed={marcados.includes(c)} disabled={!lido} title={nomeDoCanal(c)} onClick={() => alternar(c)}>
            CH {c}
            {nomeDoCanal(c) !== `CH ${c}` && <span class="canal-grupo-nome">{nomeDoCanal(c)}</span>}
          </button>
        ))}
      </div>
      {tipo === "mg" && <GradeExtras k={k} />}
      <Botao variante="perigo" disabled={!lido || marcados.length === 0} onClick={() => void limpar()}>
        Limpar este grupo
      </Botao>
    </section>
  );
}

const GRUPOS = Array.from({ length: TOTAL_GRUPOS }, (_, i) => i + 1);

/** Um DCA como faixa (padrão da mesa): nome, Editar (escolhe os canais dele), fader em pé, ON/OFF e solo. */
function FaixaGrupoDca({ n, editando, aoEditar }: { n: number; editando: boolean; aoEditar: () => void }) {
  const liga = valorDe(idDca(n, "liga")).value;
  const ligado = liga === undefined ? true : liga === 1; // sem leitura: considera ligado, como a mesa ao ligar
  const lido = estadoLido.value;
  const alternarLiga = () => {
    const novo = ligado ? 0 : 1;
    definir(idDca(n, "liga"), novo);
    mostrarAviso(`DCA ${n}: ${novo === 1 ? "ligado" : "desligado"}`, "sucesso", 2000);
  };
  return (
    <li class={`faixa faixa-grupo${editando ? " faixa-selecionada" : ""}`}>
      <div class="faixa-cabecalho faixa-cabecalho-fixo">
        <h2 class="faixa-titulo">DCA {n}</h2>
        <span class="faixa-num">Grupo de volume</span>
      </div>
      <div class="faixa-fader">
        <Fader id={idDca(n, "fader")} rotulo={`Volume do DCA ${n}`} max={1300} texto={faderParaDbTexto} vertical desabilitado={!lido} />
      </div>
      <div class="faixa-grupo-acoes faixa-dca-acoes">
        <button type="button" class="botao" aria-pressed={editando} aria-label={`Editar os canais do DCA ${n}`} onClick={aoEditar}>
          Editar
        </button>
        <button type="button" class="botao botao-alternar" aria-pressed={ligado} aria-label={`DCA ${n}: ${ligado ? "ligado" : "desligado"}`} disabled={!lido} onClick={alternarLiga}>
          {ligado ? "ON" : "OFF"}
        </button>
        <BotaoSoloDca k={n} />
      </div>
    </li>
  );
}

function PainelDca() {
  const [k, setK] = useState(1);
  return (
    <div class="grupos-fixo">
      <ul class="faixas faixas-grupos" aria-label="Grupos de volume (DCA)">
        {GRUPOS.map((n) => (
          <FaixaGrupoDca key={n} n={n} editando={k === n} aoEditar={() => setK(n)} />
        ))}
      </ul>
      <GradeCanais key={`dca-${k}`} tipo="dca" k={k} />
    </div>
  );
}

/** Um grupo de mute como faixa: nome, Editar e o botão que ativa (muta de verdade, então pede confirmação). */
function FaixaGrupoMute({ n, editando, aoEditar }: { n: number; editando: boolean; aoEditar: () => void }) {
  const idAtivar = idMuteGroup(n, "ativar");
  const ativo = valorDe(idAtivar).value === 1; // 1 = grupo ativo (canais mutados)
  const canais = canaisDoGrupo(valorDe(idMuteGroup(n, "mask_baixa")).value, valorDe(idMuteGroup(n, "mask_alta")).value);
  const extras = itensDoGrupo(valorDe(idMuteGroup(n, "mask_alta")).value, valorDe(idMuteGroup(n, "mask_aux")).value);

  const alternar = async () => {
    if (ativo) {
      definir(idAtivar, 0); // desativar libera os canais, sem confirmação
      mostrarAviso(`Grupo de mute ${n}: desativado`, "sucesso", 2000);
      return;
    }
    // Ativar muta canais de verdade: pede confirmação com a lista do que vai calar.
    const ok = await confirmar({
      titulo: `Ativar grupo de mute ${n}?`,
      texto: textoAtivarMuteGroup(n, canais, nomeDoCanal, extras.map((i) => i.rotulo)),
      confirmar: "Ativar e mutar",
      perigo: true,
    });
    if (!ok) return;
    definir(idAtivar, 1);
    mostrarAviso(`Grupo de mute ${n}: ativado (canais mutados)`, "sucesso", 2000);
  };

  return (
    <li class={`faixa faixa-grupo${editando ? " faixa-selecionada" : ""}`}>
      <div class="faixa-cabecalho faixa-cabecalho-fixo">
        <h2 class="faixa-titulo" aria-label={`Grupo de mute ${n}`}>Mute {n}</h2>
        <span class="faixa-num">{canais.length === 0 ? "nenhum canal" : `${canais.length} ${canais.length === 1 ? "canal" : "canais"}`}</span>
      </div>
      <p class="suave faixa-grupo-texto">Silencia juntos os canais do grupo.</p>
      <div class="faixa-grupo-acoes">
        <button type="button" class="botao" aria-pressed={editando} aria-label={`Editar os canais do grupo de mute ${n}`} onClick={aoEditar}>
          Editar
        </button>
        <button
          type="button"
          class="botao botao-alternar botao-alternar-perigo"
          aria-pressed={ativo}
          aria-label={`Grupo ${n}: ${ativo ? "ativo (mutado)" : "inativo"}`}
          disabled={!estadoLido.value}
          onClick={() => void alternar()}
        >
          {ativo ? "ATIVO" : "Ativar"}
        </button>
      </div>
    </li>
  );
}

/** DIGI, FX e AUX no grupo de mute (dentro do mesmo cartão dos canais). Escreve as máscaras inteiras (lê, muda o bit, grava), sem tocar nos outros bits. */
function GradeExtras({ k }: { k: number }) {
  const idAlta = idMuteGroup(k, "mask_alta");
  const idAux = idMuteGroup(k, "mask_aux");
  const alta = valorDe(idAlta).value;
  const aux = valorDe(idAux).value;
  const lido = estadoLido.value && alta !== undefined && aux !== undefined;
  const alternar = (chave: string) => {
    const item = ITENS_MUTE_EXTRA.find((i) => i.chave === chave)!;
    const nova = alternarItemNaMascara(item, alta, aux);
    if (nova.alta !== (alta ?? 0)) definir(idAlta, nova.alta);
    if (nova.aux !== (aux ?? 0)) definir(idAux, nova.aux);
  };
  return (
    <>
      <header class="cartao-cabecalho">
        <h2>DIGI, FX e AUX neste grupo</h2>
        <span class="suave">{textoSelecionados(itensDoGrupo(alta, aux).length)}</span>
      </header>
      <div class="grade-canais" role="group" aria-label={`DIGI, FX e AUX do grupo de mute ${k}`}>
        {ITENS_MUTE_EXTRA.map((i) => (
          <button key={i.chave} type="button" class="canal-grupo" aria-pressed={itemNoGrupo(i, alta, aux)} disabled={!lido} onClick={() => alternar(i.chave)}>
            {i.rotulo}
          </button>
        ))}
      </div>
    </>
  );
}

function PainelMute() {
  const [k, setK] = useState(1);
  return (
    <div class="grupos-fixo">
      <ul class="faixas faixas-grupos" aria-label="Grupos de mute">
        {GRUPOS.map((n) => (
          <FaixaGrupoMute key={n} n={n} editando={k === n} aoEditar={() => setK(n)} />
        ))}
      </ul>
      <GradeCanais key={`mg-${k}`} tipo="mg" k={k} />
    </div>
  );
}

export function Grupos() {
  const dca = podeUsarDca(permissoes.value, admin.value);
  const mute = podeUsarMuteGroups(permissoes.value, admin.value);
  const [aba, setAba] = useState<Tipo>(dca ? "dca" : "mg");
  // Se o perfil só pode um dos tipos, não mostra o outro.
  const atual: Tipo = aba === "dca" && !dca ? "mg" : aba === "mg" && !mute ? "dca" : aba;

  return (
    <section class="tela tela-fixa tela-grupos" aria-labelledby="titulo-grupos">
      <header class="barra-fixa">
        <h1 id="titulo-grupos" class="so-leitor">
          Grupos
        </h1>
        {dca && mute && (
        <div class="abas" role="tablist" aria-label="Tipo de grupo">
          <button type="button" role="tab" class="aba" aria-selected={atual === "dca"} onClick={() => setAba("dca")}>
            Grupos de volume (DCA)
          </button>
          <button type="button" role="tab" class="aba" aria-selected={atual === "mg"} onClick={() => setAba("mg")}>
            Grupos de mute
          </button>
        </div>
        )}
      </header>
      {atual === "dca" ? <PainelDca /> : <PainelMute />}
    </section>
  );
}
