import { mostrarAviso } from "../estado/avisos";
import { liberarModelo } from "../estado/controlador";
import { firmwareMesa } from "../estado/firmware";
import { motivoSoLeitura } from "../estado/modoSeguro";
import { admin } from "../estado/sessao";
import { Botao } from "./Botao";
import { confirmar } from "./Confirmacao";
import { mensagemDe } from "./useCarga";

/**
 * Aviso fixo quando o painel só olha a mesa: ela respondeu como outro modelo que não a AXIOS 24S (o administrador pode
 * liberar, vale até reiniciar o painel) ou está com firmware anterior ao 1.0.3 (não se libera: é preciso atualizar a mesa).
 */
export function FaixaModoSeguro() {
  const motivo = motivoSoLeitura.value;
  if (!motivo) return null;
  const liberar = async () => {
    const ok = await confirmar({
      titulo: "Liberar a escrita nesta mesa?",
      texto:
        "Este painel foi feito para a AXIOS 24S e esta mesa respondeu como outro modelo. Escrever com números de outro modelo pode mexer no ajuste errado (volume, 48 V, roteamento). Libere só para testar, com o som baixo, ou se o suporte confirmou que é a mesma mesa. Vale até o painel ser reiniciado (no app, até desconectar).",
      confirmar: "Liberar mesmo assim",
      perigo: true,
    });
    if (!ok) return;
    try {
      await liberarModelo();
    } catch (e) {
      mostrarAviso(mensagemDe(e, "Não foi possível liberar."), "erro");
    }
  };
  return (
    <div class="faixa-previa faixa-modelo" role="alert">
      <span>
        <strong>Só olhando.</strong> {motivo}
      </span>
      {/* Firmware anterior ao 1.0.3 não se libera: o mapa inteiro do painel é do 1.0.3 (o servidor também recusa). */}
      {admin.value && firmwareMesa.value !== "antigo" && (
        <Botao variante="perigo" onClick={() => void liberar()}>
          Liberar mesmo assim
        </Botao>
      )}
    </div>
  );
}
