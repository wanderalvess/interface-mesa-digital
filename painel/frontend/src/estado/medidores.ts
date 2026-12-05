import type { MsgMedidores } from "../api/tipos";
import { atualizarMedidor, estourou, medidorVazio, nivelDaFonte, nivelTexto, zonaDoNivel, type EstadoMedidor } from "../dominio/medidores";

// Medidores chegam ~10 vezes por segundo. Ficam FORA dos signals de propósito: cada medidor
// na tela se registra aqui e um único laço de requestAnimationFrame escreve direto no DOM
// (transform/opacity, que o navegador desenha sem recalcular o layout). Nada de redesenhar
// componentes do Preact a cada mensagem.

type Ouvinte = (msg: MsgMedidores) => void;
const ouvintes = new Set<Ouvinte>();
let ultimo: MsgMedidores | null = null;
let novidade = false;

export function publicarMedidores(msg: MsgMedidores): void {
  ultimo = msg;
  novidade = true;
  for (const o of ouvintes) o(msg);
  agendar();
}

export function ultimosMedidores(): MsgMedidores | null {
  return ultimo;
}

/** Assina os medidores; devolve a função que cancela. */
export function assinarMedidores(o: Ouvinte): () => void {
  ouvintes.add(o);
  if (ultimo) o(ultimo);
  return () => ouvintes.delete(o);
}

/** A mesa caiu ou a sessão acabou: tudo volta para "sem sinal". */
export function zerarMedidores(): void {
  ultimo = null;
  novidade = true;
  agendar();
}

// --- desenho -----------------------------------------------------------------------------

export interface Registro {
  fonte: string;
  deitado: boolean;
  barra: HTMLElement | null;
  pico: HTMLElement | null;
  clip: HTMLElement | null;
  texto: HTMLElement | null;
}

interface Vivo extends Registro {
  estado: EstadoMedidor;
  ultimoTexto: string;
}

const vivos = new Set<Vivo>();
let quadro: number | null = null;

/** Coloca um medidor no laço de desenho. Devolve a função que tira. */
export function registrarMedidor(r: Registro): () => void {
  const v: Vivo = { ...r, estado: medidorVazio(), ultimoTexto: "" };
  vivos.add(v);
  novidade = true;
  agendar();
  return () => {
    vivos.delete(v);
  };
}

/** Quantos medidores estão na tela (para teste e diagnóstico). */
export function medidoresAtivos(): number {
  return vivos.size;
}

function agendar(): void {
  if (quadro !== null || vivos.size === 0) return;
  const raf = typeof requestAnimationFrame === "function" ? requestAnimationFrame : (f: FrameRequestCallback) => setTimeout(() => f(Date.now()), 16) as unknown as number;
  quadro = raf(desenhar);
}

function desenhar(): void {
  quadro = null;
  const agora = typeof performance !== "undefined" ? performance.now() : Date.now();
  let precisaDeOutro = false;
  for (const v of vivos) {
    if (novidade) v.estado = atualizarMedidor(v.estado, nivelDaFonte(ultimo, v.fonte), agora);
    aplicar(v, agora);
    // Pico e "estourou" precisam apagar sozinhos depois de 2 s, mesmo sem mensagem nova.
    if (v.estado.pico > 0 || v.estado.clipAte > agora) precisaDeOutro = true;
  }
  novidade = false;
  if (precisaDeOutro) setTimeout(agendar, 250);
}

/** Escreve um medidor no DOM. Exportado para os testes. */
export function aplicar(v: Vivo | (Registro & { estado: EstadoMedidor; ultimoTexto: string }), agora: number): void {
  const { nivel, pico } = v.estado;
  const eixo = v.deitado ? "X" : "Y";
  if (v.barra) v.barra.style.transform = `scale${eixo}(${nivel.toFixed(3)})`;
  if (v.barra) v.barra.dataset.zona = zonaDoNivel(nivel);
  if (v.pico) {
    v.pico.style.opacity = pico > 0 ? "1" : "0";
    const pos = `${(Math.min(0.99, pico) * 100).toFixed(1)}%`;
    if (v.deitado) v.pico.style.left = pos;
    else v.pico.style.bottom = pos;
  }
  if (v.clip) v.clip.classList.toggle("medidor-estourou", estourou(v.estado, agora));
  if (v.texto) {
    const t = nivelTexto(nivel);
    if (t !== v.ultimoTexto) {
      v.texto.textContent = t;
      v.ultimoTexto = t;
    }
  }
}
