import { effect, signal } from "@preact/signals";
import { api } from "../api/rest";
import type { AchadoMesa } from "../api/tipos";
import { podeUsarComUmToque } from "../dominio/descoberta";
import { mostrarAviso } from "./avisos";
import { conexao } from "./controlador";
import { ipMesa } from "./mesa";
import { admin } from "./sessao";

/**
 * O que a procura automática achou quando a mesa não responde:
 *  - "outro_endereco": uma mesa AXIOS24S confirmada em outro endereço (ex.: o PC entrou no Wi-Fi da mesa e ela está em 172.14.45.1);
 *  - "ocupada": a mesa responde no endereço salvo, mas o controle não entra (quase sempre outro aparelho controlando).
 */
export interface SugestaoMesa {
  tipo: "outro_endereco" | "ocupada";
  achado: AchadoMesa;
}

export const sugestaoMesa = signal<SugestaoMesa | null>(null);
/** true enquanto uma procura automática está rodando (a procura leva até uns 20 s). */
export const procurandoSozinho = signal(false);

export const ESPERA_PRIMEIRA_PROCURA_MS = 8_000;
export const INTERVALO_PROCURAS_MS = 90_000;

/** Regra pura: a mesa confirmada que ainda não está em uso. Outro endereço tem preferência sobre o endereço salvo. */
export function escolherSugestao(achados: AchadoMesa[], ipConfigurado: string): SugestaoMesa | null {
  const confirmadas = achados.filter(podeUsarComUmToque); // mesa de outro modelo nunca vira sugestão de um toque
  const outro = confirmadas.find((a) => a.ip !== ipConfigurado);
  if (outro) return { tipo: "outro_endereco", achado: outro };
  const mesmo = confirmadas.find((a) => a.ip === ipConfigurado);
  if (mesmo) return { tipo: "ocupada", achado: mesmo };
  return null;
}

async function procurarUmaVez(): Promise<void> {
  procurandoSozinho.value = true;
  try {
    const r = await api.procurarMesa();
    if (conexao.value !== "mesa_fora") return; // a mesa voltou enquanto procurava
    const achada = escolherSugestao(r.achados, ipMesa.value);
    sugestaoMesa.value = achada;
    if (achada?.tipo === "outro_endereco") {
      mostrarAviso(`Achei a mesa em ${achada.achado.ip}. Toque em "Mesa encontrada" no topo para conectar.`, "sucesso", 9000);
    }
  } catch {
    /* sem permissão (não é administrador) ou o painel não respondeu: tenta de novo no próximo ciclo */
  } finally {
    procurandoSozinho.value = false;
  }
}

/**
 * Procura a mesa sozinho: quando ela fica sem responder por alguns segundos, o administrador tem a procura feita
 * (só TCP e a página da mesa, nunca abre conexão de controle) e recebe a sugestão de um toque. Nunca troca o endereço sem confirmar.
 */
export function iniciarProcuraAutomatica(): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const limpar = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };
  const agendar = (ms: number) => {
    limpar();
    timer = setTimeout(async () => {
      if (conexao.value !== "mesa_fora" || !admin.value) return;
      await procurarUmaVez();
      if (conexao.value === "mesa_fora" && !sugestaoMesa.value) agendar(INTERVALO_PROCURAS_MS);
    }, ms);
  };
  const parar = effect(() => {
    const fora = conexao.value === "mesa_fora" && admin.value;
    if (fora) {
      if (!timer) agendar(ESPERA_PRIMEIRA_PROCURA_MS);
    } else {
      limpar();
      sugestaoMesa.value = null;
    }
  });
  return () => {
    parar();
    limpar();
  };
}
