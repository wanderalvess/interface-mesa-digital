// Microfonia de mentira para a demonstração: um chiado baixo com um tom que cresce sozinho e some quando a banda certa do
// GEQ é cortada. É só número para o RTA analisar: não toca som, não usa o microfone e não mexe na mesa.
import { FS_PADRAO } from "./rta";

export const DEMO_AUX = 1;
export const DEMO_FREQ = 2480;
/** Banda de 2,5 kHz do GEQ. */
export const DEMO_BANDA = 11;

const NIVEL_INICIAL_DB = -48;
const NIVEL_MAXIMO_DB = -14;
const NIVEL_SUMIDO_DB = -90;
const SOBE_DB = 2;
const DESCE_DB = 6;
/** Corte (em relação ao começo) que acaba com o apito. */
const CORTE_QUE_RESOLVE_DB = 2.5;

export class MicrofoniaSimulada {
  private nivel = NIVEL_INICIAL_DB;
  private inicio = 0;

  /** `efeitoInicial`: ganho (dB) que a banda já tinha; o apito só para com um corte a partir daí. */
  constructor(private readonly efeitoInicial: number) {}

  /** Próximo bloco de amostras, com a banda no ganho `efeito` (dB). Uma chamada por leitura do RTA. */
  bloco(efeito: number, n = 16384, fs = FS_PADRAO): Float64Array {
    const controlado = this.efeitoInicial - efeito >= CORTE_QUE_RESOLVE_DB;
    this.nivel = controlado ? Math.max(NIVEL_SUMIDO_DB, this.nivel - DESCE_DB) : Math.min(NIVEL_MAXIMO_DB, Math.max(NIVEL_INICIAL_DB, this.nivel + SOBE_DB));
    const amp = 10 ** (this.nivel / 20);
    const x = new Float64Array(n);
    for (let i = 0; i < n; i++) x[i] = (Math.random() - 0.5) * 0.004 + amp * Math.sin((2 * Math.PI * DEMO_FREQ * (this.inicio + i)) / fs);
    this.inicio += n;
    return x;
  }
}
