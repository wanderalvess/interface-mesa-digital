// Um jeito só de entregar um arquivo de texto à pessoa (backup, cena, preset, macro, registro), em qualquer lugar:
// - no app Android, o WebView não baixa arquivos: a ponte nativa abre a tela de compartilhar do Android;
// - no celular pelo navegador, a tela de compartilhar do próprio navegador;
// - no computador, o download de sempre.

declare global {
  interface Window {
    /** Só existe dentro do app Android (MainActivity). */
    AndroidArquivos?: { compartilhar: (nome: string, texto: string, tipo: string) => boolean };
  }
}

export type Entrega = "compartilhado" | "baixado" | "cancelado" | "falhou";

export async function entregarArquivo(nome: string, texto: string, tipo = "application/json"): Promise<Entrega> {
  if (typeof window !== "undefined" && window.AndroidArquivos) {
    try {
      return window.AndroidArquivos.compartilhar(nome, texto, tipo) ? "compartilhado" : "falhou";
    } catch {
      return "falhou";
    }
  }
  try {
    const arquivo = new File([texto], nome, { type: tipo });
    // Só no toque (celular e tablet): no computador o download direto é o esperado.
    const toque = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    if (toque && typeof navigator.canShare === "function" && navigator.canShare({ files: [arquivo] })) {
      await navigator.share({ files: [arquivo], title: nome });
      return "compartilhado";
    }
  } catch (e) {
    if ((e as Error)?.name === "AbortError") return "cancelado";
  }
  const url = URL.createObjectURL(new Blob([texto], { type: tipo }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return "baixado";
}
