import { avisos, fecharAviso } from "../estado/avisos";
import { IconeFechar } from "./Icones";

/** Mensagens rápidas no canto. Coloque uma vez na raiz do app. */
export function Avisos() {
  return (
    <div class="avisos" aria-live="polite">
      {avisos.value.map((a) => (
        <div key={a.id} class={`aviso aviso-${a.tipo}`} role={a.tipo === "erro" ? "alert" : "status"}>
          <span>{a.texto}</span>
          <button type="button" class="aviso-fechar" aria-label="Fechar aviso" onClick={() => fecharAviso(a.id)}>
            <IconeFechar tamanho={16} />
          </button>
        </div>
      ))}
    </div>
  );
}
