// QR Code feito aqui no aparelho (biblioteca qrcode-generator): o endereço nunca vai para um serviço de fora.
import qrcode from "qrcode-generator";

/** Matriz do QR (true = quadradinho escuro). Texto vazio ou grande demais: devolve null. */
export function matrizQr(texto: string): boolean[][] | null {
  if (!texto) return null;
  try {
    const q = qrcode(0, "M");
    q.addData(texto);
    q.make();
    const n = q.getModuleCount();
    return Array.from({ length: n }, (_, l) => Array.from({ length: n }, (_, c) => q.isDark(l, c)));
  } catch {
    return null;
  }
}
