import { computed, signal } from "@preact/signals";
import { chamar } from "../api/rest";
import { estadoDeConsulta, type ConsultaPublica } from "../dominio/conexao";

// Estado da mesa ANTES do login, só com o que o servidor mostra a qualquer um
// (/api/info e /api/mesa/modo-demo). Não expõe o IP da mesa: o servidor só o dá a quem tem sessão.

export const consultaPublica = signal<ConsultaPublica>({ tipo: "inicial" });
export const versaoPainel = signal("");
export const conexaoPublica = computed(() => estadoDeConsulta(consultaPublica.value));

interface InfoPublica {
  versao_painel?: string;
  conectado?: boolean;
}
interface DemoPublico {
  modo_demo?: boolean;
}

export async function consultarStatusPublico(): Promise<void> {
  try {
    const [info, demo] = await Promise.all([
      chamar<InfoPublica>("GET", "/api/info"),
      chamar<DemoPublico>("GET", "/api/mesa/modo-demo"),
    ]);
    versaoPainel.value = info.versao_painel ?? "";
    consultaPublica.value = { tipo: "ok", conectado: Boolean(info.conectado), demo: Boolean(demo.modo_demo) };
  } catch {
    consultaPublica.value = { tipo: "erro" };
  }
}

/** Consulta agora e a cada `intervaloMs`. Devolve a função que para. */
export function iniciarConsultaPublica(intervaloMs = 5000): () => void {
  consultaPublica.value = { tipo: "inicial" };
  void consultarStatusPublico();
  const t = setInterval(() => void consultarStatusPublico(), intervaloMs);
  return () => clearInterval(t);
}
