import type { ComponentChildren } from "preact";
import type { IconeId } from "../dominio/visualCanal";

/** Ícones de instrumento desenhados para este painel (traço simples, herdam a cor do texto). */
const DESENHOS: Record<IconeId, ComponentChildren> = {
  voz: (
    <>
      <rect x="9" y="3" width="6" height="10" rx="3" />
      <path d="M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6" />
    </>
  ),
  coro: (
    <>
      <circle cx="12" cy="8" r="3" />
      <circle cx="5.5" cy="10" r="2" />
      <circle cx="18.5" cy="10" r="2" />
      <path d="M6.5 20a5.5 5.5 0 0 1 11 0M2 18a3.5 3.5 0 0 1 4-3M22 18a3.5 3.5 0 0 0-4-3" />
    </>
  ),
  violao: (
    <>
      <circle cx="9" cy="15" r="5" />
      <circle cx="9" cy="15" r="1.5" />
      <path d="M12.5 11.5L20 4M18 3l3 3" />
    </>
  ),
  guitarra: (
    <>
      <path d="M4 15l3-3 3 1 1 3-3 3-3 1z" />
      <path d="M10 13l9-9M17 3l4 4M6.5 14.5l2 2" />
    </>
  ),
  baixo: (
    <>
      <path d="M3 17l3-3 3 .5.5 3-3 3-3 .5z" />
      <path d="M9 14L21 3M18 2l3 3M7 16l2 2" />
    </>
  ),
  teclado: (
    <>
      <rect x="2" y="7" width="20" height="11" rx="1.5" />
      <path d="M7 12v6M12 12v6M17 12v6" />
    </>
  ),
  bateria: (
    <>
      <ellipse cx="8" cy="14" rx="4" ry="1.8" />
      <path d="M4 14v4c0 1 1.8 1.8 4 1.8s4-.8 4-1.8v-4" />
      <ellipse cx="17" cy="16" rx="3" ry="1.4" />
      <path d="M14 16v3c0 .8 1.3 1.4 3 1.4s3-.6 3-1.4v-3M5 3l7 8M19 3l-6 8" />
    </>
  ),
  bumbo: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  caixa: (
    <>
      <ellipse cx="12" cy="9" rx="8" ry="3" />
      <path d="M4 9v7c0 1.7 3.6 3 8 3s8-1.3 8-3V9M4 12.5c2 1.5 14 1.5 16 0" />
    </>
  ),
  tons: (
    <>
      <ellipse cx="12" cy="10" rx="6" ry="2.5" />
      <path d="M6 10v6c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5v-6" />
    </>
  ),
  pratos: (
    <>
      <path d="M3 9l9-2 9 2M12 7.5V21M8 21h8" />
    </>
  ),
  percussao: (
    <>
      <ellipse cx="12" cy="5" rx="5.5" ry="1.8" />
      <path d="M6.5 5l2 14c.2.8 1.6 1.4 3.5 1.4s3.3-.6 3.5-1.4l2-14M8 11c2.5 1.2 5.5 1.2 8 0" />
    </>
  ),
  di: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <circle cx="8.5" cy="12" r="2" />
      <path d="M14 10h4M14 14h4" />
    </>
  ),
  playback: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M10 8l6 4-6 4z" />
    </>
  ),
  sopro: (
    <>
      <path d="M3 10v4h4l9 5V5L7 10z" />
      <path d="M19 9a4.5 4.5 0 0 1 0 6" />
    </>
  ),
  outro: (
    <>
      <circle cx="6" cy="12" r="1.2" />
      <circle cx="12" cy="12" r="1.2" />
      <circle cx="18" cy="12" r="1.2" />
    </>
  ),
};

export function IconeInstrumento({ id, tamanho = 18 }: { id: IconeId; tamanho?: number }) {
  return (
    <svg class="icone-instrumento" width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      {DESENHOS[id]}
    </svg>
  );
}
