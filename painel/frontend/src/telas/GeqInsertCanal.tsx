import { Botao } from "../componentes/Botao";
import { BandasGeq, type FonteBanda } from "../componentes/Geq";
import { confirmar } from "../componentes/Confirmacao";
import { EQ_GANHO_ZERO } from "../dominio/eq";
import { geqDoCanal, geqLivre, gravarGanhoNoPar, lerGanhoDoPar, nomeDoGeq } from "../dominio/geqInsert";
import { IDS_GEQ_INSERT_CANAL, idGeqInsertBanda, idsGeqInsertBanco } from "../dominio/ids";
import { mostrarAviso } from "../estado/avisos";
import { definir } from "../estado/comandos";
import { rotuloDoCanal, valorDe } from "../estado/mesa";

/** Banda `b` do GEQ `g` na escala do componente Geq (500 = 0,0 dB): a mesa guarda dois ganhos por ID, em décimos de dB com sinal. */
function fonteDaBanda(g: number, b: number): FonteBanda {
  const { id, alto } = idGeqInsertBanda(g, b);
  return {
    ler: () => {
      const palavra = valorDe(id).value;
      return palavra === undefined ? undefined : EQ_GANHO_ZERO + lerGanhoDoPar(palavra, alto);
    },
    // A outra banda que mora no mesmo ID é preservada: troca-se só o byte desta.
    gravar: (n) => definir(id, gravarGanhoNoPar(valorDe(id).peek() ?? 0, alto, n - EQ_GANHO_ZERO)),
  };
}

/**
 * GEQ de 15 bandas encaixado só neste canal (firmware 1.0.3). A mesa tem dois (A e B); cada um vale para um canal por vez.
 * Ligar escolhe o que estiver livre e o deixa zerado (como o app original); desligar solta o GEQ sem mexer nos ganhos.
 */
export function GeqInsertCanal({ c, travado }: { c: number; travado: boolean }) {
  const ocupados = IDS_GEQ_INSERT_CANAL.map((id) => valorDe(id).value);
  const meu = geqDoCanal(ocupados, c);
  const livre = geqLivre(ocupados);
  const semLeitura = ocupados.some((v) => v === undefined);

  const ligar = () => {
    if (livre < 0) return;
    idsGeqInsertBanco(livre).forEach((id) => definir(id, 0)); // entra zerado
    definir(IDS_GEQ_INSERT_CANAL[livre]!, c);
  };
  const desligar = () => {
    if (meu >= 0) definir(IDS_GEQ_INSERT_CANAL[meu]!, 0);
  };
  const zerar = async () => {
    if (meu < 0) return;
    const ok = await confirmar({ titulo: "Zerar o GEQ do canal?", texto: "As 15 bandas voltam para 0,0 dB. O som muda na hora.", confirmar: "Zerar GEQ" });
    if (!ok) return;
    idsGeqInsertBanco(meu).forEach((id) => definir(id, 0));
    mostrarAviso("GEQ do canal zerado.", "sucesso", 2000);
  };

  const outroUsa = (g: number) => ocupados[g] !== undefined && ocupados[g] !== 0 && ocupados[g] !== c;
  const usados = [0, 1].filter(outroUsa).map((g) => `GEQ ${nomeDoGeq(g)}: ${rotuloDoCanal(ocupados[g]!)}`).join(" · ");

  return (
    <section class="cartao" aria-labelledby="t-geq-insert">
      <header class="cartao-cabecalho">
        <div>
          <h2 id="t-geq-insert">GEQ do canal</h2>
          <span class="suave">
            {meu >= 0 ? `GEQ ${nomeDoGeq(meu)} encaixado neste canal. 15 bandas, ±12 dB.` : "Equalizador gráfico de 15 bandas só para este canal. A mesa tem 2 para dividir entre os canais."}
          </span>
        </div>
        <div class="linha">
          {meu >= 0 && (
            <Botao disabled={travado} onClick={() => void zerar()}>
              Zerar
            </Botao>
          )}
          <button
            type="button"
            class="botao botao-alternar"
            aria-pressed={meu >= 0}
            disabled={travado || semLeitura || (meu < 0 && livre < 0)}
            onClick={() => (meu >= 0 ? desligar() : ligar())}
          >
            {semLeitura ? "GEQ: —" : meu >= 0 ? "GEQ: ligado" : "GEQ: desligado"}
          </button>
        </div>
      </header>
      {meu < 0 && !semLeitura && livre < 0 && (
        <p class="suave" role="status">
          Os dois GEQs da mesa já estão em uso ({usados}). Desligue um deles no outro canal para usar aqui.
        </p>
      )}
      {meu >= 0 && (
        <BandasGeq fonte={(b) => fonteDaBanda(meu, b)} titulo="GEQ do canal" travado={travado} />
      )}
    </section>
  );
}
