import { useState } from "preact/hooks";
import { Botao } from "../componentes/Botao";
import { confirmar } from "../componentes/Confirmacao";
import { Fader } from "../componentes/Fader";
import { faderParaDbTexto } from "../dominio/db";
import { CANAIS, TOTAL_GRUPOS, alternarNaMascara, canaisDoGrupo, podeUsarDca, podeUsarMuteGroups, textoAtivarMuteGroup, textoSelecionados } from "../dominio/grupos";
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
          </button>
        ))}
      </div>
      <Botao variante="perigo" disabled={!lido || marcados.length === 0} onClick={() => void limpar()}>
        Limpar este grupo
      </Botao>
    </section>
  );
}

function PainelDca() {
  const [k, setK] = useState(1);
  const liga = valorDe(idDca(k, "liga")).value;
  const ligado = liga === undefined ? true : liga === 1; // sem leitura: considera ligado, como a mesa ao ligar
  const alternarLiga = () => {
    const novo = ligado ? 0 : 1;
    definir(idDca(k, "liga"), novo);
    mostrarAviso(`DCA ${k}: ${novo === 1 ? "ligado" : "desligado"}`, "sucesso", 2000);
  };
  return (
    <>
      <Seletor rotulo="Escolher DCA" prefixo="DCA" atual={k} aoEscolher={setK} />
      <section class="cartao">
        <header class="cartao-cabecalho">
          <div>
            <h2>DCA {k}</h2>
            <span class="suave">Grupo de volume</span>
          </div>
          <button type="button" class="botao botao-alternar" aria-pressed={ligado} disabled={!estadoLido.value} onClick={alternarLiga}>
            {ligado ? "DCA: ligado" : "DCA: desligado"}
          </button>
        </header>
        <Fader id={idDca(k, "fader")} rotulo={`Volume do DCA ${k}`} max={1300} texto={faderParaDbTexto} desabilitado={!estadoLido.value} />
        <p class="suave">
          Atenua ou reforça proporcionalmente todos os canais do grupo. 0 dB é o volume natural dos canais; a faixa vai de −∞ (silêncio) até +10 dB.
        </p>
      </section>
      <GradeCanais key={`dca-${k}`} tipo="dca" k={k} />
    </>
  );
}

function PainelMute() {
  const [k, setK] = useState(1);
  const idAtivar = idMuteGroup(k, "ativar");
  const ativo = valorDe(idAtivar).value === 1; // 1 = grupo ativo (canais mutados)
  const canais = canaisDoGrupo(valorDe(idMuteGroup(k, "mask_baixa")).value, valorDe(idMuteGroup(k, "mask_alta")).value);

  const alternar = async () => {
    if (ativo) {
      definir(idAtivar, 0); // desativar libera os canais, sem confirmação
      mostrarAviso(`Grupo de mute ${k}: desativado`, "sucesso", 2000);
      return;
    }
    // Ativar muta canais de verdade: pede confirmação com a lista do que vai calar.
    const ok = await confirmar({
      titulo: `Ativar grupo de mute ${k}?`,
      texto: textoAtivarMuteGroup(k, canais, nomeDoCanal),
      confirmar: "Ativar e mutar",
      perigo: true,
    });
    if (!ok) return;
    definir(idAtivar, 1);
    mostrarAviso(`Grupo de mute ${k}: ativado (canais mutados)`, "sucesso", 2000);
  };

  return (
    <>
      <Seletor rotulo="Escolher grupo de mute" prefixo="Grupo" atual={k} aoEscolher={setK} />
      <section class="cartao">
        <header class="cartao-cabecalho">
          <div>
            <h2>Grupo de mute {k}</h2>
            <span class="suave">Silencia os canais atribuídos juntos</span>
          </div>
          <button type="button" class="botao botao-alternar botao-alternar-perigo" aria-pressed={ativo} disabled={!estadoLido.value} onClick={() => void alternar()}>
            {ativo ? "Grupo: ativo (mutado)" : "Grupo: inativo"}
          </button>
        </header>
        <p class="suave">Ativar o grupo muta todos os canais associados. Desativar libera os canais.</p>
      </section>
      <GradeCanais key={`mg-${k}`} tipo="mg" k={k} />
    </>
  );
}

function Seletor({ rotulo, prefixo, atual, aoEscolher }: { rotulo: string; prefixo: string; atual: number; aoEscolher: (k: number) => void }) {
  return (
    <div class="abas" role="tablist" aria-label={rotulo}>
      {Array.from({ length: TOTAL_GRUPOS }, (_, i) => i + 1).map((n) => (
        <button key={n} type="button" role="tab" class="aba" aria-selected={atual === n} onClick={() => aoEscolher(n)}>
          {prefixo} {n}
        </button>
      ))}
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
    <section class="tela" aria-labelledby="titulo-grupos">
      <header class="tela-cabecalho">
        <h1 id="titulo-grupos">Grupos</h1>
        <p class="suave">Grupos de volume (DCA) e grupos de mute.</p>
      </header>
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
      {atual === "dca" ? <PainelDca /> : <PainelMute />}
    </section>
  );
}
