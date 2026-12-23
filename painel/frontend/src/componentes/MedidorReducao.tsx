import { useEffect, useState } from "preact/hooks";
import { conexaoAberta, enviar } from "../estado/controlador";
import { estadoLido } from "../estado/mesa";
import {
  RENOVAR_REDUCAO_MS,
  SEM_RESPOSTA_REDUCAO_MS,
  VALIDADE_REDUCAO_MS,
  medindoReducao,
  reducao,
  reducaoOcupada,
  textoMesaOcupada,
} from "../estado/reducaoGanho";

/**
 * Pede a redução de ganho do canal enquanto `aberto` e o medidor estiver ligado: renova a cada 2 s e para ao sair,
 * trocar de canal ou desligar (a mesa volta ao canal que estava selecionado antes). Sair da aba desliga o medidor.
 */
export function usePedirReducao(canal: number, aberto: boolean): void {
  const lido = estadoLido.value;
  const pedir = aberto && lido && medindoReducao.value;

  useEffect(() => {
    if (!pedir) return;
    const mandar = () => {
      if (conexaoAberta()) enviar({ tipo: "gr_mesa", canal });
    };
    mandar();
    const renovar = setInterval(mandar, RENOVAR_REDUCAO_MS);
    // Leitura velha não fica na tela como se fosse a de agora.
    const vigia = setInterval(() => {
      const r = reducao.peek();
      if (r && Date.now() - r.em > VALIDADE_REDUCAO_MS) reducao.value = null;
    }, 500);
    return () => {
      clearInterval(renovar);
      clearInterval(vigia);
      if (conexaoAberta()) enviar({ tipo: "gr_mesa_parar" });
      reducao.value = null;
      reducaoOcupada.value = null;
    };
  }, [pedir, canal]);

  useEffect(() => {
    if (!aberto) return;
    return () => void (medindoReducao.value = false);
  }, [aberto]);
}

interface Props {
  canal: number;
  parte: "gate" | "comp";
  /** Este perfil pode medir (medir grava o canal selecionado na mesa). */
  pode: boolean;
}

const FUNDO_DE_ESCALA = { gate: 80, comp: 24 };

/** Quanto o gate ou o compressor está baixando o som agora, em dB. Sem leitura, diz que não há leitura. */
export function MedidorReducao({ canal, parte, pode }: Props) {
  const ligado = pode && medindoReducao.value;
  const lido = estadoLido.value;
  const r = reducao.value;
  const ocupado = reducaoOcupada.value;
  const db = ligado && r && r.canal === canal ? r[parte] : null;
  const temLeitura = db !== null;
  const [demorou, setDemorou] = useState(false);

  useEffect(() => {
    setDemorou(false);
    if (!ligado || temLeitura) return;
    const t = setTimeout(() => setDemorou(true), SEM_RESPOSTA_REDUCAO_MS);
    return () => clearTimeout(t);
  }, [ligado, temLeitura, canal]);

  const nome = parte === "gate" ? "gate" : "compressor";
  const texto = db === null ? "Sem leitura" : db === 0 ? "0 dB" : `−${db} dB`;
  const aviso = !ligado || temLeitura ? "" : ocupado !== null ? textoMesaOcupada(ocupado) : demorou ? "A mesa não respondeu ao medidor." : "";
  const max = FUNDO_DE_ESCALA[parte];

  return (
    <div class="reducao">
      <div class="reducao-linha">
        <div class="reducao-medidor">
          <span class="ajuste-topo">
            <span aria-hidden="true">Redução</span>
            <output class="ajuste-valor" aria-hidden="true">{texto}</output>
          </span>
          <div class="reducao-trilha" role="meter" aria-label={`Quanto o ${nome} está baixando o som`} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(max, db ?? 0)} aria-valuetext={texto}>
            <span style={{ transform: `scaleX(${Math.min(1, (db ?? 0) / max).toFixed(3)})` }} />
          </div>
        </div>
        {pode && (
          <button
            type="button"
            class="botao botao-alternar"
            aria-pressed={ligado}
            aria-label={ligado ? `Parar de medir o ${nome}` : `Medir o ${nome}`}
            title="Mostra quanto o gate e o compressor estão baixando o som deste canal"
            disabled={!lido}
            onClick={() => (medindoReducao.value = !medindoReducao.value)}
          >
            {ligado ? "Medindo" : "Medir"}
          </button>
        )}
      </div>
      {aviso && (
        <p class="suave" role="status">
          {aviso}
        </p>
      )}
    </div>
  );
}
