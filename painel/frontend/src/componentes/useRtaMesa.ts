import { useEffect, useState } from "preact/hooks";
import { enviar } from "../estado/controlador";
import { estadoLido } from "../estado/mesa";
import { textoMesaOcupada } from "../estado/reducaoGanho";
import { RENOVAR_RTA_MS, SEM_RESPOSTA_RTA_MS, rtaMesa, rtaOcupado, type LeituraRta } from "../estado/rtaMesa";

/**
 * RTA da própria mesa atrás da curva do EQ de um canal (1..24; 25 = DIGI). Enquanto `ligado`, pede o RTA ao servidor
 * (ou à mesa, no modo direto) e renova o pedido a cada 2 s; ao desligar, sair da tela ou trocar de canal, para.
 * `aviso` explica quando a mesa não responde (por exemplo, firmware anterior ao 1.0.3).
 */
export function useRtaMesa(canal: number, ligado: boolean): { leitura: LeituraRta | null; aviso: string } {
  const [semResposta, setSemResposta] = useState(false);
  const lido = estadoLido.value;
  const atual = rtaMesa.value;
  const ocupado = rtaOcupado.value;

  useEffect(() => {
    if (!ligado || !lido) return;
    setSemResposta(false);
    const pedir = () => enviar({ tipo: "rta_mesa", canal });
    pedir();
    const renovar = setInterval(pedir, RENOVAR_RTA_MS);
    const vigia = setTimeout(() => setSemResposta(rtaMesa.peek() === null), SEM_RESPOSTA_RTA_MS);
    return () => {
      clearInterval(renovar);
      clearTimeout(vigia);
      enviar({ tipo: "rta_mesa_parar" });
      rtaMesa.value = null;
      rtaOcupado.value = null;
    };
  }, [ligado, canal, lido]);

  const doCanal = ligado && atual && atual.canal === canal ? atual.leitura : null;
  if (!ligado) return { leitura: null, aviso: "" };
  if (!lido) return { leitura: null, aviso: "Aguardando a mesa responder para ligar o RTA." };
  if (doCanal) return { leitura: doCanal, aviso: "" };
  if (ocupado !== null) return { leitura: null, aviso: textoMesaOcupada(ocupado) };
  return { leitura: null, aviso: semResposta ? "A mesa não respondeu ao RTA. Ele precisa do firmware 1.0.3." : "" };
}
