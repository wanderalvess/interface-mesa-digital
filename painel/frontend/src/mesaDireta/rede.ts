// Ponte de rede do app Android (RedeDaMesa.java). O WebView não sabe em que Wi-Fi o celular está, não testa portas e não lê
// a página da mesa (CORS). O Android sabe, e faz tudo pelo Wi-Fi: o da mesa não tem internet, e sem isso o celular manda a
// conversa pelos dados móveis e a mesa "some".

interface PonteRede {
  situacao(): string;
  sondar(id: number, ips: string, porta: number): void;
  pagina(id: number, ip: string): void;
}

declare global {
  interface Window {
    AndroidRede?: PonteRede;
    __mesaRedeEvento?: (id: number, dado: string) => void;
  }
}

export interface RedeLocal {
  ip: string;
  prefixo: number;
  /** Quem é o dono da rede: no Wi-Fi da própria mesa, é ela. */
  gateway: string | null;
}
export interface SituacaoRede {
  wifi: boolean;
  moveis: boolean;
  redes: RedeLocal[];
}

const PRAZO_SONDA_MS = 6000;
const PRAZO_PAGINA_MS = 3000;
const esperando = new Map<number, (dado: string) => void>();
let proximo = 1;

export function temPonteRede(): boolean {
  return typeof window !== "undefined" && !!window.AndroidRede;
}

export function situacaoDaRede(): SituacaoRede | null {
  try {
    const s = JSON.parse(window.AndroidRede?.situacao() ?? "null") as SituacaoRede | null;
    return s && Array.isArray(s.redes) ? s : null;
  } catch {
    return null;
  }
}

/** Texto para a pessoa quando o problema é a rede do celular, não a mesa. null = nada de errado (ou não dá para saber). */
export function problemaDeRede(): string | null {
  const s = situacaoDaRede();
  if (!s || s.wifi || s.redes.length > 0) return null;
  return "Este celular não está em nenhum Wi-Fi. Entre no Wi-Fi da mesa (ou do roteador ligado a ela) e tente de novo.";
}

function pedir(prazoMs: number, chamar: (id: number) => void): Promise<string> {
  return new Promise((resolver) => {
    window.__mesaRedeEvento ??= (id, dado) => esperando.get(id)?.(dado);
    const id = proximo++;
    const acabar = (dado: string) => {
      clearTimeout(relogio);
      esperando.delete(id);
      resolver(dado);
    };
    const relogio = setTimeout(() => acabar(""), prazoMs);
    esperando.set(id, acabar);
    try {
      chamar(id);
    } catch {
      acabar("");
    }
  });
}

/** Quais endereços têm a porta aberta. Só bate na porta (não abre controle), então não derruba quem estiver na mesa. */
export async function sondarPortas(ips: string[], porta: number, prazoMs = PRAZO_SONDA_MS): Promise<string[]> {
  if (!temPonteRede() || ips.length === 0) return [];
  const r = await pedir(prazoMs, (id) => window.AndroidRede!.sondar(id, ips.join(","), porta));
  return r.split(",").filter(Boolean);
}

/** O modelo escrito no título da página da mesa ("AXIOS24E"). null = não respondeu ou não é uma mesa. */
export async function tituloDaPagina(ip: string, prazoMs = PRAZO_PAGINA_MS): Promise<string | null> {
  if (!temPonteRede()) return null;
  const t = (await pedir(prazoMs, (id) => window.AndroidRede!.pagina(id, ip))).trim().toUpperCase();
  return /^AXIOS[A-Z0-9 _-]{0,16}$/.test(t) ? t : null;
}
