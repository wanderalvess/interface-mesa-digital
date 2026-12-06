// Captura do microfone para o RTA no próprio aparelho (APK ou navegador).
// O cálculo está em dominio/rta.ts; aqui só se pega o áudio.

import { FS_PADRAO } from "../dominio/rta";

/** Tamanho do bloco analisado a cada leitura: o mesmo do servidor (16384 amostras, ~340 ms a 48 kHz). */
export const TAMANHO_BLOCO = 16384;

/**
 * Restrições para medir, e não para ouvir: o processamento do sistema (controle automático de ganho,
 * cancelamento de eco e supressão de ruído) mudaria o nível e tiraria partes do sinal.
 */
export function restricoesDeMedicao(idDispositivo?: string): MediaTrackConstraints {
  return {
    ...(idDispositivo ? { deviceId: { exact: idDispositivo } } : {}),
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
    channelCount: 1,
    sampleRate: FS_PADRAO,
  };
}

/** Microfone em uso. Cada `ler()` devolve as últimas TAMANHO_BLOCO amostras. */
export class CapturaMicrofone {
  private contexto: AudioContext | null = null;
  private fluxo: MediaStream | null = null;
  private analisador: AnalyserNode | null = null;
  private buffer: Float32Array<ArrayBuffer> | null = null;

  get ativa(): boolean {
    return this.analisador !== null;
  }

  async iniciar(idDispositivo?: string): Promise<void> {
    if (this.analisador) return;
    const navegador = globalThis.navigator;
    if (!navegador?.mediaDevices?.getUserMedia) {
      throw new Error("Este aparelho não deixa o painel usar o microfone.");
    }
    const fluxo = await navegador.mediaDevices.getUserMedia({ audio: restricoesDeMedicao(idDispositivo) });
    try {
      const contexto = new AudioContext({ sampleRate: FS_PADRAO });
      const analisador = contexto.createAnalyser();
      analisador.fftSize = TAMANHO_BLOCO;
      contexto.createMediaStreamSource(fluxo).connect(analisador);
      if (contexto.state === "suspended") await contexto.resume();
      this.contexto = contexto;
      this.fluxo = fluxo;
      this.analisador = analisador;
      this.buffer = new Float32Array(new ArrayBuffer(TAMANHO_BLOCO * Float32Array.BYTES_PER_ELEMENT));
    } catch (e) {
      fluxo.getTracks().forEach((t) => t.stop());
      throw e;
    }
  }

  /** Últimas amostras captadas. Só vale com a captura ligada. */
  ler(): Float32Array {
    if (!this.analisador || !this.buffer) throw new Error("O microfone não está ligado.");
    this.analisador.getFloatTimeDomainData(this.buffer);
    return this.buffer;
  }

  async parar(): Promise<void> {
    this.fluxo?.getTracks().forEach((t) => t.stop());
    await this.contexto?.close();
    this.fluxo = null;
    this.contexto = null;
    this.analisador = null;
    this.buffer = null;
  }
}
