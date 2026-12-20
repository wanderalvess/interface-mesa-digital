// Socket da mesa para o firmware 1.0.3+: embrulha um socket "bruto" (WebSocket nativo com Origin certo) e faz por
// cima o handshake da Duonn e o keepalive, usando o motor WASM. Para o ClienteMesaDireta ele é um socket comum:
// o onopen só dispara DEPOIS do handshake e os quadros 0xA1/0xA2/0xA3/0xA7/0xA9 nunca chegam até ele.
import type { FamiliaFirmware } from "../api/tipos";
import type { SocketMesa } from "./cliente";
import {
  CODIGO_MOTOR_AUSENTE,
  CODIGO_SEM_CONFIRMACAO,
  MotorDuonn,
  TIPOS_HANDSHAKE,
  TIPO_CONFIRMA,
  TIPO_DESAFIO,
  type CarregadorBlobs,
} from "./motorDuonn";

const ABERTO = 1;
const FECHADO = 3;
/** Mesa antiga não manda desafio: se nada de handshake chegar nesse tempo, segue como firmware antigo. */
export const ESPERA_DESAFIO_MS = 1500;
/** Depois do desafio, a mesa tem esse tempo para confirmar (0xA3). */
export const ESPERA_CONFIRMACAO_MS = 8000;
/** Depois do 0xA3 o app espera o motor mandar o primeiro quadro dele (assinado) e mais um pouco; no máximo isto. */
export const ESPERA_PRIMEIRO_QUADRO_MS = 1500;
export const FOLGA_APOS_PRIMEIRO_QUADRO_MS = 150;

export interface OpcoesHandshake {
  carregarBlobs: CarregadorBlobs;
  /** Abre a conexão de verdade. Só é chamado DEPOIS do motor estar pronto: a mesa desiste se demorarmos a responder. */
  criarBruto: () => SocketMesa;
  esperaDesafioMs?: number;
  esperaConfirmacaoMs?: number;
}

export class SocketComHandshake implements SocketMesa {
  binaryType = "arraybuffer";
  readyState = 0;
  onopen: ((e: unknown) => void) | null = null;
  onmessage: ((e: { data: ArrayBuffer | string }) => void) | null = null;
  onclose: ((e: unknown) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;

  private motor: MotorDuonn | null = null;
  private bruto: SocketMesa | null = null;
  private visto = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private encerrado = false;
  private esperandoMotor = false;
  /** Firmware visto: "novo" se a mesa pediu o handshake (1.0.3+), "antigo" se conectou sem pedir. null até concluir. */
  firmware: FamiliaFirmware | null = null;
  /** Quadros do motor esperando o desafio (ver aoEnviar). */
  private filaMotor: Uint8Array[] = [];
  /** Firmware antigo: o motor nunca fala com a mesa. */
  private motorCalado = false;

  constructor(private readonly op: OpcoesHandshake) {
    MotorDuonn.obter(op.carregarBlobs).then(
      (m) => this.motorPronto(m),
      (e) => this.falhar(e, CODIGO_MOTOR_AUSENTE),
    );
  }

  private motorPronto(m: MotorDuonn): void {
    if (this.encerrado) {
      m.fechar();
      return;
    }
    let bruto: SocketMesa;
    try {
      bruto = this.op.criarBruto();
    } catch (e) {
      m.fechar();
      this.falhar(e, 1006);
      return;
    }
    this.motor = m;
    this.bruto = bruto;
    bruto.binaryType = "arraybuffer";
    m.aoEnviar = (q) => {
      // O motor manda quadros próprios ao conectar (ex.: pega a trava do player, ID 0x0CE5 no mapa do 1.0.3), que numa
      // mesa anterior ao 1.0.3 caem em outro ajuste. Só falam com a mesa depois do desafio 0xA1; antes ficam na fila.
      if (this.motorCalado) return;
      if (!this.visto) {
        this.filaMotor.push(q);
        return;
      }
      if (bruto.readyState === ABERTO) bruto.send(q);
      // Na mesa real, falar antes do primeiro quadro do motor faz ela fechar com 1008: o app só começa depois dele.
      if (this.esperandoMotor && !TIPOS_HANDSHAKE.has(q[2] ?? 0)) {
        this.esperandoMotor = false;
        this.armar(FOLGA_APOS_PRIMEIRO_QUADRO_MS, () => this.concluir());
      }
    };
    bruto.onopen = () => {
      m.abrir();
      this.armar(this.op.esperaDesafioMs ?? ESPERA_DESAFIO_MS, () => this.concluir());
    };
    bruto.onmessage = (e) => this.aoMensagemBruto(e.data);
    bruto.onclose = (e) => this.aoFecharBruto(e);
    bruto.onerror = (e) => this.onerror?.(e);
  }

  private armar(ms: number, acao: () => void): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(acao, ms);
  }

  private aoMensagemBruto(dados: ArrayBuffer | string): void {
    if (this.encerrado) return;
    const q = typeof dados === "string" ? new TextEncoder().encode(dados) : new Uint8Array(dados);
    if (q.length < 3) return;
    const tipo = q[2]!;
    if (!this.motor) return;
    if (tipo === TIPO_DESAFIO && !this.motorCalado) this.liberarMotor();
    // O motor vê TUDO (é assim que ele acompanha o estado da sessão); o app só vê o que não é handshake.
    this.motor.receber(q);
    if (TIPOS_HANDSHAKE.has(tipo)) {
      if (tipo === TIPO_DESAFIO) {
        this.armar(this.op.esperaConfirmacaoMs ?? ESPERA_CONFIRMACAO_MS, () => this.falhar(new Error("A mesa não confirmou o handshake"), CODIGO_SEM_CONFIRMACAO));
      } else if (tipo === TIPO_CONFIRMA) {
        this.esperandoMotor = true;
        this.armar(ESPERA_PRIMEIRO_QUADRO_MS, () => this.concluir());
      }
      return;
    }
    // Dado normal antes de qualquer handshake: mesa de firmware antigo.
    if (!this.visto) this.concluir();
    this.onmessage?.({ data: q.buffer.slice(q.byteOffset, q.byteOffset + q.byteLength) as ArrayBuffer });
  }

  /** A mesa pediu o handshake: o motor pode falar. Manda primeiro o que ele já tinha tentado, na ordem. */
  private liberarMotor(): void {
    if (this.visto) return;
    this.visto = true;
    const fila = this.filaMotor;
    this.filaMotor = [];
    for (const q of fila) this.motor?.aoEnviar?.(q);
  }

  private concluir(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.esperandoMotor = false;
    if (this.readyState === ABERTO || this.encerrado) return;
    this.firmware = this.visto ? "novo" : "antigo";
    if (!this.visto) {
      // Firmware antigo: o que o motor tentou mandar não vai para a mesa, e ele fica calado daqui em diante.
      this.motorCalado = true;
      this.filaMotor = [];
    }
    this.readyState = ABERTO;
    this.onopen?.({});
  }

  private falhar(e: unknown, codigo: number): void {
    if (this.encerrado) return;
    this.onerror?.(e);
    this.close();
    this.onclose?.({ code: codigo });
  }

  private aoFecharBruto(e: unknown): void {
    if (this.encerrado) return;
    this.finalizar();
    this.onclose?.(e);
  }

  send(dados: Uint8Array): void {
    if (this.readyState === ABERTO) {
      const assinado = this.motor ? this.motor.assinarQuadro(dados) : dados;
      this.bruto?.send(assinado);
    }
  }

  close(): void {
    if (this.encerrado) return;
    this.finalizar();
    try {
      this.bruto?.close();
    } catch {
      /* já fechado */
    }
  }

  private finalizar(): void {
    this.encerrado = true;
    this.readyState = FECHADO;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.motor?.fechar();
    this.motor = null;
  }
}
