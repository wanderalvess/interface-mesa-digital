import { seguindo } from "../estado/espelho";
import { pararSeguir } from "../estado/seguir";

/** Aviso no topo enquanto este aparelho só acompanha outro. */
export function ChipSeguindo() {
  const s = seguindo.value;
  if (!s) return null;
  return (
    <button type="button" class="chip-pedidos chip-seguindo" title="Parar de seguir e voltar ao controle normal" onClick={pararSeguir}>
      <span class="chip-texto">Só olhando: seguindo {s.usuario || "outro aparelho"} · Parar</span>
    </button>
  );
}
