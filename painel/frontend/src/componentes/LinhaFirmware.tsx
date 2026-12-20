import { explicacaoFirmware, textoFirmware } from "../dominio/firmware";
import { firmwareMesa } from "../estado/firmware";
import { mesaConectada, modoDemo } from "../estado/mesa";

/** "Firmware da mesa: 1.0.3 ou mais novo", com o porquê. Só com a mesa de verdade conectada. */
export function LinhaFirmware() {
  if (modoDemo.value || !mesaConectada.value) return null;
  const f = firmwareMesa.value;
  return (
    <p class={f === "antigo" ? "msg-erro linha-firmware" : "suave linha-firmware"} title={explicacaoFirmware(f)}>
      Firmware da mesa: <strong>{textoFirmware(f)}</strong>
      {f === "antigo" && " · o painel só mostra a mesa (atualize para o 1.0.3)"}
    </p>
  );
}
