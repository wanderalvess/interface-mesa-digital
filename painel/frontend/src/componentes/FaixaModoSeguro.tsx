import { api } from "../api/rest";
import { mostrarAviso } from "../estado/avisos";
import { motivoSoLeitura } from "../estado/modoSeguro";
import { admin } from "../estado/sessao";
import { Botao } from "./Botao";
import { confirmar } from "./Confirmacao";
import { mensagemDe } from "./useCarga";

/**
 * Aviso fixo quando a mesa respondeu como outro modelo que não a AXIOS 24S: o painel só olha.
 * Só o administrador pode liberar a escrita (vale até reiniciar o painel).
 */
export function FaixaModoSeguro() {
  const motivo = motivoSoLeitura.value;
  if (!motivo) return null;
  const liberar = async () => {
    const ok = await confirmar({
      titulo: "Liberar a escrita nesta mesa?",
      texto:
        "Este painel foi feito para a AXIOS 24S e esta mesa respondeu como outro modelo. Escrever com números de outro modelo pode mexer no ajuste errado (volume, 48 V, roteamento). Libere só se o suporte confirmou que é a mesma mesa. Vale até o painel ser reiniciado.",
      confirmar: "Liberar mesmo assim",
      perigo: true,
    });
    if (!ok) return;
    try {
      await api.liberarModelo();
    } catch (e) {
      mostrarAviso(mensagemDe(e, "Não foi possível liberar."), "erro");
    }
  };
  return (
    <div class="faixa-previa faixa-modelo" role="alert">
      <span>
        <strong>Só olhando.</strong> {motivo}
      </span>
      {admin.value && (
        <Botao variante="perigo" onClick={() => void liberar()}>
          Liberar mesmo assim
        </Botao>
      )}
    </div>
  );
}
