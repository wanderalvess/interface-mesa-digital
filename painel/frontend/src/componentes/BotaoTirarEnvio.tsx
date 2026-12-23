import { envioParaDbTexto } from "../dominio/db";
import { mostrarAviso } from "../estado/avisos";
import { reporEnvio, situacaoDoEnvio, tirarEnvio } from "../estado/envioFora";

/** Retornos em que a explicação já apareceu. Só na primeira vez: o balão cobre botões, e a faixa apagada com "Repor" já mostra o resto. */
const explicados = new Set<string>();

/** Só para os testes. */
export function reiniciarExplicacaoTirar(): void {
  explicados.clear();
}

interface Props {
  /** IDs do envio em todos os lados (par de AUX linkado, L e R do DIGI). O primeiro é o que a faixa mostra. */
  ids: number[];
  /** Nome do canal, como aparece na faixa. */
  fonte: string;
  /** "AUX 3", "AUX 1 & 2" ou "seu retorno". */
  destino: string;
  /** Em modo subgrupo o AUX pode alimentar as caixas da igreja: não dá para prometer que o som dela não muda. */
  subgrupo?: boolean;
  desabilitado?: boolean;
}

/**
 * Tira um canal só deste retorno, sem mexer no resto da mistura, e depois repõe no mesmo nível.
 * Não é o "Mutar" do canal (que cala na igreja) nem o "Mutado" do retorno inteiro: por isso o nome e a cor são outros.
 */
export function BotaoTirarEnvio({ ids, fonte, destino, subgrupo = false, desabilitado = false }: Props) {
  const { estado, nivel } = situacaoDoEnvio(ids);
  const fora = estado === "fora";
  const db = nivel === undefined ? "" : envioParaDbTexto(nivel);
  const rotulo = fora
    ? `Repor ${fonte} no ${destino} em ${db}`
    : estado === "minimo"
      ? `${fonte} já está no mínimo no ${destino}`
      : `Tirar ${fonte} só do ${destino}`;

  const aoTocar = () => {
    if (fora) {
      reporEnvio(ids);
    } else if (tirarEnvio(ids) && !explicados.has(destino)) {
      explicados.add(destino);
      mostrarAviso(`${fonte} saiu só do ${destino}.${subgrupo ? "" : " O som da igreja não muda."}`, "info", 3500);
    }
  };

  return (
    <button
      type="button"
      class={`botao-tirar-envio${fora ? " botao-repor-envio" : ""}`}
      disabled={desabilitado || (estado !== "aberto" && !fora)}
      onClick={aoTocar}
      aria-label={rotulo}
      title={rotulo}
    >
      {fora ? "Repor" : "Tirar"}
      {fora && <small>{db.replace(" dB", "")}</small>}
    </button>
  );
}
