// Procurar a mesa no app direto. No Android (ponte AndroidRede) o app pergunta em que Wi-Fi o celular está, bate na porta da
// mesa em cada endereço da rede e lê o modelo na página dela, sem abrir controle: não derruba ninguém.
// Fora do Android só dá para tentar os endereços conhecidos abrindo a conexão, e numa mesa de firmware antigo (um controle
// por vez) isso pode derrubar quem estiver conectado.
import { modeloPeloEndereco, WIFI_DE_FABRICA } from "../dominio/modelo";
import { situacaoDaRede, sondarPortas, temPonteRede, tituloDaPagina, type RedeLocal } from "./rede";

export const PORTA_MESA = 8088;
export interface Endereco {
  ip: string;
  onde: string;
}
export interface MesaAchada extends Endereco {
  /** Modelo da mesa ("AXIOS24E"); null = não deu para saber. */
  modelo: string | null;
}

/** Wi-Fi de fábrica de cada modelo e o cabo de rede. */
export const ENDERECOS_CONHECIDOS: ReadonlyArray<Endereco> = [
  ...WIFI_DE_FABRICA.map((m) => ({ ip: m.ip, onde: `Wi-Fi da ${m.nome}` })),
  { ip: "192.168.1.1", onde: "cabo de rede" },
];

type Abrir = (url: string) => Pick<WebSocket, "close"> & { onopen: unknown; onerror: unknown; onclose: unknown };

/** Tenta um endereço. Resolve true se a conexão abriu dentro do prazo. */
export function responde(ip: string, prazoMs = 1500, abrir: Abrir = (u) => new WebSocket(u)): Promise<boolean> {
  return new Promise((resolver) => {
    let fim = false;
    let ws: ReturnType<Abrir> | null = null;
    const acabar = (ok: boolean) => {
      if (fim) return;
      fim = true;
      clearTimeout(relogio);
      try {
        ws?.close();
      } catch {
        /* já fechado */
      }
      resolver(ok);
    };
    const relogio = setTimeout(() => acabar(false), prazoMs);
    try {
      ws = abrir(`ws://${ip}:${PORTA_MESA}/`);
      ws.onopen = () => acabar(true);
      ws.onerror = () => acabar(false);
      ws.onclose = () => acabar(false);
    } catch {
      acabar(false);
    }
  });
}

/** Faixas de rede de casa (10.x, 172.16 a 172.31 e 192.168.x). Fora delas o app não varre: pode ser rede de outras pessoas. */
function ehRedeDeCasa(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number) as [number, number];
  return a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
}

/** O que olhar, na ordem: o digitado, o dono do Wi-Fi, os conhecidos e os vizinhos (os 254 da mesma faixa). */
export function enderecosParaOlhar(digitado: string | null, redes: ReadonlyArray<RedeLocal>): Endereco[] {
  const lista = new Map<string, string>();
  const por = (ip: string, onde: string) => {
    if (!lista.has(ip)) lista.set(ip, ENDERECOS_CONHECIDOS.find((e) => e.ip === ip)?.onde ?? onde);
  };
  if (digitado) por(digitado, "endereço digitado");
  for (const r of redes) if (r.gateway) por(r.gateway, "Wi-Fi em que o celular está");
  for (const e of ENDERECOS_CONHECIDOS) por(e.ip, e.onde);
  for (const r of redes) {
    if (!ehRedeDeCasa(r.ip)) continue;
    const faixa = r.ip.slice(0, r.ip.lastIndexOf(".") + 1);
    for (let n = 1; n <= 254; n++) if (faixa + n !== r.ip) por(faixa + n, "rede local");
  }
  return [...lista].map(([ip, onde]) => ({ ip, onde }));
}

async function procurarPeloAndroid(digitado: string | null): Promise<MesaAchada[]> {
  const lista = enderecosParaOlhar(digitado, situacaoDaRede()?.redes ?? []);
  const abertos = new Set(await sondarPortas(lista.map((e) => e.ip), PORTA_MESA));
  const achados = await Promise.all(
    lista.filter((e) => abertos.has(e.ip)).map(async (e) => ({ ...e, modelo: (await tituloDaPagina(e.ip)) ?? modeloPeloEndereco(e.ip) })),
  );
  // Quem disse que é uma mesa vem primeiro: outro aparelho pode usar a mesma porta.
  return [...achados.filter((a) => a.modelo !== null), ...achados.filter((a) => a.modelo === null)];
}

/** Procura a mesa. Devolve as que responderam: primeiro as confirmadas, depois na ordem da lista. */
export async function procurarMesa(digitado: string | null, prazoMs = 1500, abrir?: Abrir): Promise<MesaAchada[]> {
  if (temPonteRede()) return procurarPeloAndroid(digitado);
  const lista = enderecosParaOlhar(digitado, []);
  const respostas = await Promise.all(lista.map((e) => responde(e.ip, prazoMs, abrir)));
  return lista.filter((_, i) => respostas[i]).map((e) => ({ ...e, modelo: null }));
}
