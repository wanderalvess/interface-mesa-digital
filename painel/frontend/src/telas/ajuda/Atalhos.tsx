import type { ComponentChildren } from "preact";
import { casaComBusca } from "../../dominio/ajudaConteudo";
import { escolherMutePorTecla, mutePorTecla, telasComTecla } from "../../estado/atalhos";
import { Nada } from "./Secoes";

interface Linha {
  teclas: ComponentChildren;
  /** Nome das teclas por extenso, para a busca. */
  nome: string;
  texto: string;
}

const T = ({ children }: { children: ComponentChildren }) => <kbd class="tecla">{children}</kbd>;

const CANAIS: Linha[] = [
  { teclas: <><T>←</T> <T>→</T></>, nome: "seta setas", texto: "Canal anterior e canal seguinte, no Mixer e na tela do canal. No Mixer, o escolhido fica com a borda destacada." },
  { teclas: <><T>Shift</T> + <T>←</T> <T>→</T></>, nome: "shift seta setas banco", texto: "Troca o grupo de canais do Mixer (Canais 1–8, 9–16, AUX, DCA…)." },
  { teclas: <T>M</T>, nome: "m mute mutar", texto: "Muta ou abre o canal escolhido, no Mixer e na tela do canal. Só funciona se você ligar aqui embaixo." },
  { teclas: <T>?</T>, nome: "interrogação", texto: "Abre esta lista." },
];

function Lista({ titulo, linhas }: { titulo: string; linhas: Linha[] }) {
  if (linhas.length === 0) return null;
  return (
    <section class="cartao">
      <h2>{titulo}</h2>
      <dl class="glossario">
        {linhas.map((l) => (
          <div key={l.nome} class="glossario-item">
            <dt>{l.teclas}</dt>
            <dd>{l.texto}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Atalhos do computador e a chave do mute pela tecla M (fica salva neste aparelho). */
export function SecaoAtalhos({ busca }: { busca: string }) {
  const filtrar = (linhas: Linha[]) => linhas.filter((l) => casaComBusca(busca, "atalho tecla teclado", l.nome, l.texto));
  const telas = filtrar(telasComTecla().map((t, i) => ({ teclas: <T>{i + 1}</T>, nome: String(i + 1), texto: t.rotulo })));
  const canais = filtrar(CANAIS);
  const mute = casaComBusca(busca, "atalho tecla teclado m mute mutar canal");
  if (!telas.length && !canais.length && !mute) return <Nada busca={busca} />;
  const ligado = mutePorTecla.value;
  return (
    <>
      {!busca && (
        <p class="ajuda-intro">
          Para quem usa o painel com teclado. As teclas não valem enquanto você digita num campo ou com uma janela aberta. Depois de mexer num fader com o mouse, as setas continuam nele: clique fora para voltar a
          escolher canais.
        </p>
      )}
      <Lista titulo="Canais" linhas={canais} />
      {mute && (
        <section class="cartao atalhos-mute">
          <div>
            <h2 id="t-mute-tecla">Mutar com a tecla M</h2>
            <p class="suave">Vem desligado: um esbarrão no teclado durante o culto calaria um microfone. Vale só neste aparelho.</p>
          </div>
          <button type="button" role="switch" class="interruptor" aria-checked={ligado} aria-labelledby="t-mute-tecla" onClick={() => escolherMutePorTecla(!ligado)}>
            <span />
          </button>
        </section>
      )}
      <Lista titulo="Telas" linhas={telas} />
    </>
  );
}
