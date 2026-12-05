import { matrizQr } from "../dominio/qr";

/** QR Code em SVG. Sempre escuro sobre branco (precisa de contraste para a câmera ler), em qualquer tema. */
export function QrCode({ texto, tamanho = 168, rotulo }: { texto: string; tamanho?: number; rotulo?: string }) {
  const m = matrizQr(texto);
  if (!m) return null;
  const n = m.length;
  const margem = 4;
  const total = n + margem * 2;
  const caminho = m.flatMap((linha, l) => linha.map((escuro, c) => (escuro ? `M${c + margem} ${l + margem}h1v1h-1z` : ""))).join("");
  return (
    <svg class="qr-codigo" width={tamanho} height={tamanho} viewBox={`0 0 ${total} ${total}`} role="img" aria-label={rotulo ?? `QR Code de ${texto}`} shape-rendering="crispEdges">
      <rect width={total} height={total} fill="#ffffff" />
      <path d={caminho} fill="#000000" />
    </svg>
  );
}
