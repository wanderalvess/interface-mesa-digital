import { useEffect } from "preact/hooks";
import { Ajuste } from "../componentes/Ajuste";
import { Botao } from "../componentes/Botao";
import { confirmar } from "../componentes/Confirmacao";
import {
  GERADOR_FREQ_MAX,
  GERADOR_FREQ_MIN,
  GERADOR_VOLUME_MAX,
  ID_GERADOR_FREQ,
  ID_GERADOR_LIGA,
  ID_GERADOR_MODO,
  ID_GERADOR_VOLUME,
  IDS_GERADOR_DESTINO,
} from "../dominio/ids";
import {
  frequenciaDaPosicao,
  MODOS_GERADOR,
  podeLigarGerador,
  posicaoDaFrequencia,
  ROTULOS_DESTINO_GERADOR,
  textoFrequenciaGerador,
  textoVolumeGerador,
} from "../dominio/gerador";
import { definir } from "../estado/comandos";
import { nomes, valorDe } from "../estado/mesa";

/** "AUX 1"… "Master L": a saída física sempre escrita; o nome dado ao lado do Master vem junto. */
function rotuloDestino(i: number): string {
  const nome = i < 8 ? "" : nomes.value[i === 8 ? "master_l" : "master_r"] || nomes.value.master;
  return nome ? `${ROTULOS_DESTINO_GERADOR[i]} (${nome})` : ROTULOS_DESTINO_GERADOR[i]!;
}

/**
 * Gerador de sinal da mesa (SIGNAL): ruído branco, ruído rosa ou senoide mandados direto para as saídas escolhidas.
 * Serve para testar caixas e retornos. Faz SOM de verdade: liga só depois de confirmar e desliga sozinho ao sair da tela.
 */
export function GeradorSinal() {
  const ligado = valorDe(ID_GERADOR_LIGA).value === 1;
  const modo = valorDe(ID_GERADOR_MODO).value;
  const freq = valorDe(ID_GERADOR_FREQ).value;
  const destinos = IDS_GERADOR_DESTINO.map((id) => valorDe(id).value);
  const pode = podeLigarGerador(modo, destinos);

  // Esquecer o gerador ligado faz barulho na igreja: ao sair da tela ele é desligado.
  useEffect(
    () => () => {
      if (valorDe(ID_GERADOR_LIGA).peek() === 1) definir(ID_GERADOR_LIGA, 0);
    },
    [],
  );

  const ligar = async () => {
    const destinosLigados = IDS_GERADOR_DESTINO.map((id, i) => (valorDe(id).peek() ? rotuloDestino(i) : "")).filter(Boolean).join(", ");
    const ok = await confirmar({
      titulo: "Ligar o gerador de sinal?",
      texto: `Vai sair som em: ${destinosLigados}. Confira se as caixas e os fones estão com volume baixo ou desligados antes de continuar. Comece pelo volume mais baixo e suba aos poucos.`,
      confirmar: "Ligar o som",
      perigo: true,
    });
    if (ok) definir(ID_GERADOR_LIGA, 1);
  };

  return (
    <section class="cartao" aria-labelledby="titulo-gerador">
      <h2 id="titulo-gerador">Gerador de sinal</h2>
      <p class="suave">Manda um ruído ou um tom de teste para as saídas escolhidas, para testar caixas e retornos. O volume máximo daqui é −20 dB.</p>

      <div class="abas abas-segmento" role="group" aria-label="Tipo de sinal">
        {MODOS_GERADOR.map((m) => (
          <button type="button" class="aba" key={m.valor} aria-pressed={modo === m.valor} onClick={() => definir(ID_GERADOR_MODO, m.valor)}>
            {m.rotulo}
          </button>
        ))}
      </div>

      {modo === 3 && (
        <Ajuste
          id={ID_GERADOR_FREQ}
          rotulo="Frequência"
          min={0}
          max={1000}
          daMesa={(v) => posicaoDaFrequencia(v, GERADOR_FREQ_MIN, GERADOR_FREQ_MAX)}
          paraMesa={(p) => frequenciaDaPosicao(p, GERADOR_FREQ_MIN, GERADOR_FREQ_MAX)}
          texto={textoFrequenciaGerador}
          padrao={freq ?? 1000}
        />
      )}

      <Ajuste id={ID_GERADOR_VOLUME} rotulo="Volume" min={0} max={GERADOR_VOLUME_MAX} step={10} texto={textoVolumeGerador} padrao={800} />

      <fieldset class="gerador-destinos">
        <legend>Enviar para</legend>
        {IDS_GERADOR_DESTINO.map((id, i) => (
          <label key={id} class="gerador-destino">
            <input
              type="checkbox"
              checked={(destinos[i] ?? 0) > 0}
              disabled={ligado || destinos[i] === undefined}
              onChange={(e) => definir(id, (e.target as HTMLInputElement).checked ? 1200 : 0)}
            />
            {rotuloDestino(i)}
          </label>
        ))}
      </fieldset>
      {ligado && <p class="suave">Para trocar os destinos, desligue o gerador primeiro.</p>}

      <div class="gerador-acoes">
        {ligado ? (
          <Botao variante="perigo" onClick={() => definir(ID_GERADOR_LIGA, 0)}>
            Desligar o som agora
          </Botao>
        ) : (
          <Botao variante="primario" disabled={!pode} onClick={ligar}>
            Ligar o gerador
          </Botao>
        )}
        {!ligado && !pode && <span class="suave">Escolha o tipo de sinal e pelo menos um destino.</span>}
        {ligado && (
          <span class="suave" role="status">
            Gerador ligado.
          </span>
        )}
      </div>
    </section>
  );
}
